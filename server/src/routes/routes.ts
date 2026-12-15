import { Router } from 'express';
import { config } from '../config.js';
import { pool } from '../db.js';
import { scan } from '../timetable/csa.js';
import { connectionsFor, getStation, getTrip } from '../timetable/timetable.js';
import { formatSec } from '../timetable/time.js';
import { stationParam, timeParam } from './params.js';

export const routesRouter = Router();

// Search window for a route, from the requested departure time.
const MAX_SEARCH_SEC = 24 * 3600;

// Fastest route between two stations, with transfers, drawn on the track shapes.
// GET /api/routes?from=&to=&time=
routesRouter.get('/', async (req, res) => {
  const from = stationParam(req, res, 'from');
  if (!from) return;
  const to = stationParam(req, res, 'to');
  if (!to) return;
  const time = timeParam(req, res);
  if (!time) return;
  if (from.id === to.id) {
    res.status(400).json({ error: 'Plecarea și sosirea trebuie să fie gări diferite' });
    return;
  }

  const result = scan(await connectionsFor(time.date), [from.id], time.sec, {
    transferSec: config.minTransferSec,
    maxSec: time.sec + MAX_SEARCH_SEC,
  });
  const journey = result.journey(to.id);
  if (!journey) {
    res.status(404).json({ error: 'Nu există niciun traseu în următoarele 24 de ore' });
    return;
  }

  const legs = journey.map((leg) => {
    const trip = getTrip(leg.trip)!;
    const a = trip.stops[leg.board.from];
    const b = trip.stops[leg.alight.from + 1];
    const fromSt = getStation(leg.board.depStation)!;
    const toSt = getStation(leg.alight.arrStation)!;
    return {
      train: trip.train,
      category: trip.category,
      operator: trip.operator,
      from: { id: fromSt.stopId, name: fromSt.name, lon: fromSt.lon, lat: fromSt.lat },
      to: { id: toSt.stopId, name: toSt.name, lon: toSt.lon, lat: toSt.lat },
      departure: formatSec(leg.board.dep),
      arrival: formatSec(leg.alight.arr),
      depSec: leg.board.dep,
      arrSec: leg.alight.arr,
      stops: leg.alight.from + 1 - leg.board.from,
      shapeId: trip.shapeId,
      fromDist: a.dist,
      toDist: b.dist,
    };
  });

  // Track geometry of each leg: the part of the trip's shape between the two stations.
  const { rows } = await pool.query(
    `SELECT i, ST_AsGeoJSON(ST_LineSubstring(sh.geom,
              LEAST(1, GREATEST(0, f1 / sh.length_m)), LEAST(1, GREATEST(0, f2 / sh.length_m))), 5) AS geometry
     FROM unnest($1::int[], $2::int[], $3::float8[], $4::float8[]) AS t(i, shape_id, f1, f2)
     JOIN shapes sh ON sh.id = t.shape_id
     WHERE f1 IS NOT NULL AND f2 IS NOT NULL AND f2 > f1`,
    [legs.map((_, i) => i), legs.map((l) => l.shapeId), legs.map((l) => l.fromDist), legs.map((l) => l.toDist)],
  );
  const shapes = new Map(rows.map((r) => [r.i, JSON.parse(r.geometry)]));

  const first = legs[0];
  const last = legs[legs.length - 1];
  res.json({
    from: { id: from.stopId, name: from.name },
    to: { id: to.stopId, name: to.name },
    date: time.date,
    departure: first.departure,
    arrival: last.arrival,
    durationMin: Math.round((last.arrSec - first.depSec) / 60),
    transfers: legs.length - 1,
    legs: legs.map(({ shapeId: _s, fromDist: _f, toDist: _t, ...l }, i) => ({
      ...l,
      // Straight line when the trip has no usable shape.
      geometry: shapes.get(i) ?? { type: 'LineString', coordinates: [[l.from.lon, l.from.lat], [l.to.lon, l.to.lat]] },
    })),
  });
});
