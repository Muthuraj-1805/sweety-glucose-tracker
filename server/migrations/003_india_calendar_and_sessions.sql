-- Preserve all existing date-only readings; change only the definition of today.
CREATE OR REPLACE FUNCTION reject_future_reading() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.reading_date > (now() AT TIME ZONE 'Asia/Kolkata')::date THEN
    RAISE EXCEPTION 'Date cannot be in the future.' USING ERRCODE='23514', CONSTRAINT='reading_not_future';
  END IF;
  RETURN NEW;
END;
$$;
ALTER TABLE users ADD COLUMN session_version integer NOT NULL DEFAULT 0 CHECK (session_version >= 0);
