-- Additive v5: self-registration is separate from established staff-created identity evidence.
ALTER TABLE rt_customers ALTER COLUMN aadhaar_cipher DROP NOT NULL;
ALTER TABLE rt_customers ALTER COLUMN aadhaar_lookup DROP NOT NULL;
ALTER TABLE rt_customers ALTER COLUMN aadhaar_last4 DROP NOT NULL;
ALTER TABLE rt_customers ADD CONSTRAINT rt_customer_identity_complete CHECK (
  (aadhaar_cipher IS NULL AND aadhaar_lookup IS NULL AND aadhaar_last4 IS NULL) OR
  (aadhaar_cipher IS NOT NULL AND aadhaar_lookup IS NOT NULL AND aadhaar_last4 IS NOT NULL));
ALTER TABLE rt_customers ADD COLUMN signup_origin text NOT NULL DEFAULT 'legacy' CHECK (signup_origin IN ('legacy','self'));
ALTER TABLE rt_customers DROP CONSTRAINT rt_customers_email_key;
-- Preserve legacy directory uniqueness. Self-registration's secondary email is NOT an authentication alias.
CREATE UNIQUE INDEX rt_customer_legacy_email ON rt_customers(email) WHERE signup_origin='legacy';
-- rt_accounts.login remains the unique, authoritative credential identity; existing logins are unchanged.
CREATE TABLE rt_signup_attempts (
  id uuid PRIMARY KEY, token_hash text NOT NULL UNIQUE,
  purpose text NOT NULL DEFAULT 'customer-registration' CHECK(purpose='customer-registration'),
  details jsonb NOT NULL, channel text NOT NULL CHECK(channel IN ('email','sms')), destination text NOT NULL,
  revision integer NOT NULL DEFAULT 0, current_delivery uuid,
  verified_at timestamptz, grant_expires_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '30 minutes',
  completed_at timestamptz, completed_operation uuid, completion_fingerprint text,
  account_id uuid REFERENCES rt_accounts(id), session_cipher text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE rt_signup_deliveries (
  id uuid PRIMARY KEY, attempt_id uuid NOT NULL REFERENCES rt_signup_attempts(id),
  fingerprint text NOT NULL, revision integer NOT NULL, channel text NOT NULL CHECK(channel IN ('email','sms')),
  destination text NOT NULL, state text NOT NULL CHECK(state IN ('Sending','Requested','Unavailable')),
  sid text UNIQUE, expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX rt_signup_delivery_destination ON rt_signup_deliveries(destination,created_at);
CREATE INDEX rt_signup_attempt_destination ON rt_signup_attempts(destination);
