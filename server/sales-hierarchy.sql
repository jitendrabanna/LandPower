-- One account per employee in this database. No backfill or implied seniority.
ALTER TABLE rt_accounts
  ADD COLUMN sales_level text,
  ADD COLUMN sales_lead_id uuid REFERENCES rt_accounts(id),
  ADD CONSTRAINT rt_sales_reporting_shape CHECK (
    CASE WHEN sales_level IS NULL THEN sales_lead_id IS NULL
         WHEN role <> 'sales' THEN false
         WHEN sales_level = 'L1' THEN sales_lead_id IS NULL
         WHEN sales_level = 'L2' THEN sales_lead_id IS NOT NULL AND sales_lead_id <> id
         ELSE false END
  );
CREATE INDEX rt_sales_reports_by_lead ON rt_accounts(sales_lead_id) WHERE sales_lead_id IS NOT NULL;

-- Run after rt_account_access. A hierarchy-only edit conflicts with a stale staff
-- form but does not invalidate sign-in. Revocation may leave reports to remap.
CREATE FUNCTION rt_sales_reporting_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.sales_level, NEW.sales_lead_id) IS NOT DISTINCT FROM (OLD.sales_level, OLD.sales_lead_id)
      THEN RETURN NEW;
    END IF;
    NEW.record_revision := OLD.record_revision + 1;
    IF NEW.role = 'sales' AND NEW.sales_level IS DISTINCT FROM 'L1'
       AND EXISTS (SELECT FROM rt_accounts WHERE sales_lead_id = NEW.id)
      THEN RAISE EXCEPTION 'Transfer the reporting team first' USING ERRCODE='23514';
    END IF;
  END IF;
  IF NEW.sales_lead_id IS NOT NULL THEN
    PERFORM 1 FROM rt_accounts WHERE id = NEW.sales_lead_id AND sales_level = 'L1'
      AND role = 'sales' AND active FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'An active L1 is required' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER rt_sales_reporting BEFORE INSERT OR UPDATE OF sales_level,sales_lead_id ON rt_accounts
  FOR EACH ROW EXECUTE FUNCTION rt_sales_reporting_change();
