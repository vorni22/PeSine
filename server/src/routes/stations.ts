import { Router } from 'express';
import { dayTrips, getStation, getStationByStopId } from '../timetable/timetable.js';
import { formatSec, parseQueryTime } from '../timetable/time.js';

export const stationsRouter = Router();

// Next departures from a station. :id is the numeric GTFS stop id (stop_id in the gari layer).
stationsRouter.get('/:id/departures', async (req, res) => {
  const station = getStationByStopId(Number(req.params.id));
  if (!station) {
    res.status(404).json({ error: 'Gară inexistentă' });
    return;
  }
  const time = parseQueryTime(req.query.time);
  if (!time) {
    res.status(400).json({ error: 'Parametrul time trebuie să fie de forma YYYY-MM-DDTHH:MM' });
    return;
  }
  const limit = Math.min(Number(req.query.limit) || 10, 50);

  const departures = [];
  for (const { trip, offset } of await dayTrips(time.date)) {
    const idx = trip.stops.findIndex((s) => s.stationId === station.id);
    // Skip trips that end here.
    if (idx < 0 || idx === trip.stops.length - 1) continue;
    const dep = trip.stops[idx].dep + offset;
    if (dep < time.sec || dep >= time.sec + 86400) continue;
    const last = trip.stops[trip.stops.length - 1];
    departures.push({
      tripId: trip.id,
      train: trip.train,
      category: trip.category,
      operator: trip.operator,
      departure: formatSec(dep),
      departureSec: dep,
      destination: getStation(last.stationId)?.name ?? '',
    });
  }
  departures.sort((a, b) => a.departureSec - b.departureSec);

  res.json({
    station: { id: station.stopId, name: station.name, county: station.county },
    date: time.date,
    departures: departures.slice(0, limit),
  });
});
