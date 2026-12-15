// Imports a GTFS feed into PostgreSQL.
// Usage: npm run import:gtfs [-- path/to/feed.gtfs.zip]
// Without a path, the newest zip in data/gtfs is used.
//
// Each yearly timetable in the feed (trip ids start with the year, e.g. "2026-1621")
// becomes a row in timetable_versions. Re-importing a version replaces it.

import AdmZip from 'adm-zip';
import { parse } from 'csv-parse';
import { parse as parseSync } from 'csv-parse/sync';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import type { PoolClient } from 'pg';
import { pool } from '../db.js';
import { normalizeName } from '../text.js';
import { COUNTIES } from './counties.js';

type Row = Record<string, string>;

const dataDir = resolve(import.meta.dirname, '../../../data');

function newestFeed(): string {
  const dir = join(dataDir, 'gtfs');
  const zips = readdirSync(dir).filter((f) => f.endsWith('.gtfs.zip')).sort();
  if (!zips.length) throw new Error(`No .gtfs.zip in ${dir}`);
  return join(dir, zips[zips.length - 1]);
}

function readCsv(zip: AdmZip, name: string): Row[] {
  const entry = zip.getEntry(name);
  if (!entry) throw new Error(`${name} missing from feed`);
  return parseSync(entry.getData(), { columns: true, bom: true, skip_empty_lines: true });
}

