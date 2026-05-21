-- V063: Add source_asset_id, source_type, linked_statement_entry_id to case_fund_transactions
-- Supports Phase 3 (asset→fund linkage) and Phase 4 (statement reference)

DO $$ BEGIN
  IF to_regclass('tenant_app.case_fund_transactions') IS NOT NULL THEN
    -- source_asset_id: links to asset that created this transaction
    EXECUTE 'ALTER TABLE tenant_app.case_fund_transactions ADD COLUMN IF NOT EXISTS source_asset_id VARCHAR(64)';
    -- source_type: e.g. ASSET_DISPOSAL, MANUAL
    EXECUTE 'ALTER TABLE tenant_app.case_fund_transactions ADD COLUMN IF NOT EXISTS source_type VARCHAR(32)';
    -- linked_statement_entry_id: optional reference to a bank statement entry
    EXECUTE 'ALTER TABLE tenant_app.case_fund_transactions ADD COLUMN IF NOT EXISTS linked_statement_entry_id VARCHAR(64)';
  END IF;
END $$;
