-- Hotfix: ensure tenant_app.cases has columns used by node middleware
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS process_stage VARCHAR(64) DEFAULT 'PRE_LIT_PREP';
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS close_type VARCHAR(64);
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS lifecycle_status VARCHAR(64) DEFAULT 'IN_PROGRESS';
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS trigger_doc_type VARCHAR(64);
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS trigger_doc_no VARCHAR(128);
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS trigger_doc_date DATE;

UPDATE tenant_app.cases
SET process_stage = COALESCE(process_stage, 'PRE_LIT_PREP'),
    lifecycle_status = COALESCE(lifecycle_status, 'IN_PROGRESS')
WHERE process_stage IS NULL OR lifecycle_status IS NULL;
