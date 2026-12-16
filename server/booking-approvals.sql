-- Additive, append-only records. The existing sales enquiry and inventory
-- remain in rt_demo_journey. No hold, payment or customer account is created.
CREATE SEQUENCE rt_booking_reference;
CREATE TABLE rt_booking_approvals (
 reference text PRIMARY KEY CHECK(reference ~ '^BKG-[0-9]{4,}$'),
 enquiry_ref text UNIQUE NOT NULL CHECK(enquiry_ref ~ '^ENQ-[0-9]{4,}$'),
 source_id uuid UNIQUE NOT NULL,
 venture_id text NOT NULL, plot_id text NOT NULL,
 customer_id uuid REFERENCES rt_customers(id), account_id uuid REFERENCES rt_accounts(id),
 CHECK ((customer_id IS NULL)=(account_id IS NULL)),
 UNIQUE(reference,venture_id,plot_id)
);
CREATE TABLE rt_booking_submissions (
 reference text NOT NULL REFERENCES rt_booking_approvals(reference),
 revision integer NOT NULL CHECK(revision>0), id uuid UNIQUE NOT NULL,
 maker uuid NOT NULL REFERENCES rt_accounts(id), maker_name text NOT NULL,
 submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 identity jsonb NOT NULL CHECK(jsonb_typeof(identity)='object'),
 received boolean NOT NULL, remarks text NOT NULL CHECK(length(remarks)<=1000),
 venture text NOT NULL, plot_number text NOT NULL, funding text NOT NULL CHECK(funding IN ('own','bank')),
 preferred_bank text, PRIMARY KEY(reference,revision), UNIQUE(reference,revision,maker)
);
CREATE TABLE rt_booking_files (
 reference text NOT NULL, revision integer NOT NULL, version_id uuid NOT NULL REFERENCES rt_sales_document_versions(id),
 PRIMARY KEY(reference,revision,version_id),
 FOREIGN KEY(reference,revision) REFERENCES rt_booking_submissions(reference,revision)
);
CREATE TABLE rt_booking_decisions (
 reference text NOT NULL, revision integer NOT NULL, id uuid UNIQUE NOT NULL,
 maker uuid NOT NULL, checker uuid NOT NULL REFERENCES rt_accounts(id), checker_name text NOT NULL,
 decided_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 outcome text NOT NULL CHECK(outcome IN ('Approved','Returned for Correction','Rejected')),
 reason text NOT NULL CHECK(length(reason)<=1000 AND (outcome='Approved' OR length(trim(reason))>0)),
 CHECK(maker<>checker), PRIMARY KEY(reference,revision), UNIQUE(reference,revision,outcome),
 FOREIGN KEY(reference,revision,maker) REFERENCES rt_booking_submissions(reference,revision,maker)
);
-- The submitted identity and source customer link are immutable, including for guests.
CREATE TABLE rt_confirmed_bookings (
 reference text PRIMARY KEY, revision integer NOT NULL, venture_id text NOT NULL, plot_id text NOT NULL,
 outcome text NOT NULL DEFAULT 'Approved' CHECK(outcome='Approved'),
 UNIQUE(venture_id,plot_id),
 FOREIGN KEY(reference,venture_id,plot_id) REFERENCES rt_booking_approvals(reference,venture_id,plot_id),
 FOREIGN KEY(reference,revision,outcome) REFERENCES rt_booking_decisions(reference,revision,outcome)
);
CREATE VIEW rt_booking_queue AS
 SELECT DISTINCT ON (a.reference) a.reference,a.enquiry_ref,a.venture_id,a.plot_id,
 s.venture,s.plot_number,s.identity->>'name' AS customer,s.maker_name,s.submitted_at,s.revision,
 coalesce(d.outcome,'Pending Admin Approval') AS status
 FROM rt_booking_approvals a JOIN rt_booking_submissions s USING(reference)
 LEFT JOIN rt_booking_decisions d USING(reference,revision)
 ORDER BY a.reference,s.revision DESC;
REVOKE ALL ON rt_booking_approvals,rt_booking_submissions,rt_booking_files,rt_booking_decisions,rt_confirmed_bookings,rt_booking_queue FROM PUBLIC;
