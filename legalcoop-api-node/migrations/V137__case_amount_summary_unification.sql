ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS calculation_base_date DATE,
  ADD COLUMN IF NOT EXISTS delay_interest_amount NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS other_fee_amount NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS execution_total_amount NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS amount_source_type VARCHAR(64),
  ADD COLUMN IF NOT EXISTS amount_source_note TEXT,
  ADD COLUMN IF NOT EXISTS amount_summary_json JSONB DEFAULT '{}'::jsonb;

COMMENT ON COLUMN tenant_app.cases.calculation_base_date IS '统一金额摘要计算基准日，作为执行总金额及各金额分项的统一口径日期锚点';
COMMENT ON COLUMN tenant_app.cases.delay_interest_amount IS '统一金额摘要：迟延履行利息合计（含迟延履行期间一般债务利息与加倍部分债务利息）';
COMMENT ON COLUMN tenant_app.cases.other_fee_amount IS '统一金额摘要：其他费用合计（实现债权费用、诉讼/保全/公告等程序费用、执行处置费用及其他款项）';
COMMENT ON COLUMN tenant_app.cases.execution_total_amount IS '统一金额摘要：执行总金额，按本金+利息+违约金+迟延履行利息+其他费用统一汇总';
COMMENT ON COLUMN tenant_app.cases.amount_source_type IS '统一金额摘要来源：CASE_CREATE / CASE_UPDATE / CLAIM_ITEMS / INTEREST_CALC_RUN / DELAY_CALC_RUN 等';
COMMENT ON COLUMN tenant_app.cases.amount_source_note IS '统一金额摘要来源说明或人工修正备注';
COMMENT ON COLUMN tenant_app.cases.amount_summary_json IS '统一金额摘要快照 JSON，保留细分口径、来源说明、计算基准日与引擎 run 引用';

UPDATE tenant_app.cases
   SET amount_summary_json = '{}'::jsonb
 WHERE amount_summary_json IS NULL;

UPDATE tenant_app.cases
   SET calculation_base_date = COALESCE(
     NULLIF(amount_summary_json ->> 'calculationBaseDate', '')::date,
     NULLIF((amount_summary_json -> 'snapshot') ->> 'calculationBaseDate', '')::date,
     NULLIF((stage_data::jsonb -> 'amountLedger') ->> 'calculationBaseDate', '')::date,
     NULLIF(stage_data::jsonb ->> 'calculationBaseDate', '')::date
   )
 WHERE calculation_base_date IS NULL;

UPDATE tenant_app.cases
   SET execution_total_amount = COALESCE(principal_amount, 0)
                              + COALESCE(interest_amount, 0)
                              + COALESCE(penalty_amount, 0)
 WHERE execution_total_amount IS NULL
   AND (
     principal_amount IS NOT NULL
     OR interest_amount IS NOT NULL
     OR penalty_amount IS NOT NULL
   );