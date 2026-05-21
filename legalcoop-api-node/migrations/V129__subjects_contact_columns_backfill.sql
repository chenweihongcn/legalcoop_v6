ALTER TABLE IF EXISTS tenant_app.subjects
  ADD COLUMN IF NOT EXISTS phone VARCHAR(64),
  ADD COLUMN IF NOT EXISTS address VARCHAR(512),
  ADD COLUMN IF NOT EXISTS email VARCHAR(128);

CREATE INDEX IF NOT EXISTS idx_subjects_phone
  ON tenant_app.subjects(phone);

CREATE INDEX IF NOT EXISTS idx_subjects_email
  ON tenant_app.subjects(email);