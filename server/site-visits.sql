-- Additive public submission receipts. The enquiry itself remains in rt_demo_journey.
-- The unguessable invocation ID is a receipt capability, never an enquiry read grant.
CREATE TABLE rt_site_visit_requests (
  id uuid PRIMARY KEY,
  customer_id uuid REFERENCES rt_customers(id),
  fingerprint text NOT NULL,
  reference text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
