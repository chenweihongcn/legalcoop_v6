-- V083: 执行案件专属字段
-- creditor_doc_type: 债权凭证类型
-- case_source_status: 委托时案件状态
-- applicant_same_as_client: 申请执行人是否即委托人

ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS creditor_doc_type VARCHAR(64),
  ADD COLUMN IF NOT EXISTS case_source_status VARCHAR(32),
  ADD COLUMN IF NOT EXISTS applicant_same_as_client BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN tenant_app.cases.creditor_doc_type IS
  'JUDGMENT=判决书/裁定书, ARBITRAL_AWARD=仲裁裁决, NOTARIAL_DEBT=公证债权文书, MEDIATION=调解书, PAYMENT_ORDER=支付令, OTHER';
COMMENT ON COLUMN tenant_app.cases.case_source_status IS
  'PRE_FILING=委托立案中, FILED=已立案, EXECUTING=执行中';
COMMENT ON COLUMN tenant_app.cases.applicant_same_as_client IS
  '申请执行人/原告是否等于委托人，true时系统自动复制委托人主体数据';
