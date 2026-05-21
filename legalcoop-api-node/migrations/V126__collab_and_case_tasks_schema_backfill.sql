-- V126: Backfill collaboration/task schema columns required by current runtime APIs
-- Scope:
--   1) tenant_app.case_collaborations: add updated_at + cross-module link columns
--   2) tenant_app.case_tasks: add modern task lifecycle/review/source columns

BEGIN;

ALTER TABLE tenant_app.case_collaborations
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS judge_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS court_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS related_document_ids JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS related_fund_ids JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS related_evidence_ids JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS client_visible BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS client_summary TEXT,
  ADD COLUMN IF NOT EXISTS attachment_ids JSONB DEFAULT '[]'::jsonb;

UPDATE tenant_app.case_collaborations
SET updated_at = COALESCE(updated_at, created_at, NOW())
WHERE updated_at IS NULL;

ALTER TABLE tenant_app.case_tasks
  ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS source VARCHAR(64),
  ADD COLUMN IF NOT EXISTS playbook_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS needs_review BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reviewer_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS reviewer_name VARCHAR(128),
  ADD COLUMN IF NOT EXISTS review_note TEXT,
  ADD COLUMN IF NOT EXISTS result_summary TEXT,
  ADD COLUMN IF NOT EXISTS created_by_name VARCHAR(128),
  ADD COLUMN IF NOT EXISTS stage_code VARCHAR(64),
  ADD COLUMN IF NOT EXISTS investigation_branch_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS deliverables JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS proceeding_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS node_instance_id VARCHAR(64);

UPDATE tenant_app.case_tasks
SET due_date = COALESCE(due_date, due_at::date)
WHERE due_date IS NULL
  AND due_at IS NOT NULL;

UPDATE tenant_app.case_tasks
SET needs_review = FALSE
WHERE needs_review IS NULL;

COMMIT;
