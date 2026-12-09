-- Additive migration: existing identities/history are retained, never marked verified retroactively.
ALTER TABLE rt_customers ADD COLUMN location text;
ALTER TABLE rt_customers ADD COLUMN email_verified_at timestamptz;
ALTER TABLE rt_customers ADD COLUMN phone_verified_at timestamptz;
ALTER TABLE rt_customers ADD CONSTRAINT rt_customer_location_length CHECK (location IS NULL OR length(location) BETWEEN 1 AND 240);
CREATE TABLE rt_registration_requests (
  id uuid PRIMARY KEY, token_hash text NOT NULL, fingerprint text NOT NULL,
  customer_id uuid NOT NULL REFERENCES rt_customers(id), created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE rt_customer_activation (
  customer_id uuid PRIMARY KEY REFERENCES rt_customers(id), token_hash text UNIQUE,
  password_hash text, email_sid text, phone_sid text, email_attempt uuid, phone_attempt uuid,
  email_expires_at timestamptz, phone_expires_at timestamptz,
  email_verified_at timestamptz, phone_verified_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '24 hours',
  completed_request uuid, completion_fingerprint text, session_cipher text, completed_at timestamptz
);
CREATE TABLE rt_verification_delivery (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL REFERENCES rt_customers(id), channel text NOT NULL CHECK(channel IN ('email','sms')),
  state text NOT NULL CHECK(state IN ('Sending','Requested','Unavailable')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX rt_verification_delivery_customer ON rt_verification_delivery(customer_id,channel,created_at);
