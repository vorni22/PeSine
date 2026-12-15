import pg from 'pg';
import { config } from './config.js';

// Return dates as 'YYYY-MM-DD' strings instead of JS Date objects.
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);

export const pool = new pg.Pool({ connectionString: config.databaseUrl });
