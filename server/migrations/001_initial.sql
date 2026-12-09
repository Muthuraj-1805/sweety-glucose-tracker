CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL,
  email varchar(254) NOT NULL UNIQUE,
  password_hash text NOT NULL,
  report_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  value numeric(6,2) NOT NULL CHECK (value >= 20 AND value <= 600),
  measured_at timestamptz NOT NULL,
  context varchar(30) NOT NULL CHECK (context IN ('fasting', 'before_meal', 'after_meal', 'bedtime', 'other')),
  notes varchar(500) NOT NULL DEFAULT '',
  demo_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX readings_user_time ON readings(user_id, measured_at DESC);
