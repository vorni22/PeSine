import { Router } from 'express';
import { config } from '../config.js';
import { pool } from '../db.js';
import { scan } from '../timetable/csa.js';
import { connectionsFor, getStation } from '../timetable/timetable.js';
import { formatSec } from '../timetable/time.js';
import { stationParam, timeParam } from './params.js';

export const isochronesRouter = Router();

// Radius of the area drawn around each reached station, in meters.
const BUFFER_M = 7000;

// Areas reachable by train from a station within 1..8 hours, as GeoJSON bands of one hour.
// GET /api/isochrones?station=&time=&hours=
isochronesRouter.get('/', async (req, res) => {
  const origin = stationParam(req, res, 'station');
  if (!origin) return;
  const time = timeParam(req, res);
  if (!time) return;
  const hours = Number(req.query.hours ?? 4);
  if (!Number.isInteger(hours) || hours < 1 || hours > 8) {
    res.status(400).json({ error: 'Parametrul hours trebuie să fie între 1 și 8' });
    return;
  }

  const limit = time.sec + hours * 3600;
  const result = scan(await connectionsFor(time.date), [origin.id], time.sec, {
    transferSec: config.minTransferSec,
    maxSec: limit,
  });

  const stations = [];
  for (const [stationId, arr] of result.arrival) {
    if (arr > limit) continue;
    const s = getStation(stationId)!;
    const minutes = Math.round((arr - time.sec) / 60);
    stations.push({
      id: s.stopId,
      dbId: s.id,
      name: s.name,
      county: s.county,
      arrival: formatSec(arr),
      minutes,
      transfers: Math.max(0, (result.journey(stationId)?.length ?? 1) - 1),
      band: Math.max(1, Math.ceil(minutes / 60)),
    });
  }
  stations.sort((a, b) => a.minutes - b.minutes);

  // Buffer every station, union the buffers per band and remove the parts of faster bands.
  const { rows } = await pool.query(
    `WITH r AS (SELECT * FROM unnest($1::int[], $2::int[]) AS t(station_id, band)),
     b AS (
       SELECT r.band, ST_Union(ST_Buffer(s.geom::geography, $3)::geometry) AS g
       FROM r JOIN stations s ON s.id = r.station_id GROUP BY r.band
     ),
     c AS (
       SELECT b1.band, ST_Difference(b1.g,
         COALESCE((SELECT ST_Union(b2.g) FROM b b2 WHERE b2.band < b1.band), ST_GeomFromText('POLYGON EMPTY', 4326))) AS g
       FROM b b1
     )
     SELECT band, ST_AsGeoJSON(ST_SimplifyPreserveTopology(g, 0.0005), 5) AS geometry
     FROM c WHERE NOT ST_IsEmpty(g) ORDER BY band`,
    [stations.map((s) => s.dbId), stations.map((s) => s.band), BUFFER_M],
  );

  res.json({
    type: 'FeatureCollection',
    features: rows.map((r) => ({
      type: 'Feature',
      properties: { band: r.band, label: `${r.band - 1}–${r.band} h` },
      geometry: JSON.parse(r.geometry),
    })),
    origin: { id: origin.stopId, name: origin.name },
    date: time.date,
    departure: formatSec(time.sec),
    hours,
    stations: stations.map(({ dbId: _dbId, ...s }) => s),
  });
});
