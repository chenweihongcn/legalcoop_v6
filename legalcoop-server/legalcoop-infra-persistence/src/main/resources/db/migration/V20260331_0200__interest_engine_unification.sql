-- V20260331_0200: 执行利息引擎统一 — 增量列扩展
-- 统一 case_delay_* 与 case_interest_* 两套表体系
-- 所有 ALTER 均 ADD COLUMN IF NOT EXISTS + DEFAULT，不影响存量数据
-- RLS policy 不受列扩展影响，无需新建 policy

-- ─── 1a: case_delay_debts 补列 — 关联 claim_item + 浮动利率参数 ───
ALTER TABLE tenant_app.case_delay_debts
  ADD COLUMN IF NOT EXISTS claim_item_id      VARCHAR(64),
  ADD COLUMN IF NOT EXISTS rate_ref_type       VARCHAR(32),
  ADD COLUMN IF NOT EXISTS rate_expression     VARCHAR(256),
  ADD COLUMN IF NOT EXISTS term_bucket         VARCHAR(32),
  ADD COLUMN IF NOT EXISTS reset_mode          VARCHAR(32) DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS transition_policy   VARCHAR(64),
  ADD COLUMN IF NOT EXISTS currency            VARCHAR(8) DEFAULT 'CNY';

COMMENT ON COLUMN tenant_app.case_delay_debts.claim_item_id IS '关联到 case_claim_items.id（债权项登记层）';
COMMENT ON COLUMN tenant_app.case_delay_debts.rate_ref_type IS 'LPR_1Y | LPR_5Y | PBOC_BENCHMARK | FIXED | CUSTOM';
COMMENT ON COLUMN tenant_app.case_delay_debts.rate_expression IS '表达式, 如 "LPR_1Y+150BP"';
COMMENT ON COLUMN tenant_app.case_delay_debts.term_bucket IS '期限档位: 1Y | 5Y | CUSTOM';
COMMENT ON COLUMN tenant_app.case_delay_debts.reset_mode IS 'NONE(按起算日锁定) | FOLLOW_INDEX(跟随指数)';
COMMENT ON COLUMN tenant_app.case_delay_debts.transition_policy IS 'STRICT_BENCHMARK | LPR_AFTER_20190820 | MANUAL_OVERRIDE';
COMMENT ON COLUMN tenant_app.case_delay_debts.currency IS '币种, 默认 CNY';

CREATE INDEX IF NOT EXISTS idx_delay_debts_claim_item ON tenant_app.case_delay_debts(claim_item_id) WHERE claim_item_id IS NOT NULL;

-- ─── 1b: case_delay_payment_events 补列 — 关联到账 ───
ALTER TABLE tenant_app.case_delay_payment_events
  ADD COLUMN IF NOT EXISTS source_txn_id            VARCHAR(64),
  ADD COLUMN IF NOT EXISTS allocate_mode             VARCHAR(32) DEFAULT 'AUTO',
  ADD COLUMN IF NOT EXISTS allocate_order_snapshot    JSONB;

COMMENT ON COLUMN tenant_app.case_delay_payment_events.source_txn_id IS 'FK → case_fund_transactions.id';
COMMENT ON COLUMN tenant_app.case_delay_payment_events.allocate_mode IS 'AUTO(法定顺序) | MANUAL(手工)';
COMMENT ON COLUMN tenant_app.case_delay_payment_events.allocate_order_snapshot IS '冲抵时的清偿顺序快照 JSONB';

-- ─── 1c: case_interest_events 补列 — 不计入期间双维度 ───
ALTER TABLE tenant_app.case_interest_events
  ADD COLUMN IF NOT EXISTS affects_general_interest     BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS affects_overdue_interest      BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS end_date                      DATE,
  ADD COLUMN IF NOT EXISTS linked_recovery_event_id      VARCHAR(64);

