import { Router } from 'express';
import { config } from '../config.js';
import { pool } from '../db.js';
import { scan } from '../timetable/csa.js';
import { connectionsFor, getStation } from '../timetable/timetable.js';
import { nowInRomania } from '../timetable/time.js';

export const countiesRouter = Router();

// Departures from the county seat considered for the analysis.
const DAY_START = 4 * 3600;
const DAY_END = 23 * 3600;

interface County {
  code: string;
  name: string;
  shapeName: string;
  seat: string;
  stationId: number | null;
}

interface CountyResult {
  code: string;
  name: string;
  shapeName: string;
  seat: string;
  station: string | null;
  reachable: number;
  total: number;
  share: number; // percent of the other county seats
  // Fastest trip to each reachable seat, in minutes.
  fastest: { code: string; seat: string; minutes: number }[];
}

const cache = new Map<string, Promise<CountyResult[]>>();

// For each county seat: which other county seats can be reached by train within `hours`,
// on some departure during the day. A trip is measured from the moment the first train leaves.
async function computeAccessibility(date: string, hours: number): Promise<CountyResult[]> {
  const { rows } = await pool.query(
    `SELECT code, name, shape_name AS "shapeName", seat, seat_station_id AS "stationId" FROM counties ORDER BY name`,
  );
  const counties: County[] = rows;
  const conns = await connectionsFor(date);
  const limit = hours * 3600;

  return counties.map((c) => {
    const others = counties.filter((o) => o.code !== c.code);
    const best = new Map<string, number>();
    if (c.stationId !== null) {
      // Every distinct departure time from the seat starts one scan.
      const starts = [...new Set(conns.filter((k) => k.depStation === c.stationId && k.dep >= DAY_START && k.dep <= DAY_END).map((k) => k.dep))];
      for (const t0 of starts) {
        const result = scan(conns, [c.stationId], t0, { transferSec: config.minTransferSec, maxSec: t0 + limit });
        for (const o of others) {
          if (o.stationId === null) continue;
          const arr = result.arrival.get(o.stationId);
          if (arr === undefined || arr - t0 > limit) continue;
          const minutes = Math.round((arr - t0) / 60);
          if (minutes < (best.get(o.code) ?? Infinity)) best.set(o.code, minutes);
        }
      }
    }
    const fastest = others
      .filter((o) => best.has(o.code))
      .map((o) => ({ code: o.code, seat: o.seat, minutes: best.get(o.code)! }))
      .sort((a, b) => a.minutes - b.minutes);
    return {
      code: c.code,
      name: c.name,
      shapeName: c.shapeName,
      seat: c.seat,
      station: c.stationId === null ? null : (getStation(c.stationId)?.name ?? null),
      reachable: fastest.length,
      total: others.length,
      share: Math.round((fastest.length / others.length) * 1000) / 10,
      fastest,
    };
  });
}

// GET /api/counties/accessibility?date=YYYY-MM-DD&hours=4
countiesRouter.get('/accessibility', async (req, res) => {
  const date = String(req.query.date ?? '') || nowInRomania().date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    res.status(400).json({ error: 'Parametrul date trebuie să fie de forma YYYY-MM-DD' });
    return;
  }
  const hours = Number(req.query.hours ?? 4);
  if (!Number.isInteger(hours) || hours < 1 || hours > 8) {
    res.status(400).json({ error: 'Parametrul hours trebuie să fie între 1 și 8' });
    return;
  }

  const key = `${date}|${hours}`;
  let result = cache.get(key);
  if (!result) {
    if (cache.size > 20) cache.delete(cache.keys().next().value!);
    result = computeAccessibility(date, hours);
    cache.set(key, result);
    result.catch(() => cache.delete(key));
  }
  const counties = await result;
  const shares = counties.map((c) => c.share);
  res.json({
    date,
    hours,
    average: Math.round((shares.reduce((a, b) => a + b, 0) / shares.length) * 10) / 10,
    counties,
  });
});
