CREATE TABLE doctor_patients (
  doctor_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (doctor_id, patient_id),
  CHECK (doctor_id <> patient_id)
);
CREATE FUNCTION validate_doctor_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id=NEW.doctor_id AND role='doctor')
     OR NOT EXISTS (SELECT 1 FROM users WHERE id=NEW.patient_id AND role='patient') THEN
    RAISE EXCEPTION 'Assignment requires a doctor and a patient' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER doctor_assignment_guard BEFORE INSERT OR UPDATE ON doctor_patients FOR EACH ROW EXECUTE FUNCTION validate_doctor_assignment();
