import bcrypt from 'bcrypt';
import { Router } from 'express';
import { signToken, type PublicUser } from '../auth/tokens.js';
import { pool } from '../db.js';

export const authRouter = Router();

const BCRYPT_ROUNDS = 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanEmail(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

// POST /api/auth/register { email, password, name? } -> { token, user }
authRouter.post('/register', async (req, res) => {
  const email = cleanEmail(req.body?.email);
  const password = String(req.body?.password ?? '');
  const name = String(req.body?.name ?? '').trim() || null;

  if (!EMAIL_RE.test(email) || email.length > 254) {
    res.status(400).json({ error: 'Adresă de email invalidă' });
    return;
  }
  if (password.length < 8 || password.length > 72) {
    res.status(400).json({ error: 'Parola trebuie să aibă între 8 și 72 de caractere' });
    return;
  }
  if (name && name.length > 50) {
    res.status(400).json({ error: 'Numele poate avea cel mult 50 de caractere' });
    return;
  }

  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const { rows } = await pool.query(
    `INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, email, name, role`,
    [email, hash, name],
  );
  if (!rows.length) {
    res.status(409).json({ error: 'Există deja un cont cu acest email' });
    return;
  }
  const user: PublicUser = rows[0];
  res.status(201).json({ token: signToken(user), user });
});
