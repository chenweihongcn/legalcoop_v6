-- V084: Add source_mode column to case_claim_items for engine/manual toggle
ALTER TABLE tenant_app.case_claim_items
  ADD COLUMN IF NOT EXISTS source_mode VARCHAR(10) NOT NULL DEFAULT 'MANUAL';

COMMENT ON COLUMN tenant_app.case_claim_items.source_mode IS 'MANUAL=手动输入金额, ENGINE=引擎自动计算';
