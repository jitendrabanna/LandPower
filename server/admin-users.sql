-- 05B: additive access editing, without modifying existing credentials or business data.
ALTER TABLE rt_accounts ADD COLUMN record_revision integer NOT NULL DEFAULT 1 CHECK(record_revision>0);
ALTER TABLE rt_accounts ADD COLUMN permission_overrides jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(permission_overrides)='object');
ALTER TABLE rt_accounts ADD COLUMN last_sign_in_at timestamptz;
ALTER TABLE rt_audit ADD COLUMN changes jsonb;
ALTER TABLE rt_login_aliases ADD COLUMN enabled boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION rt_account_login_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.login := lower(btrim(NEW.login));
  INSERT INTO rt_login_aliases(login,account_id,enabled) VALUES(NEW.login,NEW.id,true)
    ON CONFLICT(login) DO UPDATE SET enabled=true WHERE rt_login_aliases.account_id=EXCLUDED.account_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Login belongs to another account' USING ERRCODE='23505'; END IF;
  IF TG_OP='UPDATE' AND NEW.login IS DISTINCT FROM OLD.login THEN
    UPDATE rt_login_aliases SET enabled=false WHERE login=OLD.login AND account_id=NEW.id;
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION rt_account_access_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role OR NEW.active IS DISTINCT FROM OLD.active OR NEW.password_hash IS DISTINCT FROM OLD.password_hash
     OR NEW.permission_overrides IS DISTINCT FROM OLD.permission_overrides OR NEW.login IS DISTINCT FROM OLD.login THEN
    NEW.access_revision := greatest(OLD.access_revision+1,NEW.access_revision);
  ELSIF NEW.access_revision<OLD.access_revision THEN RAISE EXCEPTION 'Access revision cannot go backwards'; END IF;
  IF NEW.role IS DISTINCT FROM OLD.role OR NEW.active IS DISTINCT FROM OLD.active OR NEW.name IS DISTINCT FROM OLD.name
     OR NEW.login IS DISTINCT FROM OLD.login OR NEW.permission_overrides IS DISTINCT FROM OLD.permission_overrides THEN
    NEW.record_revision := OLD.record_revision+1;
  END IF;
  RETURN NEW;
END $$;
