-- Extend the existing outbound ledger. No notification backfill or business-event subscription.
ALTER TABLE rt_outbound_operations DROP CONSTRAINT rt_outbound_operations_kind_check;
ALTER TABLE rt_outbound_operations ADD CHECK(kind IN ('sms','bank','whatsapp'));
ALTER TABLE rt_outbound_operations DROP CONSTRAINT rt_outbound_operations_status_check;
ALTER TABLE rt_outbound_operations ADD CHECK(status IN ('held','queued','checking','dispatching','accepted','sent','delivered','read','acknowledged','failed','unconfirmed','cancelled','retry_scheduled','expired'));
ALTER TABLE rt_outbound_operations ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE rt_outbound_operations ADD CHECK(kind='whatsapp' OR customer_id IS NOT NULL);
ALTER TABLE rt_outbound_operations ADD COLUMN archived_at timestamptz;
ALTER TABLE rt_outbound_events DROP CONSTRAINT rt_outbound_events_kind_check;
ALTER TABLE rt_outbound_events ADD CHECK(kind IN ('sms','bank','whatsapp'));
CREATE TABLE rt_whatsapp_settings (
 id integer PRIMARY KEY CHECK(id=1), controller_id uuid REFERENCES rt_accounts(id), sales_id uuid REFERENCES rt_accounts(id),
 paused boolean NOT NULL DEFAULT true, revision integer NOT NULL DEFAULT 0,
 configuration_hash text, connection jsonb NOT NULL DEFAULT '{}', checked_at timestamptz,
 webhook_hash text, webhook_verified_at timestamptz, authenticated_post_at timestamptz, authenticated_post_hash text,
 not_before timestamptz, changed_at timestamptz, changed_by uuid REFERENCES rt_accounts(id)
);
INSERT INTO rt_whatsapp_settings(id,controller_id,sales_id)
 SELECT 1,(SELECT controller_id FROM rt_bot_settings WHERE id=1),(SELECT id FROM rt_accounts WHERE lower(login)='saleslp' AND role='sales' AND active);
CREATE TABLE rt_communication_preferences (
 account_id uuid NOT NULL REFERENCES rt_accounts(id), channel text NOT NULL CHECK(channel='whatsapp'),
 permitted boolean NOT NULL DEFAULT false, destination text NOT NULL, source text NOT NULL CHECK(source IN ('recorded_permission','opt_out')),
 recorded_by uuid NOT NULL REFERENCES rt_accounts(id), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(account_id,channel)
);
CREATE TABLE rt_outbound_attempts (
 id uuid PRIMARY KEY, operation_id uuid NOT NULL REFERENCES rt_outbound_operations(id), number integer NOT NULL,
 provider text NOT NULL, environment text NOT NULL, provider_account text NOT NULL, sender_id text NOT NULL,
 configuration_hash text NOT NULL, destination text NOT NULL, template jsonb NOT NULL, payload jsonb NOT NULL,
 claim_id uuid NOT NULL, lease_until timestamptz NOT NULL, started_at timestamptz, response_at timestamptz,
 status text NOT NULL CHECK(status IN ('checking','dispatching','accepted','sent','delivered','read','failed','unconfirmed','held')),
 reason text, error_code integer, provider_id text, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(operation_id,number)
);
CREATE UNIQUE INDEX outbound_attempt_provider ON rt_outbound_attempts(provider,environment,provider_account,sender_id,provider_id) WHERE provider_id IS NOT NULL;
CREATE UNIQUE INDEX outbound_attempt_flight ON rt_outbound_attempts(operation_id) WHERE status IN ('checking','dispatching');
CREATE INDEX outbound_attempt_parent ON rt_outbound_attempts(operation_id,number);
REVOKE ALL ON rt_whatsapp_settings,rt_communication_preferences,rt_outbound_attempts FROM PUBLIC;
