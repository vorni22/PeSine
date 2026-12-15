import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { pool } from './db.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { countiesRouter } from './routes/counties.js';
import { reportsRouter } from './routes/reports.js';
import { isochronesRouter } from './routes/isochrones.js';
import { routesRouter } from './routes/routes.js';
import { stationsRouter } from './routes/stations.js';
import { trainsRouter } from './routes/trains.js';

export const app = express();

app.use(cors({ origin: config.corsOrigin }));
app.use(express.json());

app.get('/api/health', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT postgis_version() AS postgis');
    res.json({ status: 'ok', postgis: rows[0].postgis });
  } catch (err) {
    res.status(503).json({ status: 'db error', error: (err as Error).message });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/stations', stationsRouter);
app.use('/api/counties', countiesRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/isochrones', isochronesRouter);
app.use('/api/routes', routesRouter);
app.use('/api/trains', trainsRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Negăsit' });
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Eroare internă' });
});
