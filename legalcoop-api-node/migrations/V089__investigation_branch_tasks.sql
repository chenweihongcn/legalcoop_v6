-- ============================================================
-- V089 · Investigation Branch Tasks (§10.2.3)
-- Extends case_tasks to support investigation branch tasks:
--   - investigation_branch_id links task to a clue/branch
--   - deliverables JSONB stores evidence files + result notes
-- ============================================================

-- ═══ 1. Add investigation_branch_id to case_tasks ═══
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'case_tasks'
      AND column_name = 'investigation_branch_id'
  ) THEN
    ALTER TABLE tenant_app.case_tasks
      ADD COLUMN investigation_branch_id VARCHAR(40);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_case_tasks_inv_branch
  ON tenant_app.case_tasks(investigation_branch_id)
  WHERE investigation_branch_id IS NOT NULL;

-- ═══ 2. Add deliverables JSONB for evidence/result attachments ═══
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'case_tasks'
      AND column_name = 'deliverables'
  ) THEN
    ALTER TABLE tenant_app.case_tasks
      ADD COLUMN deliverables JSONB DEFAULT '[]'::jsonb;
  END IF;
END $$;

-- deliverables schema:
-- [
--   { "type": "EVIDENCE", "evidenceId": "...", "fileName": "...", "uploadedAt": "..." },
--   { "type": "RESULT_NOTE", "content": "...", "createdAt": "..." }
-- ]
