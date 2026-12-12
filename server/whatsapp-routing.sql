-- Prospective activation is an explicit owner action, never a migration/backfill.
ALTER TABLE rt_whatsapp_settings ADD COLUMN routing_activated_at timestamptz;
ALTER TABLE rt_whatsapp_settings ADD COLUMN routing_origin text;
ALTER TABLE rt_whatsapp_settings ADD COLUMN routing_environment text;
ALTER TABLE rt_whatsapp_settings ADD COLUMN routing_version integer;
ALTER TABLE rt_outbound_operations ALTER COLUMN actor_id DROP NOT NULL;
ALTER TABLE rt_outbound_operations ALTER COLUMN account_id DROP NOT NULL;
ALTER TABLE rt_outbound_operations ADD CHECK(kind='whatsapp' OR (actor_id IS NOT NULL AND account_id IS NOT NULL));
ALTER TABLE rt_outbound_operations ADD COLUMN source_event_id text;
ALTER TABLE rt_outbound_operations ADD COLUMN recipient_slot text CHECK(recipient_slot IN ('admin','sales'));
CREATE UNIQUE INDEX whatsapp_business_event_recipient ON rt_outbound_operations(environment,source_event_id,account_id) WHERE kind='whatsapp' AND source_event_id IS NOT NULL AND account_id IS NOT NULL;
CREATE UNIQUE INDEX whatsapp_business_event_slot ON rt_outbound_operations(environment,source_event_id,recipient_slot) WHERE kind='whatsapp' AND source_event_id IS NOT NULL;
CREATE INDEX whatsapp_business_history ON rt_outbound_operations(environment,(payload->'source'->>'module'),created_at,id) WHERE kind='whatsapp';
