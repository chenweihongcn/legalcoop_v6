-- V097: Add legal_basis and document_ref to subject_relations for graph genesis map
-- These columns store the legal document reference and basis for each relationship edge

ALTER TABLE tenant_app.subject_relations
  ADD COLUMN IF NOT EXISTS legal_basis TEXT,
  ADD COLUMN IF NOT EXISTS document_ref VARCHAR(256);

COMMENT ON COLUMN tenant_app.subject_relations.legal_basis IS '法律依据（判决书/裁定书/合同条款等）';
COMMENT ON COLUMN tenant_app.subject_relations.document_ref IS '对应法律文书编号（如案号、合同编号）';
