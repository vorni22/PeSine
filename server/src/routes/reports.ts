import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { getStationByStopId, getTrip } from '../timetable/timetable.js';

export const reportsRouter = Router();

const TYPES = ['intarziere', 'aglomeratie', 'facilitati'];

// POST /api/reports { type, station, trip?, delayMin?, description? } (logged-in users)
// station is the GTFS stop id; trip is the trip id from the departures or train positions.
reportsRouter.post('/', requireAuth, async (req, res) => {
  const body = req.body ?? {};
  const type = String(body.type ?? '');
  if (!TYPES.includes(type)) {
    res.status(400).json({ error: 'Tip de raportare invalid' });
    return;
  }
  const station = body.station == null || body.station === '' ? null : getStationByStopId(Number(body.station));
  if (!station) {
    res.status(400).json({ error: 'Alege gara la care se referă raportarea' });
    return;
  }
  const tripId = body.trip == null || body.trip === '' ? null : Number(body.trip);
  if (tripId !== null && !getTrip(tripId)) {
    res.status(400).json({ error: 'Tren inexistent' });
    return;
  }
  let delayMin: number | null = null;
  if (type === 'intarziere') {
    delayMin = Number(body.delayMin);
    if (tripId === null) {
      res.status(400).json({ error: 'Pentru o întârziere alege trenul' });
      return;
    }
    if (!Number.isInteger(delayMin) || delayMin < 1 || delayMin > 1440) {
      res.status(400).json({ error: 'Întârzierea trebuie să fie între 1 și 1440 de minute' });
      return;
    }
  }
  const description = String(body.description ?? '').trim().slice(0, 1000) || null;

  const { rows } = await pool.query(
    `INSERT INTO reports (user_id, trip_id, station_id, type, delay_min, description)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, status, created_at`,
    [req.user!.id, tripId, station.id, type, delayMin, description],
  );
  res.status(201).json(rows[0]);
});

// GET /api/reports/heatmap?days=30 -> approved reports as GeoJSON points (public)
reportsRouter.get('/heatmap', async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
  const { rows } = await pool.query(
    `SELECT r.id, r.type, r.delay_min, r.created_at, s.name AS station,
            ST_X(s.geom) AS lon, ST_Y(s.geom) AS lat
     FROM reports r JOIN stations s ON s.id = r.station_id
     WHERE r.status = 'aprobat' AND r.created_at > now() - make_interval(days => $1)`,
    [days],
  );
  res.json({
    type: 'FeatureCollection',
    features: rows.map((r) => ({
      type: 'Feature',
      properties: {
        id: r.id,
        type: r.type,
        station: r.station,
        delay_min: r.delay_min,
        // Long delays weigh more on the heatmap.
        weight: r.type === 'intarziere' ? 1 + Math.min(r.delay_min, 120) / 30 : 1,
        created_at: r.created_at,
      },
      geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
    })),
  });
});
