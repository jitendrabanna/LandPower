-- Operational follow-up and bank preparation stay under the canonical enquiry.
-- No payment, allocation, consent or provider status is inferred from these rows.
CREATE TABLE rt_sales_followups (
 id uuid PRIMARY KEY, enquiry_ref text NOT NULL CHECK(enquiry_ref ~ '^ENQ-[0-9]{4,}$'),
 actor_id uuid NOT NULL REFERENCES rt_accounts(id), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 channel text NOT NULL CHECK(channel IN ('Phone call','Site visit','In person','Email')),
 outcome text NOT NULL CHECK(outcome IN ('Contacted','No answer','Callback requested','Documents requested')),
 contact_at timestamptz NOT NULL, next_at timestamptz,
 note_id uuid REFERENCES rt_request_message_publications(id),
 supersedes uuid UNIQUE REFERENCES rt_sales_followups(id),
 mode text NOT NULL CHECK(mode IN ('record','correct','reschedule')),
 CHECK((mode='record')=(supersedes IS NULL))
);
CREATE INDEX rt_sales_followup_parent ON rt_sales_followups(enquiry_ref,recorded_at,id);
CREATE TABLE rt_sales_bank_preparations (
 id uuid PRIMARY KEY, enquiry_ref text NOT NULL CHECK(enquiry_ref ~ '^ENQ-[0-9]{4,}$'),
 bank_id text NOT NULL, bank_name text NOT NULL, document_versions jsonb NOT NULL CHECK(jsonb_typeof(document_versions)='array'),
 actor_id uuid NOT NULL REFERENCES rt_accounts(id), created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX rt_sales_bank_parent ON rt_sales_bank_preparations(enquiry_ref,created_at,id);
CREATE TABLE rt_sales_workflow_events (
 id uuid PRIMARY KEY, enquiry_ref text NOT NULL CHECK(enquiry_ref ~ '^ENQ-[0-9]{4,}$'),
 actor_id uuid NOT NULL REFERENCES rt_accounts(id), at timestamptz NOT NULL DEFAULT clock_timestamp(),
 kind text NOT NULL CHECK(kind IN ('follow-up','correct','reschedule','bank-prepared','closed','reopened')),
 details jsonb NOT NULL CHECK(jsonb_typeof(details)='object')
);
CREATE INDEX rt_sales_events_parent ON rt_sales_workflow_events(enquiry_ref,at,id);
REVOKE ALL ON rt_sales_followups,rt_sales_bank_preparations,rt_sales_workflow_events FROM PUBLIC;
