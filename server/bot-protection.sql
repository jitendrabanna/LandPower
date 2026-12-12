-- Additive, once-only deployment settings. Credentials stay in server configuration.
CREATE TABLE rt_bot_settings (
 id integer PRIMARY KEY CHECK(id=1), controller_id uuid REFERENCES rt_accounts(id),
 requested boolean NOT NULL DEFAULT false, revision integer NOT NULL DEFAULT 0,
 operation_id uuid, changed_by uuid REFERENCES rt_accounts(id), changed_at timestamptz,
 form_digest text, edge_binding jsonb, outcome text NOT NULL DEFAULT 'Setup incomplete',
 components jsonb NOT NULL DEFAULT '{}', checked_at timestamptz
);
INSERT INTO rt_bot_settings(id,controller_id)
 SELECT 1,(SELECT id FROM rt_accounts WHERE lower(login)='adminlp' AND role='admin' AND active);
CREATE TABLE rt_bot_admissions (
 id text PRIMARY KEY, operation_id uuid NOT NULL, action text NOT NULL,
 owner_key text NOT NULL, fingerprint text NOT NULL, revision integer NOT NULL,
 accepted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '10 minutes'
);
-- A token is permanently bound to one admission; only its hash is stored.
CREATE TABLE rt_bot_tokens (
 token_hash text PRIMARY KEY, admission_id text NOT NULL, verification_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE rt_bot_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id uuid REFERENCES rt_accounts(id), operation_id uuid, revision integer NOT NULL,
 event text NOT NULL, details jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE rt_bot_instances (
 id uuid PRIMARY KEY, form_digest text NOT NULL, revision integer NOT NULL,
 seen_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
