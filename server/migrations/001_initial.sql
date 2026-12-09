CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL,
  email varchar(254) NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role varchar(10) NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'doctor')),
  report_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reading_date date NOT NULL,
  slot varchar(20) NOT NULL CHECK (slot IN ('morning', 'after_breakfast', 'after_lunch', 'after_dinner')),
  value integer NOT NULL CHECK (value BETWEEN 40 AND 600),
  notes varchar(500) NOT NULL DEFAULT '',
  demo_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT one_reading_per_slot UNIQUE (user_id, reading_date, slot)
);
CREATE INDEX readings_user_date ON readings(user_id, reading_date DESC);
-- Four permitted slots plus uniqueness impose an absolute four-per-day limit, even under concurrency.
CREATE FUNCTION reject_future_reading() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.reading_date > (now() AT TIME ZONE 'UTC')::date THEN
    RAISE EXCEPTION 'Date cannot be in the future.' USING ERRCODE='23514', CONSTRAINT='reading_not_future';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER reading_date_guard BEFORE INSERT OR UPDATE ON readings FOR EACH ROW EXECUTE FUNCTION reject_future_reading();
