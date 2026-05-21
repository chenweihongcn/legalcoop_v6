-- V030: 利率引擎增强 — LPR浮动分段计息 + 利率上限校验
BEGIN;

-- 1. case_delay_interest_rules 新增列
ALTER TABLE tenant_app.case_delay_interest_rules
  ADD COLUMN IF NOT EXISTS legal_relation_type VARCHAR(32) NOT NULL DEFAULT 'OTHER',
  ADD COLUMN IF NOT EXISTS rate_cap_mode       VARCHAR(32) NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS rate_cap_value      NUMERIC(10,6);

COMMENT ON COLUMN tenant_app.case_delay_interest_rules.legal_relation_type IS '法律关系类型: PRIVATE_LENDING | FINANCIAL | OTHER';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_cap_mode       IS '利率上限模式: NONE | LPR_4X | FIXED_24PCT | CUSTOM';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_cap_value      IS '自定义上限值（年利率小数，仅 CUSTOM 模式使用）';

COMMIT;
