-- B3-01 additive contact model. Login aliases and registration identity remain unchanged.
ALTER TABLE rt_accounts ADD COLUMN contact_email text;
ALTER TABLE rt_accounts ADD COLUMN contact_mobile text;
ALTER TABLE rt_accounts ADD COLUMN contact_email_verified_at timestamptz;
ALTER TABLE rt_accounts ADD COLUMN contact_mobile_verified_at timestamptz;
ALTER TABLE rt_accounts ADD COLUMN contact_revision integer NOT NULL DEFAULT 0 CHECK(contact_revision>=0);
ALTER TABLE rt_accounts ADD CONSTRAINT rt_contact_email_format CHECK(contact_email IS NULL OR (contact_email=lower(btrim(contact_email)) AND contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' AND length(contact_email)<=254));
ALTER TABLE rt_accounts ADD CONSTRAINT rt_contact_mobile_format CHECK(contact_mobile IS NULL OR contact_mobile ~ '^\+[1-9][0-9]{7,14}$');
UPDATE rt_accounts a SET contact_email=c.email,contact_mobile=regexp_replace(c.mobile,'[ ()-]','','g'),contact_email_verified_at=c.email_verified_at,contact_mobile_verified_at=c.phone_verified_at FROM rt_customers c WHERE c.id=a.customer_id;
CREATE FUNCTION rt_account_contact_initialise() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.customer_id IS NOT NULL THEN
  SELECT c.email,regexp_replace(c.mobile,'[ ()-]','','g'),c.email_verified_at,c.phone_verified_at
   INTO NEW.contact_email,NEW.contact_mobile,NEW.contact_email_verified_at,NEW.contact_mobile_verified_at FROM rt_customers c WHERE c.id=NEW.customer_id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER rt_account_contact_initialise BEFORE INSERT ON rt_accounts FOR EACH ROW EXECUTE FUNCTION rt_account_contact_initialise();
CREATE FUNCTION rt_account_contact_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.contact_email IS DISTINCT FROM OLD.contact_email THEN NEW.contact_email_verified_at:=NULL; END IF;
 IF NEW.contact_mobile IS DISTINCT FROM OLD.contact_mobile THEN NEW.contact_mobile_verified_at:=NULL; END IF;
 IF ROW(NEW.contact_email,NEW.contact_mobile,NEW.contact_email_verified_at,NEW.contact_mobile_verified_at) IS DISTINCT FROM ROW(OLD.contact_email,OLD.contact_mobile,OLD.contact_email_verified_at,OLD.contact_mobile_verified_at) THEN
  NEW.contact_revision:=OLD.contact_revision+1;
 ELSIF NEW.contact_revision IS DISTINCT FROM OLD.contact_revision THEN RAISE EXCEPTION 'Contact revision is managed by the database'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER rt_account_contact_change BEFORE UPDATE ON rt_accounts FOR EACH ROW EXECUTE FUNCTION rt_account_contact_change();
-- Customer directory/profile projection; historical enquiry snapshots are not touched.
CREATE VIEW rt_current_customer_contacts WITH (security_invoker=true) AS
 SELECT c.id,c.name,CASE WHEN a.id IS NULL THEN c.email ELSE a.contact_email END AS email,
 CASE WHEN a.id IS NULL THEN c.mobile ELSE a.contact_mobile END AS mobile,c.location,
 c.aadhaar_last4,c.aadhaar_lookup,c.pan_last4,c.source_profile_id,c.created_at,
 CASE WHEN a.id IS NULL THEN c.email_verified_at ELSE a.contact_email_verified_at END AS email_verified_at,
 CASE WHEN a.id IS NULL THEN c.phone_verified_at ELSE a.contact_mobile_verified_at END AS phone_verified_at
 FROM rt_customers c LEFT JOIN rt_accounts a ON a.customer_id=c.id;
-- Owner-only administrative ledger. AES-GCM before-state is never served by application APIs.
CREATE TABLE rt_contact_batches (
 id text PRIMARY KEY CHECK(id='B3-01'), actor_id uuid NOT NULL REFERENCES rt_accounts(id),
 state text NOT NULL CHECK(state IN ('applied','rolled-back')), metadata jsonb NOT NULL,
 before_cipher text NOT NULL, targets jsonb NOT NULL, result jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), rolled_back_at timestamptz
);
