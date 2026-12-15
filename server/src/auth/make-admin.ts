// Gives the administrator role to an existing account.
// Usage: npm run make-admin -- email@example.com
import { pool } from '../db.js';

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: npm run make-admin -- email@example.com');
  process.exit(1);
}
const { rowCount } = await pool.query("UPDATE users SET role = 'administrator' WHERE email = $1", [email]);
console.log(rowCount ? `${email} is now an administrator` : `No account with email ${email}`);
await pool.end();
process.exit(rowCount ? 0 : 1);
