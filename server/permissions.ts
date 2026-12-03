import type { PoolClient } from 'pg';
export async function grantRuntime(db:PoolClient){
  await db.query('GRANT USAGE ON SCHEMA public TO radiant_app');
  await db.query('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM radiant_app');
  await db.query('GRANT SELECT,INSERT ON rt_customers,rt_accounts,rt_projects,rt_reservations,rt_operations,rt_audit TO radiant_app');
  await db.query('GRANT SELECT,INSERT,UPDATE ON rt_plots,rt_login_limits TO radiant_app');
  await db.query('GRANT SELECT,INSERT,DELETE ON rt_sessions TO radiant_app');
  // PostgreSQL row-locking SELECTs need UPDATE privilege on at least one column.
  await db.query('GRANT UPDATE(access_revision) ON rt_accounts TO radiant_app');
  await db.query('GRANT UPDATE(name) ON rt_customers TO radiant_app');
  await db.query('GRANT UPDATE(revision) ON rt_projects TO radiant_app');
  await db.query('GRANT UPDATE(csrf) ON rt_sessions TO radiant_app');
  await db.query('GRANT SELECT,INSERT,UPDATE,DELETE ON rt_invitations TO radiant_app');
  if((await db.query("SELECT to_regclass('rt_gallery_media') AS present")).rows[0].present){
    await db.query('GRANT SELECT,INSERT,UPDATE ON rt_gallery_ventures,rt_gallery_media,rt_demo_journey TO radiant_app');
    await db.query('GRANT SELECT ON rt_gallery_assignments TO radiant_app');
  }
  await db.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO radiant_app');
}
