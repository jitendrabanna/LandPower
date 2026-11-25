import { Pool } from 'pg';
import { protection } from './security.ts';
export function config() {
  const database = process.env.DATABASE_URL;
  const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:5183';
  if (!database) throw new Error('DATABASE_URL is missing. Run npm run server:setup first.');
  const parsed = new URL(origin), production = process.env.NODE_ENV === 'production';
  if (production && parsed.protocol !== 'https:') throw new Error('Production requires an HTTPS APP_ORIGIN.');
  if (!production && !['127.0.0.1','localhost'].includes(parsed.hostname)) throw new Error('Development is restricted to localhost.');
  const secrets = protection(process.env.IDENTITY_ENCRYPTION_KEY || '', process.env.IDENTITY_LOOKUP_KEY || '');
  const pool=new Pool({connectionString: database, max: 10, connectionTimeoutMillis: 5000, statement_timeout: 10000});
  pool.on('error',()=>process.stderr.write('An idle database connection closed; the next request will reconnect.\n'));
  return { pool, origin, production, secrets, port: Number(process.env.PORT || 5283) };
}
