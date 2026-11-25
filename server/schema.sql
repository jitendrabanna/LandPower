CREATE TABLE IF NOT EXISTS rt_customers (
  id uuid PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, mobile text NOT NULL,
  aadhaar_cipher text NOT NULL, aadhaar_lookup text NOT NULL UNIQUE, aadhaar_last4 char(4) NOT NULL,
  pan_cipher text, pan_last4 char(4), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((pan_cipher IS NULL) = (pan_last4 IS NULL))
);
CREATE TABLE IF NOT EXISTS rt_accounts (
  id uuid PRIMARY KEY, login text NOT NULL UNIQUE, password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','sales','customer')), name text NOT NULL,
  customer_id uuid UNIQUE REFERENCES rt_customers(id), active boolean NOT NULL DEFAULT true,
  access_revision integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((role = 'customer') = (customer_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS rt_sessions (
  token_hash text PRIMARY KEY, account_id uuid NOT NULL REFERENCES rt_accounts(id),
  access_revision integer NOT NULL, csrf text NOT NULL,
  expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS rt_projects (
  id uuid PRIMARY KEY, name text NOT NULL, location text NOT NULL, description text NOT NULL,
  revision integer NOT NULL DEFAULT 1, created_by uuid NOT NULL REFERENCES rt_accounts(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS rt_plots (
  id uuid PRIMARY KEY, project_id uuid NOT NULL REFERENCES rt_projects(id), number text NOT NULL,
  area text NOT NULL, price_paise bigint NOT NULL CHECK (price_paise > 0 AND price_paise <= 9007199254740991),
  status text NOT NULL DEFAULT 'Available' CHECK (status IN ('Available','Held','Restricted','Reserved')),
  revision integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(project_id,number)
);
CREATE TABLE IF NOT EXISTS rt_reservations (
  id uuid PRIMARY KEY, reference text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES rt_customers(id), plot_id uuid NOT NULL UNIQUE REFERENCES rt_plots(id),
  project_id uuid NOT NULL REFERENCES rt_projects(id), created_by uuid NOT NULL REFERENCES rt_accounts(id),
  customer_name text NOT NULL, project_name text NOT NULL, plot_number text NOT NULL,
  price_paise bigint NOT NULL CHECK (price_paise > 0),
  status text NOT NULL DEFAULT 'Awaiting payment verification' CHECK (status = 'Awaiting payment verification'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS rt_operations (
  id uuid PRIMARY KEY, actor_id uuid NOT NULL REFERENCES rt_accounts(id), action text NOT NULL,
  fingerprint text NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS rt_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid REFERENCES rt_accounts(id),
  action text NOT NULL, target_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS rt_login_limits (
  key text PRIMARY KEY, attempts integer NOT NULL, window_start timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS rt_invitations (
  token_hash text PRIMARY KEY, customer_id uuid NOT NULL UNIQUE REFERENCES rt_customers(id),
  token_cipher text NOT NULL, expires_at timestamptz NOT NULL, created_by uuid NOT NULL REFERENCES rt_accounts(id)
);
CREATE INDEX IF NOT EXISTS rt_reservations_customer ON rt_reservations(customer_id);
CREATE INDEX IF NOT EXISTS rt_plots_project ON rt_plots(project_id);
CREATE INDEX IF NOT EXISTS rt_sessions_account ON rt_sessions(account_id);
