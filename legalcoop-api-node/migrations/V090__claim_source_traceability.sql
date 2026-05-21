-- V090: §10.3.1 来源追溯 — case_claim_items 增加结构化来源引用字段
-- 已有列 title_source_type / title_source_no (V019)，本次补充 source_reference JSONB 存结构化追溯

DO $$ BEGIN
  ALTER TABLE tenant_app.case_claim_items
    ADD COLUMN IF NOT EXISTS source_reference JSONB DEFAULT '{}';
  COMMENT ON COLUMN tenant_app.case_claim_items.source_reference IS
    '来源追溯: {sourceType: CONTRACT_CLAUSE|JUDGMENT|ARBITRATION|NOTARIZATION|SYSTEM_RULE|MANUAL_ADJUSTMENT, docNo: string, clause: string, note: string}';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
