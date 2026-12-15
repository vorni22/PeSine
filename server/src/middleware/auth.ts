import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { PublicUser, Role } from '../auth/tokens.js';
import { config } from '../config.js';
import { pool } from '../db.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: PublicUser;
  }
}

// Requires a valid "Authorization: Bearer <jwt>" header. The user is reloaded from the
// database, so deleted users and role changes take effect immediately.
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autentificare necesară' });
    return;
  }
  let userId: string;
  try {
    userId = String((jwt.verify(header.slice(7), config.jwtSecret) as jwt.JwtPayload).sub);
  } catch {
    res.status(401).json({ error: 'Sesiune expirată, autentifică-te din nou' });
    return;
  }
  const { rows } = await pool.query('SELECT id, email, name, role FROM users WHERE id = $1', [userId]);
  if (!rows.length) {
    res.status(401).json({ error: 'Cont inexistent' });
    return;
  }
  req.user = rows[0];
  next();
}

export function requireRole(role: Role) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.user?.role !== role) {
      res.status(403).json({ error: 'Acces interzis' });
      return;
    }
    next();
  };
}
