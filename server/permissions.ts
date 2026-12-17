import type { PoolClient } from 'pg';
export async function grantRuntime(db:PoolClient){
  await db.query('GRANT USAGE ON SCHEMA public TO radiant_app');
  await db.query('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM radiant_app');
  if((await db.query("SELECT to_regclass('rt_guest_booking_requests') AS present")).rows[0].present){
    await db.query('GRANT SELECT,INSERT ON rt_guest_booking_requests TO radiant_app');
    await db.query('GRANT UPDATE(customer_login_enabled) ON rt_website_settings TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_website_settings') AS present")).rows[0].present){
    await db.query('GRANT SELECT ON rt_website_settings TO radiant_app');
    await db.query('GRANT UPDATE(home_hero_animation_enabled,revision) ON rt_website_settings TO radiant_app');
  }
  if((await db.query("SELECT 1 FROM information_schema.columns WHERE table_name='rt_accounts' AND column_name='sales_level'")).rowCount)await db.query('GRANT UPDATE(sales_level,sales_lead_id) ON rt_accounts TO radiant_app');
  if((await db.query("SELECT 1 FROM information_schema.columns WHERE table_name='rt_accounts' AND column_name='record_revision'")).rowCount)await db.query('GRANT UPDATE(login,permission_overrides,record_revision,last_sign_in_at) ON rt_accounts TO radiant_app');
  if((await db.query("SELECT to_regclass('rt_login_aliases') AS present")).rows[0].present){
    await db.query('GRANT SELECT,INSERT,UPDATE ON rt_login_aliases TO radiant_app');
    await db.query('GRANT SELECT,INSERT ON rt_public_enquiry_requests TO radiant_app');
    await db.query('GRANT UPDATE(name,role,active) ON rt_accounts TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_signup_attempts') AS present")).rows[0].present)await db.query('GRANT SELECT,INSERT,UPDATE ON rt_signup_attempts,rt_signup_deliveries TO radiant_app');
  if((await db.query("SELECT to_regclass('rt_site_visit_requests') AS present")).rows[0].present)await db.query('GRANT SELECT,INSERT ON rt_site_visit_requests TO radiant_app');
  await db.query('GRANT SELECT,INSERT ON rt_customers,rt_accounts,rt_projects,rt_reservations,rt_operations,rt_audit TO radiant_app');
  await db.query('GRANT SELECT,INSERT,UPDATE ON rt_plots,rt_login_limits TO radiant_app');
  await db.query('GRANT SELECT,INSERT,DELETE ON rt_sessions TO radiant_app');
  // PostgreSQL row-locking SELECTs need UPDATE privilege on at least one column.
  await db.query('GRANT UPDATE(access_revision) ON rt_accounts TO radiant_app');
  await db.query('GRANT UPDATE(name) ON rt_customers TO radiant_app');
  await db.query('GRANT UPDATE(revision) ON rt_projects TO radiant_app');
  await db.query('GRANT UPDATE(csrf) ON rt_sessions TO radiant_app');
  await db.query('GRANT SELECT,INSERT,UPDATE,DELETE ON rt_invitations TO radiant_app');
  if((await db.query("SELECT to_regclass('rt_customer_activation') AS present")).rows[0].present){
    await db.query('GRANT SELECT,INSERT ON rt_registration_requests TO radiant_app');
    await db.query('GRANT SELECT,INSERT,UPDATE ON rt_customer_activation,rt_verification_delivery TO radiant_app');
    await db.query('GRANT UPDATE(email_verified_at,phone_verified_at) ON rt_customers TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_gallery_media') AS present")).rows[0].present){
    await db.query('GRANT SELECT,INSERT,UPDATE ON rt_gallery_ventures,rt_gallery_media,rt_demo_journey TO radiant_app');
    await db.query('GRANT SELECT ON rt_gallery_assignments TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_request_documents') AS present")).rows[0].present){
    await db.query('GRANT SELECT,INSERT,UPDATE ON rt_request_documents TO radiant_app');
    await db.query('GRANT SELECT,INSERT ON rt_request_document_versions TO radiant_app');
    await db.query('GRANT UPDATE(review) ON rt_request_document_versions TO radiant_app');
    await db.query('GRANT SELECT,INSERT ON rt_request_display_copies,rt_request_message_publications,rt_request_activity TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_inventory_changes') AS present")).rows[0].present){
    await db.query('GRANT SELECT,INSERT,UPDATE(status) ON rt_inventory_changes TO radiant_app');
    await db.query('GRANT USAGE ON SEQUENCE rt_inventory_reference TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_inventory_actions') AS present")).rows[0].present){
    await db.query('GRANT UPDATE(revision) ON rt_inventory_changes TO radiant_app');
    await db.query('GRANT SELECT,INSERT ON rt_inventory_actions TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_booking_approvals') AS present")).rows[0].present){
    await db.query('GRANT SELECT,INSERT ON rt_booking_approvals,rt_booking_submissions,rt_booking_files,rt_booking_decisions,rt_confirmed_bookings TO radiant_app');
    await db.query('GRANT USAGE ON SEQUENCE rt_booking_reference TO radiant_app');
    await db.query('GRANT SELECT ON rt_booking_queue TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_sales_document_versions') AS present")).rows[0].present){
    await db.query('GRANT SELECT,INSERT,UPDATE(removed_at,removed_by) ON rt_sales_document_versions TO radiant_app');
    await db.query('GRANT SELECT ON rt_sales_document_index TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_sales_followups') AS present")).rows[0].present)await db.query('GRANT SELECT,INSERT ON rt_sales_followups,rt_sales_bank_preparations,rt_sales_workflow_events TO radiant_app');
  if((await db.query("SELECT to_regclass('rt_outbound_operations') AS present")).rows[0].present){
    await db.query('GRANT SELECT,INSERT ON rt_bank_authorisations,rt_outbound_operations,rt_outbound_events,rt_provider_events,rt_bank_manual_evidence,rt_bank_manual_events TO radiant_app');
    await db.query('GRANT UPDATE(revoked_at) ON rt_bank_authorisations TO radiant_app');
    await db.query('GRANT UPDATE(status,reason,attempt_count,poll_count,next_at,lease_until,claim_id,provider_id,display_reference,last_provider_event,updated_at) ON rt_outbound_operations TO radiant_app');
    await db.query('GRANT UPDATE(operation_id,applied) ON rt_provider_events TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_current_customer_contacts') AS present")).rows[0].present)await db.query('GRANT SELECT ON rt_current_customer_contacts TO radiant_app');
  if((await db.query("SELECT to_regclass('rt_bot_settings') AS present")).rows[0].present){
    await db.query('GRANT SELECT ON rt_bot_settings TO radiant_app');
    await db.query('GRANT UPDATE(requested,revision,operation_id,changed_by,changed_at,outcome,components,checked_at) ON rt_bot_settings TO radiant_app');
    await db.query('GRANT UPDATE(revision,accepted_at,expires_at) ON rt_bot_admissions TO radiant_app');
    await db.query('GRANT SELECT,INSERT ON rt_bot_admissions,rt_bot_tokens,rt_bot_events TO radiant_app');
    await db.query('GRANT SELECT,INSERT,UPDATE ON rt_bot_instances TO radiant_app');
  }
  if((await db.query("SELECT to_regclass('rt_whatsapp_settings') AS present")).rows[0].present){
    await db.query('GRANT SELECT ON rt_whatsapp_settings TO radiant_app');
    await db.query('GRANT UPDATE(paused,revision,configuration_hash,connection,checked_at,webhook_hash,webhook_verified_at,authenticated_post_at,authenticated_post_hash,not_before,changed_at,changed_by) ON rt_whatsapp_settings TO radiant_app');
    await db.query('GRANT SELECT,INSERT,UPDATE ON rt_communication_preferences TO radiant_app');
    await db.query('GRANT SELECT,INSERT,DELETE ON rt_outbound_attempts TO radiant_app');
    await db.query('GRANT UPDATE(status,reason,error_code,provider_id,lease_until,started_at,response_at,updated_at) ON rt_outbound_attempts TO radiant_app');
    await db.query('GRANT UPDATE(payload,archived_at,replaces,provider_account) ON rt_outbound_operations TO radiant_app');
    await db.query('GRANT DELETE ON rt_provider_events,rt_outbound_events TO radiant_app');
  }
  await db.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO radiant_app');
}