COMMENT ON COLUMN tenant_app.case_interest_events.affects_general_interest IS '该事件是否影响一般利息计算（false=暂停一般利息）';
COMMENT ON COLUMN tenant_app.case_interest_events.affects_overdue_interest IS '该事件是否影响加倍利息计算（false=暂停加倍利息）';
COMMENT ON COLUMN tenant_app.case_interest_events.end_date IS '暂停事件结束日期（与 event_date 构成区间）';
COMMENT ON COLUMN tenant_app.case_interest_events.linked_recovery_event_id IS '关联的回款事件 ID';

-- ─── 1d: case_delay_interest_rules 补列 — 规则版本化 ───
ALTER TABLE tenant_app.case_delay_interest_rules
  ADD COLUMN IF NOT EXISTS rule_version_mode           VARCHAR(32) DEFAULT 'CURRENT_SIMULATION',
  ADD COLUMN IF NOT EXISTS settlement_override_json     JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS fx_conversion_policy         VARCHAR(32) DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS fx_rate_snapshot              JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS general_interest_stop_policy  VARCHAR(32) DEFAULT 'CONTINUE',
  ADD COLUMN IF NOT EXISTS custom_payment_order_json     JSONB;

COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rule_version_mode IS 'STRICT_HISTORICAL | CURRENT_SIMULATION | SETTLEMENT_OVERRIDE';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.settlement_override_json IS '执行和解时自定义的清偿顺序和利率覆盖';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.fx_conversion_policy IS 'NONE | CONVERT_THEN_CALC | CALC_IN_FOREIGN';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.fx_rate_snapshot IS '外币折算汇率快照 JSONB';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.general_interest_stop_policy IS 'CONTINUE(继续计息) | STOP_AT_DUE(到期停止) | STOP_AT_EXEC(强执停止)';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.custom_payment_order_json IS '自定义清偿顺序 JSONB（覆盖法定顺序时使用）';

-- ─── 1e: case_delay_calc_runs 补列 — 快照增强 ───
ALTER TABLE tenant_app.case_delay_calc_runs
  ADD COLUMN IF NOT EXISTS input_snapshot_json   JSONB,
  ADD COLUMN IF NOT EXISTS input_snapshot_hash   VARCHAR(64),
  ADD COLUMN IF NOT EXISTS rule_snapshot_json     JSONB,
  ADD COLUMN IF NOT EXISTS confirmed_by           VARCHAR(64),
  ADD COLUMN IF NOT EXISTS confirmed_at           TIMESTAMPTZ;

COMMENT ON COLUMN tenant_app.case_delay_calc_runs.input_snapshot_json IS '计算输入快照 JSON（debts+events+rule+asOfDate）';
COMMENT ON COLUMN tenant_app.case_delay_calc_runs.input_snapshot_hash IS '输入快照 SHA-256 hash（用于幂等判断）';
COMMENT ON COLUMN tenant_app.case_delay_calc_runs.rule_snapshot_json IS '计算时使用的规则快照（规则变更不影响已确认结果）';
COMMENT ON COLUMN tenant_app.case_delay_calc_runs.confirmed_by IS '确认人 user_id';
COMMENT ON COLUMN tenant_app.case_delay_calc_runs.confirmed_at IS '确认时间';

-- ─── 1f: case_delay_calc_lines 补列 — 一般利息分段明细 ───
ALTER TABLE tenant_app.case_delay_calc_lines
  ADD COLUMN IF NOT EXISTS rate_ref_type             VARCHAR(32),
  ADD COLUMN IF NOT EXISTS rate_applied               NUMERIC(10,6),
  ADD COLUMN IF NOT EXISTS general_interest_paused    BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS overdue_interest_paused    BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN tenant_app.case_delay_calc_lines.rate_ref_type IS '该段使用的利率类型 (LPR_1Y etc.)';
COMMENT ON COLUMN tenant_app.case_delay_calc_lines.rate_applied IS '该段实际适用的年化利率';
COMMENT ON COLUMN tenant_app.case_delay_calc_lines.general_interest_paused IS '该段一般利息是否暂停（不计入期间）';
COMMENT ON COLUMN tenant_app.case_delay_calc_lines.overdue_interest_paused IS '该段加倍利息是否暂停（不计入期间）';
