-- V071: Add cross-module link JSONB arrays to case_collaborations
-- Allows a collaboration record to reference multiple documents, funds, and evidences

ALTER TABLE tenant_app.case_collaborations
  ADD COLUMN IF NOT EXISTS related_document_ids JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS related_fund_ids     JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS related_evidence_ids JSONB DEFAULT '[]'::jsonb;

COMMENT ON COLUMN tenant_app.case_collaborations.related_document_ids IS 'Array of document IDs linked to this collaboration';
COMMENT ON COLUMN tenant_app.case_collaborations.related_fund_ids     IS 'Array of fund transaction IDs linked to this collaboration';
COMMENT ON COLUMN tenant_app.case_collaborations.related_evidence_ids IS 'Array of evidence IDs linked to this collaboration';
