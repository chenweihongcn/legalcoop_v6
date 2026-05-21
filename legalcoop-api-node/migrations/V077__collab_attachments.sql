-- V077: Add attachment_ids JSONB to case_collaborations for direct file uploads
ALTER TABLE tenant_app.case_collaborations
  ADD COLUMN IF NOT EXISTS attachment_ids JSONB DEFAULT '[]'::jsonb;

COMMENT ON COLUMN tenant_app.case_collaborations.attachment_ids
  IS 'Array of FILE-xxx IDs from tenant_app.files (type=ATTACHMENT) directly uploaded to this collaboration record';
