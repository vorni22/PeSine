import { Router } from 'express';
import { pool } from '../db.js';
import { dayTrips, getStation, type Trip } from '../timetable/timetable.js';
import { addDays, formatSec } from '../timetable/time.js';
import { timeParam } from './params.js';

export const trainsRouter = Router();

interface Position {
  trip: Trip;
  delayMin: number;
  prev: number; // index of the last stop passed
  atStation: boolean;
  fraction: number; // progress between stops prev and prev + 1
  dist: number | null; // meters along the shape
}

// Latest approved delay per trip, for the trips running on the given service days.
async function approvedDelays(dates: string[]): Promise<Map<string, number>> {
  const { rows } = await pool.query(
    `SELECT DISTINCT ON (trip_id, day) trip_id, day, delay_min
     FROM (
       SELECT trip_id, delay_min, created_at,
              ((created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Bucharest')::date::text AS day
       FROM reports
       WHERE status = 'aprobat' AND type = 'intarziere' AND trip_id IS NOT NULL
     ) r
     WHERE day = ANY($1::text[])
     ORDER BY trip_id, day, created_at DESC`,
    [dates],
  );
  return new Map(rows.map((r) => [`${r.trip_id}|${r.day}`, r.delay_min]));
}

// Simulated positions of all trains at a moment, from the timetable and approved delay reports.
// There is no public live data for Romanian trains, so this is an estimate.
// GET /api/trains/positions?time=YYYY-MM-DDTHH:MM
trainsRouter.get('/positions', async (req, res) => {
  const time = timeParam(req, res);
  if (!time) return;

  const runs = await dayTrips(time.date);
  const delays = await approvedDelays([-1, 0, 1].map((d) => addDays(time.date, d)));
  const positions: Position[] = [];

  for (const { trip, offset } of runs) {
    const runDate = addDays(time.date, offset / 86400);
    const delayMin = delays.get(`${trip.id}|${runDate}`) ?? 0;
    // Where the train is now = where the timetable puts it delayMin earlier.
    const t = time.sec - offset - delayMin * 60;
    const stops = trip.stops;
    if (stops.length < 2 || t >= stops[stops.length - 1].arr) continue;
    if (t < stops[0].dep) {
      // A delayed train that should have left already waits at its first station.
      if (delayMin && time.sec - offset >= stops[0].dep) {
        positions.push({ trip, delayMin, prev: 0, atStation: true, fraction: 0, dist: stops[0].dist });
      }
      continue;
    }

    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (t >= a.arr && t < a.dep) {
        positions.push({ trip, delayMin, prev: i, atStation: true, fraction: 0, dist: a.dist });
        break;
      }
      if (t >= a.dep && t < b.arr) {
        const fraction = b.arr > a.dep ? (t - a.dep) / (b.arr - a.dep) : 0;
        const dist = a.dist !== null && b.dist !== null ? a.dist + fraction * (b.dist - a.dist) : null;
        positions.push({ trip, delayMin, prev: i, atStation: false, fraction, dist });
        break;
      }
    }
  }

  // Points on the track shapes.
  const onShape = positions.map((p, i) => ({ i, p })).filter(({ p }) => p.trip.shapeId !== null && p.dist !== null);
  const { rows } = await pool.query(
    `SELECT i, ST_X(pt) AS lon, ST_Y(pt) AS lat FROM (
       SELECT t.i, ST_LineInterpolatePoint(sh.geom, LEAST(1, GREATEST(0, t.dist / sh.length_m))) AS pt
       FROM unnest($1::int[], $2::int[], $3::float8[]) AS t(i, shape_id, dist)
       JOIN shapes sh ON sh.id = t.shape_id
     ) q`,
    [onShape.map((x) => x.i), onShape.map((x) => x.p.trip.shapeId), onShape.map((x) => x.p.dist)],
  );
  const coords = new Map<number, [number, number]>(rows.map((r) => [r.i, [r.lon, r.lat]]));

  const features = positions.map((p, i) => {
    const from = getStation(p.trip.stops[p.prev].stationId)!;
    const to = getStation(p.trip.stops[p.prev + 1].stationId)!;
    const last = getStation(p.trip.stops[p.trip.stops.length - 1].stationId)!;
    // Straight line between the stations when the trip has no usable shape.
    const point = coords.get(i) ?? [from.lon + p.fraction * (to.lon - from.lon), from.lat + p.fraction * (to.lat - from.lat)];
    return {
      type: 'Feature',
      properties: {
        tripId: p.trip.id,
        train: p.trip.train,
        category: p.trip.category,
        operator: p.trip.operator,
        destination: last.name,
        status: p.atStation ? `În stația ${from.name}` : `Între ${from.name} și ${to.name}`,
        nextStopId: p.atStation ? from.stopId : to.stopId,
        nextStop: p.atStation ? from.name : to.name,
        nextArrival: formatSec(p.trip.stops[p.atStation ? p.prev : p.prev + 1].arr + p.delayMin * 60),
        delayMin: p.delayMin,
      },
      geometry: { type: 'Point', coordinates: point },
    };
  });

  res.json({ type: 'FeatureCollection', date: time.date, time: formatSec(time.sec), features });
});
