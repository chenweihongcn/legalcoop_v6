-- V128: Backfill tenant_app.subjects.id_number for drifted environments
-- Some deployed databases still miss this legacy compatibility column, while
-- detail routes and subject maintenance flows may reference it directly.

ALTER TABLE tenant_app.subjects
  ADD COLUMN IF NOT EXISTS id_number VARCHAR(128);

CREATE INDEX IF NOT EXISTS idx_subjects_id_number
  ON tenant_app.subjects (tenant_id, id_number)
  WHERE id_number IS NOT NULL;
