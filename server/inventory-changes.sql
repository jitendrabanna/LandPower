-- Separate from booking approvals. The event is also the private activity record.
CREATE SEQUENCE rt_inventory_reference;
CREATE TABLE rt_inventory_changes (
  id uuid PRIMARY KEY,
  reference text NOT NULL UNIQUE CHECK (reference ~ '^INV-[0-9]{4,}$'),
  venture_id text NOT NULL,
  plot_id text NOT NULL,
  original_revision integer NOT NULL CHECK (original_revision >= 0),
  original_version text NOT NULL,
  changes jsonb NOT NULL CHECK (jsonb_typeof(changes)='array' AND jsonb_array_length(changes)>0),
  remarks text NOT NULL CHECK (length(remarks)<=1000),
  actor_id uuid NOT NULL REFERENCES rt_accounts(id),
  actor_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  action text NOT NULL CHECK (action IN ('submit','publish')),
  status text NOT NULL CHECK (
    (action='submit' AND status IN ('Pending Admin Approval','Needs fresh review')) OR
    (action='publish' AND status='Published')
  )
);
CREATE UNIQUE INDEX rt_inventory_pending_plot ON rt_inventory_changes(venture_id,plot_id)
  WHERE status='Pending Admin Approval';
CREATE INDEX rt_inventory_plot_history ON rt_inventory_changes(venture_id,plot_id,created_at DESC);
REVOKE ALL ON rt_inventory_changes FROM PUBLIC;
REVOKE ALL ON SEQUENCE rt_inventory_reference FROM PUBLIC;