function toSec(time: string): number | null {
  if (!time) return null;
  const [h, m, s] = time.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

function toIsoDate(yyyymmdd: string): string {
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
}

// Monday-first mask of the weekdays on which the trip runs at least once.
function weekMask(dates: string[]): string {
  const days = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dates) days[(new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7] = 1;
  return days.join('');
}

async function insertBatches<T>(rows: T[], size: number, insert: (batch: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < rows.length; i += size) await insert(rows.slice(i, i + size));
}

async function importCounties(client: PoolClient): Promise<void> {
  const geojson = JSON.parse(readFileSync(join(dataDir, 'judete.geojson'), 'utf8'));
  for (const f of geojson.features) {
    const shapeName: string = f.properties.shapeName;
    const info = COUNTIES[shapeName];
    if (!info) throw new Error(`Unknown county ${shapeName}`);
    await client.query(
      `INSERT INTO counties (code, name, shape_name, seat, geom)
       VALUES ($1, $2, $3, $4, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)))
       ON CONFLICT (shape_name) DO UPDATE
         SET code = EXCLUDED.code, name = EXCLUDED.name, seat = EXCLUDED.seat, geom = EXCLUDED.geom`,
      [info.code, info.name, shapeName, info.seat, JSON.stringify(f.geometry)],
    );
  }
  console.log(`counties: ${geojson.features.length}`);
}

async function readShapes(zip: AdmZip, wanted: Set<string>) {
  const shapes = new Map<string, { seq: number; lon: number; lat: number; dist: number }[]>();
  const entry = zip.getEntry('shapes.txt');
  if (!entry) throw new Error('shapes.txt missing from feed');
  const parser = Readable.from(entry.getData()).pipe(parse({ columns: true, bom: true }));
  for await (const r of parser as AsyncIterable<Row>) {
    if (!wanted.has(r.shape_id)) continue;
    let pts = shapes.get(r.shape_id);
    if (!pts) shapes.set(r.shape_id, (pts = []));
    pts.push({
      seq: Number(r.shape_pt_sequence),
      lon: Number(r.shape_pt_lon),
      lat: Number(r.shape_pt_lat),
      dist: Number(r.shape_dist_traveled),
    });
  }
  for (const pts of shapes.values()) pts.sort((a, b) => a.seq - b.seq);
  return shapes;
}

async function main(): Promise<void> {
  const zipPath = process.argv[2] ? resolve(process.argv[2]) : newestFeed();
  console.log(`feed: ${zipPath}`);
  const zip = new AdmZip(zipPath);

  const agencies = new Map(readCsv(zip, 'agency.txt').map((a) => [a.agency_id, a.agency_name]));
  const routes = new Map(readCsv(zip, 'routes.txt').map((r) => [r.route_id, r]));

  // Rail trips only: route_type 3 are replacement buses.
  const trips = readCsv(zip, 'trips.txt').filter((t) => routes.get(t.route_id)?.route_type !== '3');
  const tripIds = new Set(trips.map((t) => t.trip_id));

  const datesByService = new Map<string, string[]>();
  for (const c of readCsv(zip, 'calendar_dates.txt')) {
    if (c.exception_type !== '1') continue;
    let list = datesByService.get(c.service_id);
    if (!list) datesByService.set(c.service_id, (list = []));
    list.push(toIsoDate(c.date));
  }

  const stopTimes = readCsv(zip, 'stop_times.txt').filter((st) => tripIds.has(st.trip_id));
  const usedStops = new Set(stopTimes.map((st) => st.stop_id));
  const stops = readCsv(zip, 'stops.txt').filter((s) => usedStops.has(s.stop_id));
  const shapes = await readShapes(zip, new Set(trips.map((t) => t.shape_id).filter(Boolean)));
  console.log(`read: ${trips.length} trips, ${stopTimes.length} stop times, ${stops.length} stations, ${shapes.size} shapes`);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await importCounties(client);

    // Stations (kept across imports, matched by GTFS stop id).
    await client.query(
      `INSERT INTO stations (gtfs_stop_id, name, geom)
       SELECT id, name, ST_SetSRID(ST_MakePoint(lon, lat), 4326)
       FROM unnest($1::text[], $2::text[], $3::float8[], $4::float8[]) AS t(id, name, lon, lat)
       ON CONFLICT (gtfs_stop_id) DO UPDATE SET name = EXCLUDED.name, geom = EXCLUDED.geom`,
      [stops.map((s) => s.stop_id), stops.map((s) => s.stop_name), stops.map((s) => +s.stop_lon), stops.map((s) => +s.stop_lat)],
    );
    await client.query(
      `UPDATE stations s SET county = c.name FROM counties c WHERE ST_Contains(c.geom, s.geom)`,
    );
    const stationIds = new Map<string, number>(
      (await client.query('SELECT id, gtfs_stop_id FROM stations')).rows.map((r) => [r.gtfs_stop_id, r.id]),
    );

    // Track shapes (shared by timetable versions).
    const shapeRows = [...shapes.entries()].filter(([, pts]) => pts.length >= 2);
    await insertBatches(shapeRows, 100, (batch) =>
      client.query(
        `INSERT INTO shapes (gtfs_shape_id, length_m, geom)
         SELECT id, len, ST_GeomFromText(wkt, 4326)
         FROM unnest($1::text[], $2::float8[], $3::text[]) AS t(id, len, wkt)
         ON CONFLICT (gtfs_shape_id) DO UPDATE SET length_m = EXCLUDED.length_m, geom = EXCLUDED.geom`,
        [
          batch.map(([id]) => id),
          batch.map(([, pts]) => pts[pts.length - 1].dist),
          batch.map(([, pts]) => `LINESTRING(${pts.map((p) => `${p.lon} ${p.lat}`).join(',')})`),
        ],
      ),
    );
    const shapeIds = new Map<string, number>(
      (await client.query('SELECT id, gtfs_shape_id FROM shapes')).rows.map((r) => [r.gtfs_shape_id, r.id]),
    );

    // Timetable versions, by trip id prefix.
    const byVersion = new Map<string, Row[]>();
    for (const t of trips) {
      const year = Number(t.trip_id.split('-')[0]);
      const name = Number.isFinite(year) ? `${year}-${year + 1}` : 'necunoscut';
      let list = byVersion.get(name);
      if (!list) byVersion.set(name, (list = []));
      list.push(t);
    }

    const stopTimesByTrip = new Map<string, Row[]>();
    for (const st of stopTimes) {
      let list = stopTimesByTrip.get(st.trip_id);
      if (!list) stopTimesByTrip.set(st.trip_id, (list = []));
      list.push(st);
    }

    for (const [name, versionTrips] of byVersion) {
      const allDates = versionTrips.flatMap((t) => datesByService.get(t.service_id) ?? []).sort();
      await client.query('DELETE FROM timetable_versions WHERE name = $1', [name]);
      const versionId: number = (
        await client.query(
          `INSERT INTO timetable_versions (name, valid_from, valid_to) VALUES ($1, $2, $3) RETURNING id`,
          [name, allDates[0] ?? null, allDates[allDates.length - 1] ?? null],
        )
      ).rows[0].id;

      const tripDbIds = new Map<string, number>();
      await insertBatches(versionTrips, 2000, async (batch) => {
        const res = await client.query(
          `INSERT INTO trips (version_id, gtfs_trip_id, train_number, category, operator, days_of_week, shape_id)
           SELECT $1, * FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::int[])
           RETURNING id, gtfs_trip_id`,
          [
            versionId,
            batch.map((t) => t.trip_id),
            batch.map((t) => routes.get(t.route_id)!.route_short_name.split(' ')[1] ?? t.route_id),
            batch.map((t) => routes.get(t.route_id)!.route_short_name.split(' ')[0]),
            batch.map((t) => agencies.get(routes.get(t.route_id)!.agency_id) ?? null),
            batch.map((t) => weekMask(datesByService.get(t.service_id) ?? [])),
            batch.map((t) => shapeIds.get(t.shape_id) ?? null),
          ],
        );
        for (const r of res.rows) tripDbIds.set(r.gtfs_trip_id, r.id);
      });

      const dateRows = versionTrips.flatMap((t) =>
        (datesByService.get(t.service_id) ?? []).map((d) => [tripDbIds.get(t.trip_id)!, d] as const),
      );
      await insertBatches(dateRows, 50000, (batch) =>
        client.query(
          `INSERT INTO trip_dates (trip_id, service_date)
           SELECT * FROM unnest($1::int[], $2::date[]) ON CONFLICT DO NOTHING`,
          [batch.map((r) => r[0]), batch.map((r) => r[1])],
        ),
      );

      const stRows = versionTrips.flatMap((t) => stopTimesByTrip.get(t.trip_id) ?? []);
      await insertBatches(stRows, 20000, (batch) =>
        client.query(
          `INSERT INTO stop_times (trip_id, station_id, stop_sequence, arrival_sec, departure_sec, shape_dist)
           SELECT * FROM unnest($1::int[], $2::int[], $3::int[], $4::int[], $5::int[], $6::float8[])`,
          [
            batch.map((st) => tripDbIds.get(st.trip_id)!),
            batch.map((st) => stationIds.get(st.stop_id)!),
            batch.map((st) => Number(st.stop_sequence)),
            batch.map((st) => toSec(st.arrival_time)),
            batch.map((st) => toSec(st.departure_time)),
            batch.map((st) => (st.shape_dist_traveled === '' ? null : Number(st.shape_dist_traveled))),
          ],
        ),
      );
      console.log(`version ${name}: ${versionTrips.length} trips, ${dateRows.length} running dates, ${stRows.length} stop times`);
    }

    // Active version: the one valid today, otherwise the most recent.
    await client.query('UPDATE timetable_versions SET is_active = false');
    await client.query(
      `UPDATE timetable_versions SET is_active = true WHERE id = (
         SELECT id FROM timetable_versions
         ORDER BY (current_date BETWEEN valid_from AND valid_to) DESC, valid_from DESC LIMIT 1)`,
    );

    await assignSeatStations(client);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const active = await pool.query('SELECT name, valid_from, valid_to FROM timetable_versions WHERE is_active');
  console.log('active version:', active.rows[0]);
  await pool.end();
}

// County seat station: the busiest station in the county whose name starts with the seat name.
async function assignSeatStations(client: PoolClient): Promise<void> {
  const { rows } = await client.query(
    `SELECT s.id, s.name, s.county, count(st.id)::int AS stops
     FROM stations s LEFT JOIN stop_times st ON st.station_id = s.id
     GROUP BY s.id`,
  );
  const counties = (await client.query('SELECT id, name, seat, shape_name FROM counties')).rows;
  const missing: string[] = [];
  for (const c of counties) {
    const override = COUNTIES[c.shape_name].station;
    const seat = normalizeName(override ?? c.seat);
    const best = rows
      .filter((s) => s.county === c.name)
      .filter((s) => {
        const n = normalizeName(s.name);
        return n === seat || (!override && n.startsWith(`${seat} `));
      })
      .sort((a, b) => b.stops - a.stops)[0];
    if (!best) missing.push(c.seat);
    await client.query('UPDATE counties SET seat_station_id = $1 WHERE id = $2', [best?.id ?? null, c.id]);
  }
  console.log(`seat stations: ${counties.length - missing.length}/${counties.length}` + (missing.length ? ` (missing: ${missing.join(', ')})` : ''));
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
