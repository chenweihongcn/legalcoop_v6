-- V019: 利息模块冻结口径补列 — 升级 V018 已创建的表到总工冻结设计
-- 因 V018 已在生产执行，使用 ALTER TABLE ADD COLUMN IF NOT EXISTS 补列
BEGIN;

-- ═══════════════════════════════════════════════════════════════
-- 1. case_claim_items — 增补冻结字段
-- ═══════════════════════════════════════════════════════════════
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS title_source_type   VARCHAR(32);   -- JUDGMENT | MEDIATION | NOTARIZATION | ARBITRATION
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS title_source_no     VARCHAR(128);  -- 执行依据文书号
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS amount_mode         VARCHAR(32)  NOT NULL DEFAULT 'FIXED'; -- FIXED | FLOATING
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS base_amount         NUMERIC(18,2); -- 浮动计息时的基础金额
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS rate_ref_type       VARCHAR(32);   -- LPR_1Y | LPR_5Y | PBOC_BENCHMARK | FIXED | CUSTOM
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS rate_expression     VARCHAR(256);  -- 利率表达式, 如 "LPR_1Y+150BP"
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS term_bucket         VARCHAR(32);   -- 1Y | 5Y | CUSTOM
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS reset_mode          VARCHAR(32);   -- NONE | ANNUAL | QUARTERLY | MONTHLY
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS transition_policy   VARCHAR(64);   -- OVERDUE_DAILY_0175 | STOP | CONTINUE | CUSTOM
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS due_date            DATE;          -- 债权到期日
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS participates_overdue_base BOOLEAN NOT NULL DEFAULT FALSE; -- 参与迟延利息基数
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS source_text_snapshot TEXT;          -- 法律文书原文引述
ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS priority_order      INT NOT NULL DEFAULT 0;  -- 清偿优先级

-- ═══════════════════════════════════════════════════════════════
-- 2. case_interest_rule_sets — 增补冻结字段
-- ═══════════════════════════════════════════════════════════════
ALTER TABLE tenant_app.case_interest_rule_sets ADD COLUMN IF NOT EXISTS rule_version_code    VARCHAR(32);    -- 规则版本编号
ALTER TABLE tenant_app.case_interest_rule_sets ADD COLUMN IF NOT EXISTS overdue_daily_rate   NUMERIC(10,8);  -- 迟延日利率, 如 0.00017500
ALTER TABLE tenant_app.case_interest_rule_sets ADD COLUMN IF NOT EXISTS fx_policy_json       JSONB NOT NULL DEFAULT '{}'::jsonb; -- 外汇政策

-- ═══════════════════════════════════════════════════════════════
-- 3. case_interest_calc_runs — 增补冻结字段
-- ═══════════════════════════════════════════════════════════════
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS as_of_date              DATE;           -- 实际计算基准日
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS snapshot_hash            VARCHAR(64);    -- 快照哈希
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS total_general_interest   NUMERIC(18,2) NOT NULL DEFAULT 0;  -- 一般利息合计
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS total_overdue_interest   NUMERIC(18,2) NOT NULL DEFAULT 0;  -- 迟延利息合计
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS total_penalty            NUMERIC(18,2) NOT NULL DEFAULT 0;  -- 违约金合计
ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN IF NOT EXISTS grand_total_outstanding  NUMERIC(18,2) NOT NULL DEFAULT 0;  -- 总欠款余额

-- ═══════════════════════════════════════════════════════════════
-- 4. case_interest_calc_run_lines — 增补冻结字段
-- ═══════════════════════════════════════════════════════════════
ALTER TABLE tenant_app.case_interest_calc_run_lines ADD COLUMN IF NOT EXISTS rate_ref_type       VARCHAR(32);    -- 引用利率类型
ALTER TABLE tenant_app.case_interest_calc_run_lines ADD COLUMN IF NOT EXISTS rate_expression     VARCHAR(256);   -- 利率表达式
ALTER TABLE tenant_app.case_interest_calc_run_lines ADD COLUMN IF NOT EXISTS penalty_amount      NUMERIC(18,2) NOT NULL DEFAULT 0;  -- 违约金
ALTER TABLE tenant_app.case_interest_calc_run_lines ADD COLUMN IF NOT EXISTS note                TEXT;           -- 备注

-- ═══════════════════════════════════════════════════════════════
-- 5. interest_rate_index_entries — 增补冻结字段
-- ═══════════════════════════════════════════════════════════════
ALTER TABLE platform_app.interest_rate_index_entries ADD COLUMN IF NOT EXISTS rate_type          VARCHAR(32) NOT NULL DEFAULT 'ANNUAL'; -- ANNUAL | DAILY | MONTHLY
ALTER TABLE platform_app.interest_rate_index_entries ADD COLUMN IF NOT EXISTS term_label         VARCHAR(32);    -- 期限标签, 如 "1年", "5年以上"
ALTER TABLE platform_app.interest_rate_index_entries ADD COLUMN IF NOT EXISTS publish_date       DATE;           -- 央行发布日
ALTER TABLE platform_app.interest_rate_index_entries ADD COLUMN IF NOT EXISTS source_url         VARCHAR(512);   -- 数据来源 URL
ALTER TABLE platform_app.interest_rate_index_entries ADD COLUMN IF NOT EXISTS enabled            BOOLEAN NOT NULL DEFAULT TRUE;

COMMIT;
