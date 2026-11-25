// Read-only deployment check: intentionally outputs counts/permissions, never customer data or secrets.
import { config } from './config.ts';
const c=config();
try{
  const version=(await c.pool.query('SHOW server_version')).rows[0].server_version;
  const role=(await c.pool.query('SELECT current_user AS role,rolsuper FROM pg_roles WHERE rolname=current_user')).rows[0];
  const counts=(await c.pool.query(`SELECT (SELECT count(*) FROM rt_accounts)::integer AS accounts,(SELECT count(*) FROM rt_customers)::integer AS customers,(SELECT count(*) FROM rt_projects)::integer AS projects,(SELECT count(*) FROM rt_reservations)::integer AS reservations`)).rows[0];
  process.stdout.write(JSON.stringify({version,role,counts},null,2)+'\n');
}finally{await c.pool.end();}
