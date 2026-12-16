-- Keep v24's original submission (including its operation ID) as revision one.
-- Only the workflow pointer and current status on that row can be updated.
ALTER TABLE rt_inventory_changes
  ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  ADD COLUMN baseline jsonb CHECK (jsonb_typeof(baseline)='object'),
  DROP CONSTRAINT IF EXISTS rt_inventory_changes_check,
  DROP CONSTRAINT IF EXISTS rt_inventory_changes_status_check;
ALTER TABLE rt_inventory_changes ADD CONSTRAINT rt_inventory_workflow_status CHECK (
 (action='publish' AND status='Published' AND revision=1) OR
 (action='submit' AND status IN ('Pending Admin Approval','Needs fresh review',
   'Returned for Correction','Approved','Rejected','Superseded'))
);

-- v24 allowed another proposal after a direct edit. Retain any earlier
-- displaced submissions as read-only history without inventing a decision.
WITH ranked AS (
 SELECT id,row_number() OVER (PARTITION BY venture_id,plot_id
  ORDER BY (status='Pending Admin Approval') DESC,created_at DESC,id DESC) AS position
 FROM rt_inventory_changes WHERE action='submit'
)
UPDATE rt_inventory_changes c SET status='Superseded'
FROM ranked r WHERE c.id=r.id AND r.position>1;
DROP INDEX rt_inventory_pending_plot;
CREATE UNIQUE INDEX rt_inventory_open_plot ON rt_inventory_changes(venture_id,plot_id)
 WHERE status IN ('Pending Admin Approval','Needs fresh review','Returned for Correction');

CREATE TABLE rt_inventory_actions (
 id uuid PRIMARY KEY,
 reference text NOT NULL REFERENCES rt_inventory_changes(reference),
 revision integer NOT NULL CHECK (revision>0),
 action text NOT NULL CHECK (action IN ('resubmit','approve','return','reject')),
 actor_id uuid NOT NULL REFERENCES rt_accounts(id),
 actor_name text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 original_version text NOT NULL,
 original_revision integer NOT NULL CHECK (original_revision>=0),
 baseline jsonb NOT NULL CHECK (jsonb_typeof(baseline)='object'),
 changes jsonb NOT NULL CHECK (jsonb_typeof(changes)='array' AND jsonb_array_length(changes)>0),
 remarks text NOT NULL CHECK (length(remarks)<=1000),
 CHECK (action NOT IN ('return','reject') OR length(trim(remarks))>=5),
 CHECK (action<>'resubmit' OR revision>1)
);
CREATE UNIQUE INDEX rt_inventory_one_decision ON rt_inventory_actions(reference,revision)
 WHERE action<>'resubmit';
CREATE UNIQUE INDEX rt_inventory_one_resubmission ON rt_inventory_actions(reference,revision)
 WHERE action='resubmit';
REVOKE ALL ON rt_inventory_actions FROM PUBLIC;
