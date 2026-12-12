-- No backfill: historical request intents and mock referrals cannot become live jobs.
CREATE TABLE rt_bank_authorisations (
 id uuid PRIMARY KEY, enquiry_ref text NOT NULL, account_id uuid NOT NULL REFERENCES rt_accounts(id), customer_id uuid NOT NULL REFERENCES rt_customers(id),
 bank_id text NOT NULL, purpose text NOT NULL, scope_hash text NOT NULL, snapshot jsonb NOT NULL, wording_version text NOT NULL, language text NOT NULL,
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(), revoked_at timestamptz
);
CREATE INDEX bank_authorisation_parent ON rt_bank_authorisations(enquiry_ref,granted_at,id);
CREATE TABLE rt_outbound_operations (
 id uuid PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('sms','bank')), event_key text NOT NULL UNIQUE, enquiry_ref text NOT NULL,
 actor_id uuid NOT NULL REFERENCES rt_accounts(id), actor_revision integer NOT NULL, customer_id uuid NOT NULL REFERENCES rt_customers(id), account_id uuid NOT NULL REFERENCES rt_accounts(id),
 provider text NOT NULL, environment text NOT NULL, provider_account text NOT NULL, test_only boolean NOT NULL DEFAULT false,
 payload jsonb NOT NULL, grant_id uuid REFERENCES rt_bank_authorisations(id), preparation_id uuid REFERENCES rt_sales_bank_preparations(id), replaces uuid REFERENCES rt_outbound_operations(id),
 status text NOT NULL CHECK(status IN ('held','queued','checking','dispatching','accepted','delivered','acknowledged','failed','unconfirmed','cancelled')),
 reason text, attempt_count integer NOT NULL DEFAULT 0, poll_count integer NOT NULL DEFAULT 0, next_at timestamptz, lease_until timestamptz, claim_id uuid,
 provider_id text, display_reference text, last_provider_event text, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX outbound_provider_identity ON rt_outbound_operations(provider,environment,provider_account,provider_id) WHERE provider_id IS NOT NULL;
CREATE UNIQUE INDEX bank_one_unresolved_submission ON rt_outbound_operations(enquiry_ref) WHERE kind='bank' AND status IN ('queued','checking','dispatching','accepted','acknowledged','unconfirmed');
CREATE INDEX outbound_work ON rt_outbound_operations(status,next_at,created_at);
CREATE INDEX outbound_parent ON rt_outbound_operations(enquiry_ref,kind,created_at,id);
CREATE TABLE rt_outbound_events (
 id bigserial PRIMARY KEY, operation_id uuid REFERENCES rt_outbound_operations(id), enquiry_ref text NOT NULL, kind text NOT NULL CHECK(kind IN ('sms','bank')),
 label text NOT NULL, source text NOT NULL, actor_id uuid REFERENCES rt_accounts(id), occurred_at timestamptz NOT NULL, received_at timestamptz NOT NULL DEFAULT clock_timestamp(), private_evidence jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX outbound_history ON rt_outbound_events(enquiry_ref,kind,id);
CREATE TABLE rt_provider_events (
 id bigserial PRIMARY KEY, provider text NOT NULL, environment text NOT NULL, provider_account text NOT NULL, event_key text NOT NULL,
 provider_id text NOT NULL, operation_id uuid REFERENCES rt_outbound_operations(id), occurred_at timestamptz NOT NULL, received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 verified_event jsonb NOT NULL, applied boolean NOT NULL DEFAULT false, UNIQUE(provider,environment,provider_account,event_key)
);
CREATE TABLE rt_bank_manual_evidence (
 id uuid PRIMARY KEY, enquiry_ref text NOT NULL, bank_id text NOT NULL, note_id uuid NOT NULL REFERENCES rt_request_message_publications(id),
 outcome text NOT NULL, channel text NOT NULL, occurred_at timestamptz NOT NULL, private_reference text, display_reference text, captured_by uuid NOT NULL REFERENCES rt_accounts(id), captured_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE rt_bank_manual_events (
 id uuid PRIMARY KEY, enquiry_ref text NOT NULL, evidence_id uuid NOT NULL UNIQUE REFERENCES rt_bank_manual_evidence(id),
 actor_id uuid NOT NULL REFERENCES rt_accounts(id), grant_id uuid REFERENCES rt_bank_authorisations(id), preparation_id uuid REFERENCES rt_sales_bank_preparations(id), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON rt_bank_authorisations,rt_outbound_operations,rt_outbound_events,rt_provider_events,rt_bank_manual_evidence,rt_bank_manual_events FROM PUBLIC;
