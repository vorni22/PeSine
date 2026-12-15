import { pool } from '../db.js';
import { normalizeName } from '../text.js';
import { addDays } from './time.js';

export interface Station {
  id: number;
  stopId: number; // numeric GTFS stop id, as stored in the ArcGIS gari layer
  name: string;
  county: string | null;
  lon: number;
  lat: number;
  search: string; // normalized name
  stopCount: number; // how many trips stop here, to rank search results
}

export interface Stop {
  stationId: number;
  arr: number;
  dep: number;
  dist: number | null;
}

export interface Trip {
  id: number;
  train: string;
  category: string;
  operator: string;
  shapeId: number | null;
  stops: Stop[];
}

// One train ride between two consecutive stops, with times relative to the query day.
export interface Connection {
  run: number; // index in dayTrips(date): the same trip runs on several days
  trip: number;
  from: number; // index of the departure stop in trip.stops
  depStation: number;
  arrStation: number;
  dep: number;
  arr: number;
}

export interface DayTrip {
  trip: Trip;
  offset: number; // seconds to add to the trip's times (-86400 for yesterday's trips)
}

const stations = new Map<number, Station>();
const stationsByStopId = new Map<number, Station>();
const trips = new Map<number, Trip>();
const dayCache = new Map<string, Promise<DayTrip[]>>();
const connectionCache = new Map<string, Promise<Connection[]>>();

export async function loadTimetable(): Promise<void> {
  stations.clear();
  stationsByStopId.clear();
  trips.clear();
  dayCache.clear();
  connectionCache.clear();

  const st = await pool.query(
    `SELECT id, gtfs_stop_id, name, county, ST_X(geom) AS lon, ST_Y(geom) AS lat FROM stations`,
  );
  for (const r of st.rows) {
    const s: Station = {
      id: r.id,
      stopId: Number(r.gtfs_stop_id),
      name: r.name,
      county: r.county,
      lon: r.lon,
      lat: r.lat,
      search: normalizeName(r.name),
      stopCount: 0,
    };
    stations.set(s.id, s);
    stationsByStopId.set(s.stopId, s);
  }

  const tr = await pool.query(`SELECT id, train_number, category, operator, shape_id FROM trips`);
  for (const r of tr.rows) {
    trips.set(r.id, { id: r.id, train: r.train_number, category: r.category, operator: r.operator, shapeId: r.shape_id, stops: [] });
  }
  const sts = await pool.query(
    `SELECT trip_id, station_id, arrival_sec, departure_sec, shape_dist FROM stop_times ORDER BY trip_id, stop_sequence`,
  );
  for (const r of sts.rows) {
    const station = stations.get(r.station_id);
    if (station) station.stopCount++;
    trips.get(r.trip_id)?.stops.push({
      stationId: r.station_id,
      arr: r.arrival_sec ?? r.departure_sec,
      dep: r.departure_sec ?? r.arrival_sec,
      dist: r.shape_dist,
    });
  }
  console.log(`timetable: ${stations.size} stations, ${trips.size} trips`);
}

export const getStation = (id: number) => stations.get(id);
export const getStationByStopId = (stopId: number) => stationsByStopId.get(stopId);
export const getTrip = (id: number) => trips.get(id);
export const allStations = () => stations.values();

function tripsRunningOn(date: string): Promise<Trip[]> {
  return pool
    .query('SELECT trip_id FROM trip_dates WHERE service_date = $1', [date])
    .then((res) => res.rows.map((r) => trips.get(r.trip_id)).filter((t): t is Trip => !!t));
}

function cached<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  let value = cache.get(key);
  if (!value) {
    if (cache.size > 20) cache.delete(cache.keys().next().value!);
    value = load();
    cache.set(key, value);
    value.catch(() => cache.delete(key));
  }
  return value;
}

// Trips that can be on the move during the given day: yesterday's (night trains),
// today's and tomorrow's, with times shifted to today's clock.
export function dayTrips(date: string): Promise<DayTrip[]> {
  return cached(dayCache, date, async () => {
    const [prev, cur, next] = await Promise.all([-1, 0, 1].map((d) => tripsRunningOn(addDays(date, d))));
    return [
      ...prev.map((trip) => ({ trip, offset: -86400 })),
      ...cur.map((trip) => ({ trip, offset: 0 })),
      ...next.map((trip) => ({ trip, offset: 86400 })),
    ];
  });
}

// All connections of the day, sorted by departure time (input of the Connection Scan).
export function connectionsFor(date: string): Promise<Connection[]> {
  return cached(connectionCache, date, async () => {
    const list: Connection[] = [];
    const runs = await dayTrips(date);
    for (let run = 0; run < runs.length; run++) {
      const { trip, offset } = runs[run];
      for (let i = 0; i + 1 < trip.stops.length; i++) {
        const a = trip.stops[i];
        const b = trip.stops[i + 1];
        const dep = a.dep + offset;
        if (dep < 0) continue;
        list.push({ run, trip: trip.id, from: i, depStation: a.stationId, arrStation: b.stationId, dep, arr: b.arr + offset });
      }
    }
    return list.sort((x, y) => x.dep - y.dep || x.arr - y.arr);
  });
}
