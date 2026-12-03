-- Additive extension. Stable venture keys refer to the existing mapped catalogue.
ALTER TABLE rt_accounts DROP CONSTRAINT rt_accounts_role_check;
ALTER TABLE rt_accounts ADD CONSTRAINT rt_accounts_role_check CHECK (role IN ('admin','sales','customer','marketing'));
CREATE TABLE rt_gallery_ventures (
  venture_id text PRIMARY KEY CHECK (venture_id IN ('grove','meadows')),
  revision integer NOT NULL DEFAULT 1
);
CREATE TABLE rt_gallery_assignments (
  account_id uuid REFERENCES rt_accounts(id), venture_id text REFERENCES rt_gallery_ventures(venture_id),
  PRIMARY KEY(account_id,venture_id)
);
CREATE TABLE rt_gallery_media (
  id uuid PRIMARY KEY, venture_id text NOT NULL REFERENCES rt_gallery_ventures(venture_id),
  original bytea NOT NULL, display bytea NOT NULL, thumbnail bytea NOT NULL,
  filename text NOT NULL, mime text NOT NULL, size integer NOT NULL, width integer NOT NULL, height integer NOT NULL,
  checksum text NOT NULL, title text NOT NULL, caption text NOT NULL, alt text NOT NULL, category text NOT NULL,
  position integer NOT NULL, state text NOT NULL CHECK(state IN ('draft','published','archived')),
  cover boolean NOT NULL DEFAULT false, hero boolean NOT NULL DEFAULT false,
  uploader uuid NOT NULL REFERENCES rt_accounts(id), revision integer NOT NULL DEFAULT 1,
  seed_key text UNIQUE, provenance text NOT NULL DEFAULT 'employee_upload',
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  published_at timestamptz, captured_at date,
  CHECK (state='published' OR (NOT cover AND NOT hero))
);
CREATE UNIQUE INDEX rt_gallery_one_cover ON rt_gallery_media(venture_id) WHERE cover;
CREATE UNIQUE INDEX rt_gallery_one_hero ON rt_gallery_media(venture_id) WHERE hero;
CREATE INDEX rt_gallery_public ON rt_gallery_media(venture_id,state,position);
CREATE TABLE rt_demo_journey (
  id integer PRIMARY KEY CHECK(id=1), state jsonb NOT NULL, revision integer NOT NULL DEFAULT 1
);
