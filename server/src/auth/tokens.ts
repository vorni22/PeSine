import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export type Role = 'utilizator' | 'administrator';

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
}

const EXPIRES_IN = '7d';

export function signToken(user: PublicUser): string {
  return jwt.sign({ role: user.role }, config.jwtSecret, { subject: user.id, expiresIn: EXPIRES_IN });
}
