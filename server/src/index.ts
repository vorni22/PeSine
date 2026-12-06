import cors from 'cors';
import express from 'express';
import pg from 'pg';

const port = Number(process.env.PORT ?? 3000);
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN }));
app.use(express.json());

app.get('/api/health', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT postgis_version() AS postgis');
    res.json({ status: 'ok', postgis: rows[0].postgis });
  } catch (err) {
    res.status(503).json({ status: 'db error', error: (err as Error).message });
  }
});

app.listen(port, () => console.log(`API on http://localhost:${port}`));
