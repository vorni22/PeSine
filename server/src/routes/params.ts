import type { Request, Response } from 'express';
import { getStationByStopId, type Station } from '../timetable/timetable.js';
import { parseQueryTime, type QueryTime } from '../timetable/time.js';

// Reads a station from a numeric GTFS stop id; sends 400/404 and returns null on error.
export function stationParam(req: Request, res: Response, name: string): Station | null {
  const raw = req.query[name];
  if (raw === undefined || raw === '' || !/^\d+$/.test(String(raw))) {
    res.status(400).json({ error: `Parametrul ${name} trebuie să fie id-ul unei gări` });
    return null;
  }
  const station = getStationByStopId(Number(raw));
  if (!station) {
    res.status(404).json({ error: `Gară inexistentă: ${raw}` });
    return null;
  }
  return station;
}

export function timeParam(req: Request, res: Response): QueryTime | null {
  const time = parseQueryTime(req.query.time);
  if (!time) res.status(400).json({ error: 'Parametrul time trebuie să fie de forma YYYY-MM-DDTHH:MM' });
  return time;
}
