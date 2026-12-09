-- Additive, no credentials or fabricated business records in schema migration.
ALTER TABLE rt_accounts DROP CONSTRAINT rt_accounts_role_check;
ALTER TABLE rt_accounts ADD CONSTRAINT rt_accounts_role_check CHECK(role IN ('admin','customer','inventory','marketing','sales','finance','documentation','support','management'));
ALTER TABLE rt_accounts ADD COLUMN source_profile_id text UNIQUE;
ALTER TABLE rt_customers ADD COLUMN source_profile_id text UNIQUE;
CREATE UNIQUE INDEX rt_accounts_normalized_login ON rt_accounts(lower(login));
CREATE TABLE rt_login_aliases(login text PRIMARY KEY CHECK(login=lower(btrim(login))),account_id uuid NOT NULL REFERENCES rt_accounts(id));
INSERT INTO rt_login_aliases(login,account_id) SELECT lower(login),id FROM rt_accounts;
-- One namespace for old trusted logins and new usernames, including future signup.
CREATE FUNCTION rt_account_login_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.login := lower(btrim(NEW.login));
  INSERT INTO rt_login_aliases(login,account_id) VALUES(NEW.login,NEW.id)
    ON CONFLICT(login) DO UPDATE SET account_id=rt_login_aliases.account_id
    WHERE rt_login_aliases.account_id=EXCLUDED.account_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Login belongs to another account' USING ERRCODE='23505'; END IF;
  RETURN NEW;
END $$;
-- Deferred foreign key permits registration's account+login insertion together.
ALTER TABLE rt_login_aliases DROP CONSTRAINT rt_login_aliases_account_id_fkey;
ALTER TABLE rt_login_aliases ADD FOREIGN KEY(account_id) REFERENCES rt_accounts(id) DEFERRABLE INITIALLY DEFERRED;
CREATE TRIGGER rt_account_login BEFORE INSERT OR UPDATE OF login ON rt_accounts FOR EACH ROW EXECUTE FUNCTION rt_account_login_identity();
CREATE FUNCTION rt_account_access_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role OR NEW.active IS DISTINCT FROM OLD.active OR NEW.password_hash IS DISTINCT FROM OLD.password_hash THEN
    NEW.access_revision := greatest(OLD.access_revision+1,NEW.access_revision);
  ELSIF NEW.access_revision<OLD.access_revision THEN RAISE EXCEPTION 'Access revision cannot go backwards'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER rt_account_access BEFORE UPDATE ON rt_accounts FOR EACH ROW EXECUTE FUNCTION rt_account_access_change();
CREATE TABLE rt_demo_provisioning(key text PRIMARY KEY,mapping jsonb NOT NULL,completed_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE rt_public_enquiry_requests(id uuid PRIMARY KEY,account_id uuid REFERENCES rt_accounts(id),fingerprint text NOT NULL,reference text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp());
-- Actual authenticated authority, independent of a domain execution capability.
-- Old events stay NULL; never infer their historical role from today's directory.
ALTER TABLE rt_audit ADD COLUMN actor_role text;
ALTER TABLE rt_audit ADD COLUMN actor_name text;
CREATE FUNCTION rt_audit_actor_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT role,name INTO NEW.actor_role,NEW.actor_name FROM rt_accounts WHERE id=NEW.actor_id;
  RETURN NEW;
END $$;
CREATE TRIGGER rt_audit_authority BEFORE INSERT ON rt_audit FOR EACH ROW EXECUTE FUNCTION rt_audit_actor_evidence();
