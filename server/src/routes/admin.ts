import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('administrator'));

const STATUSES = ['in_asteptare', 'aprobat', 'respins'];

// GET /api/admin/reports?status=in_asteptare
adminRouter.get('/reports', async (req, res) => {
  const status = String(req.query.status ?? 'in_asteptare');
  if (!STATUSES.includes(status)) {
    res.status(400).json({ error: 'Status invalid' });
    return;
  }
  const { rows } = await pool.query(
    `SELECT r.id, r.type, r.delay_min AS "delayMin", r.description, r.status, r.created_at AS "createdAt",
            u.email AS "userEmail", s.name AS station,
            CASE WHEN t.id IS NULL THEN NULL ELSE t.category || ' ' || t.train_number END AS train
     FROM reports r
     JOIN users u ON u.id = r.user_id
     LEFT JOIN stations s ON s.id = r.station_id
     LEFT JOIN trips t ON t.id = r.trip_id
     WHERE r.status = $1
     ORDER BY r.created_at DESC
     LIMIT 200`,
    [status],
  );
  res.json(rows);
});

// PATCH /api/admin/reports/:id { status: 'aprobat' | 'respins' | 'in_asteptare' }
adminRouter.patch('/reports/:id', async (req, res) => {
  const status = String(req.body?.status ?? '');
  if (!STATUSES.includes(status)) {
    res.status(400).json({ error: 'Status invalid' });
    return;
  }
  const { rows } = await pool.query('UPDATE reports SET status = $1 WHERE id = $2 RETURNING id, status', [
    status,
    Number(req.params.id) || 0,
  ]);
  if (!rows.length) {
    res.status(404).json({ error: 'Raportare inexistentă' });
    return;
  }
  res.json(rows[0]);
});
