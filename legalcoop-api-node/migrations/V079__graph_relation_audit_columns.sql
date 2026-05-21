-- V079: Add audit/edit tracking columns to subject_relations for graph P0 upgrade
-- Supports: relation editing, batch verify, change auditing

DO $$ BEGIN
  -- updated_at: track last modification time
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='subject_relations' AND column_name='updated_at')
  THEN
    ALTER TABLE tenant_app.subject_relations ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW();
  END IF;

  -- updated_by: who last modified
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='subject_relations' AND column_name='updated_by')
  THEN
    ALTER TABLE tenant_app.subject_relations ADD COLUMN updated_by TEXT;
  END IF;

  -- verified_by: who verified the relation
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='subject_relations' AND column_name='verified_by')
  THEN
    ALTER TABLE tenant_app.subject_relations ADD COLUMN verified_by TEXT;
  END IF;

  -- verified_at: when verified
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='subject_relations' AND column_name='verified_at')
  THEN
    ALTER TABLE tenant_app.subject_relations ADD COLUMN verified_at TIMESTAMPTZ;
  END IF;

  -- notes: free-text notes / verification remarks
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='subject_relations' AND column_name='notes')
  THEN
    ALTER TABLE tenant_app.subject_relations ADD COLUMN notes TEXT;
  END IF;
END $$;
