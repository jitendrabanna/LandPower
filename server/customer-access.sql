-- B5-03: initialize OFF once. Later migrations/startup preserve the saved choice.
ALTER TABLE rt_website_settings ADD COLUMN customer_login_enabled boolean NOT NULL DEFAULT false;
CREATE TABLE rt_guest_booking_requests (
 id uuid PRIMARY KEY,
 fingerprint text NOT NULL,
 result jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
