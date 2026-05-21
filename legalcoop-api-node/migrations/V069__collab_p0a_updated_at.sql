-- P0-A: Add updated_at column to case_collaborations for edit tracking
ALTER TABLE tenant_app.case_collaborations
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Backfill existing rows: set updated_at = created_at
UPDATE tenant_app.case_collaborations SET updated_at = created_at WHERE updated_at IS NULL;
