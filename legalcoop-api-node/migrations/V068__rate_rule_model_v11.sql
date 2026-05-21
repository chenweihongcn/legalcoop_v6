-- V068: 利息引擎 V1.1 — 规则表扩展列 + 判决书利率模板表
-- 依赖: V023 (case_delay_interest_rules), V030 (legal_relation_type/rate_cap)

BEGIN;

-- ═══════════════════════════════════════════════════════════════
-- 1. case_delay_interest_rules 新增 V1.1 列
-- ═══════════════════════════════════════════════════════════════

-- 利率来源类型
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS rate_source_type VARCHAR(32) DEFAULT 'FIXED_DAILY';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_source_type
    IS '利率来源: FIXED_DAILY(固定日利率) | LPR_FLOAT(LPR浮动) | PBOC_BENCH_FLOAT(央行基准浮动) | TABLE_CUSTOM(自定义利率表)';

-- 利率表代码（关联 interest_rate_index_entries.index_code）
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS rate_table_code VARCHAR(64);
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_table_code
    IS '利率表代码: LPR_1Y | LPR_5Y | PBOC_BENCH_1Y | PBOC_BENCH_5Y_PLUS 等';

-- 期限匹配方式
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS rate_term_type VARCHAR(32) DEFAULT 'MANUAL';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_term_type
    IS '期限匹配: MANUAL(手动指定table_code) | AUTO_BY_DURATION(按借期自动匹配)';

-- 取值方式
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS rate_apply_mode VARCHAR(32) DEFAULT 'FIXED';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_apply_mode
    IS '取值方式: FIXED(固定值) | FLOAT_PERIODIC(按调整日浮动) | SNAPSHOT_LOCK(锚点锁定)';

-- 锚点类型（仅 SNAPSHOT_LOCK 使用）
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS rate_anchor_type VARCHAR(32);
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_anchor_type
    IS '锚点类型: FILING_DATE(起诉日) | JUDGMENT_DATE(判决日) | CUSTOM_DATE(自定义日期)';

-- 锚点日期（CUSTOM_DATE 时指定）
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS rate_anchor_date DATE;

-- 锁定利率值（SNAPSHOT_LOCK 生效后写入的实际利率）
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS rate_locked_value NUMERIC(10,6);
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_locked_value
    IS '锁定的基准利率值（年利率小数），由系统根据锚点日期自动查表填入';

-- 锁定快照（查表时完整上下文）
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS rate_locked_snapshot JSONB;
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_locked_snapshot
    IS '锁定时快照: {tableCode, anchorDate, effectiveDate, rateValue, lockedAt, lockedBy}';

-- 利差调整方式
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS rate_spread_mode VARCHAR(16) DEFAULT 'NONE';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_spread_mode
    IS '利差调整: NONE | ADD_BP(加基点) | ADD_PCT(加百分点) | MULTIPLY(倍数)';

-- 利差值
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS rate_spread_value NUMERIC(10,6);
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.rate_spread_value
    IS '利差值: ADD_BP时为基点数(如150=1.5%), ADD_PCT时为百分点(如1.5=1.5%), MULTIPLY时为倍数(如4=四倍)';

-- 分段规则类型
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS segment_rule_type VARCHAR(32) DEFAULT 'SINGLE';
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.segment_rule_type
    IS '分段规则: SINGLE(单一规则) | DATE_SWITCH(按日期切换)';

-- 分段切换日期
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS segment_switch_date DATE;
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.segment_switch_date
    IS '分段切换日期，仅 DATE_SWITCH 使用，默认 2019-08-20';

-- 切换日前的利率配置（独立 mini-rule）
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS segment_before_config JSONB;
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.segment_before_config
    IS '切换日前配置: {rateSourceType, rateTableCode, rateApplyMode, rateSpreadMode, rateSpreadValue, ...}';

-- 切换日后的利率配置
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS segment_after_config JSONB;
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.segment_after_config
    IS '切换日后配置: {rateSourceType, rateTableCode, rateApplyMode, rateSpreadMode, rateSpreadValue, ...}';

-- 判决书模板代码
ALTER TABLE tenant_app.case_delay_interest_rules
    ADD COLUMN IF NOT EXISTS judgment_pattern_code VARCHAR(64);
COMMENT ON COLUMN tenant_app.case_delay_interest_rules.judgment_pattern_code
    IS '关联的判决书利率模板代码，见 platform_app.judgment_rate_patterns';

-- ═══════════════════════════════════════════════════════════════
-- 2. 判决书利率模板表 (platform-level, 无 RLS)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS platform_app.judgment_rate_patterns (
    id              VARCHAR(64) PRIMARY KEY,
    code            VARCHAR(64) NOT NULL UNIQUE,
    category        VARCHAR(32) NOT NULL DEFAULT 'COMMON',
    label           VARCHAR(128) NOT NULL,
    description     TEXT,
    -- 模板产生的规则配置
    rate_source_type    VARCHAR(32) NOT NULL,
    rate_table_code     VARCHAR(64),
    rate_term_type      VARCHAR(32) DEFAULT 'MANUAL',
    rate_apply_mode     VARCHAR(32) NOT NULL,
    rate_anchor_type    VARCHAR(32),
    rate_spread_mode    VARCHAR(16) DEFAULT 'NONE',
    rate_spread_value   NUMERIC(10,6),
    segment_rule_type   VARCHAR(32) DEFAULT 'SINGLE',
    segment_switch_date DATE,
    segment_before_config JSONB,
    segment_after_config  JSONB,
    -- 预览文案模板
    preview_template    TEXT,
    -- 排序与启用
    sort_order      INT NOT NULL DEFAULT 0,
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jrp_category ON platform_app.judgment_rate_patterns(category);
CREATE INDEX IF NOT EXISTS idx_jrp_enabled  ON platform_app.judgment_rate_patterns(enabled) WHERE enabled = TRUE;

-- ═══════════════════════════════════════════════════════════════
-- 3. 首批10个判决书利率模板种子数据
-- ═══════════════════════════════════════════════════════════════
INSERT INTO platform_app.judgment_rate_patterns
    (id, code, category, label, description,
     rate_source_type, rate_table_code, rate_term_type, rate_apply_mode,
     rate_anchor_type, rate_spread_mode, rate_spread_value,
     segment_rule_type, segment_switch_date, segment_before_config, segment_after_config,
     preview_template, sort_order)
VALUES
-- ① 按同期一年期LPR浮动计算（最常见）
('JRP-001', 'LPR_1Y_FLOAT', 'COMMON',
 '按全国银行间同业拆借中心公布的一年期贷款市场报价利率(LPR)计算',
 '适用于2019年8月20日后起算的逾期利息，按LPR调整日分段计算',
 'LPR_FLOAT', 'LPR_1Y', 'MANUAL', 'FLOAT_PERIODIC',
 NULL, 'NONE', NULL,
 'SINGLE', NULL, NULL, NULL,
 '按全国银行间同业拆借中心公布的同期一年期贷款市场报价利率计算',
 10),

-- ② 按起诉日LPR锁定
('JRP-002', 'LPR_1Y_LOCK_FILING', 'COMMON',
 '按起诉之日一年期LPR锁定计算',
 '起诉日LPR锁定后全程不变，适用于判决"按起诉时LPR标准计算"的表述',
 'LPR_FLOAT', 'LPR_1Y', 'MANUAL', 'SNAPSHOT_LOCK',
 'FILING_DATE', 'NONE', NULL,
 'SINGLE', NULL, NULL, NULL,
 '按起诉之日全国银行间同业拆借中心公布的一年期贷款市场报价利率({lockedRate}%)计算',
 20),

-- ③ 按起诉日LPR四倍锁定（民间借贷上限）
('JRP-003', 'LPR_4X_LOCK_FILING', 'PRIVATE_LENDING',
 '按起诉之日一年期LPR四倍锁定计算',
 '2020年8月20日后民间借贷利率保护上限：LPR×4',
 'LPR_FLOAT', 'LPR_1Y', 'MANUAL', 'SNAPSHOT_LOCK',
 'FILING_DATE', 'MULTIPLY', 4.000000,
 'SINGLE', NULL, NULL, NULL,
 '按起诉之日全国银行间同业拆借中心公布的一年期贷款市场报价利率的四倍({lockedRate}%)计算',
 30),

-- ④ 按同期LPR加50%计算（金融借款常见）
('JRP-004', 'LPR_1Y_PLUS_50PCT', 'FINANCIAL',
 '按同期一年期LPR上浮50%计算',
 '金融借款合同纠纷常见罚息标准',
 'LPR_FLOAT', 'LPR_1Y', 'MANUAL', 'FLOAT_PERIODIC',
 NULL, 'MULTIPLY', 1.500000,
 'SINGLE', NULL, NULL, NULL,
 '按全国银行间同业拆借中心公布的同期一年期贷款市场报价利率上浮50%计算',
 40),

-- ⑤ 按同期LPR加150个基点计算
('JRP-005', 'LPR_1Y_PLUS_150BP', 'FINANCIAL',
 '按同期一年期LPR加150个基点计算',
 '金融机构贷款合同中约定的加点方式',
 'LPR_FLOAT', 'LPR_1Y', 'MANUAL', 'FLOAT_PERIODIC',
 NULL, 'ADD_BP', 150.000000,
 'SINGLE', NULL, NULL, NULL,
 '按全国银行间同业拆借中心公布的同期一年期贷款市场报价利率加150个基点计算',
 50),

-- ⑥ 2019-08-20前后分段：基准利率→LPR
('JRP-006', 'SEGMENT_BENCH_TO_LPR', 'COMMON',
 '2019年8月20日前按央行同期贷款基准利率、之后按同期LPR计算',
 '跨LPR改革的长期逾期利息，最常见的分段表述',
 'LPR_FLOAT', 'LPR_1Y', 'MANUAL', 'FLOAT_PERIODIC',
 NULL, 'NONE', NULL,
 'DATE_SWITCH', '2019-08-20',
 '{"rateSourceType":"PBOC_BENCH_FLOAT","rateTableCode":"PBOC_BENCH_1Y","rateApplyMode":"FLOAT_PERIODIC","rateSpreadMode":"NONE"}',
 '{"rateSourceType":"LPR_FLOAT","rateTableCode":"LPR_1Y","rateApplyMode":"FLOAT_PERIODIC","rateSpreadMode":"NONE"}',
 '2019年8月20日前按中国人民银行同期同类贷款基准利率计算，2019年8月20日后按全国银行间同业拆借中心公布的同期一年期贷款市场报价利率计算',
 60),

-- ⑦ 按同期贷款基准利率浮动计算（纯历史案件）
('JRP-007', 'PBOC_BENCH_1Y_FLOAT', 'HISTORICAL',
 '按中国人民银行同期一年期贷款基准利率计算',
 '适用于2019年8月20日前的逾期利息',
 'PBOC_BENCH_FLOAT', 'PBOC_BENCH_1Y', 'MANUAL', 'FLOAT_PERIODIC',
 NULL, 'NONE', NULL,
 'SINGLE', NULL, NULL, NULL,
 '按中国人民银行公布的同期一年期贷款基准利率计算',
 70),

-- ⑧ 按同期贷款基准利率四倍计算（旧民间借贷上限）
('JRP-008', 'PBOC_BENCH_4X', 'PRIVATE_LENDING',
 '按中国人民银行同期一年期贷款基准利率四倍计算',
 '2015年9月1日前民间借贷利率保护上限',
 'PBOC_BENCH_FLOAT', 'PBOC_BENCH_1Y', 'MANUAL', 'FLOAT_PERIODIC',
 NULL, 'MULTIPLY', 4.000000,
 'SINGLE', NULL, NULL, NULL,
 '按中国人民银行公布的同期一年期贷款基准利率的四倍计算',
 80),

-- ⑨ 固定年利率24%（旧民间借贷司法保护线）
('JRP-009', 'FIXED_ANNUAL_24PCT', 'PRIVATE_LENDING',
 '按年利率24%计算',
 '2015-2020年民间借贷司法保护利率上限',
 'FIXED_DAILY', NULL, 'MANUAL', 'FIXED',
 NULL, 'NONE', NULL,
 'SINGLE', NULL, NULL, NULL,
 '按年利率24%计算',
 90),

-- ⑩ 按同期五年期以上LPR浮动计算
('JRP-010', 'LPR_5Y_FLOAT', 'COMMON',
 '按全国银行间同业拆借中心公布的五年期以上贷款市场报价利率(LPR)计算',
 '适用于长期借款合同（五年以上期限）',
 'LPR_FLOAT', 'LPR_5Y', 'MANUAL', 'FLOAT_PERIODIC',
 NULL, 'NONE', NULL,
 'SINGLE', NULL, NULL, NULL,
 '按全国银行间同业拆借中心公布的同期五年期以上贷款市场报价利率计算',
 100)
ON CONFLICT (code) DO NOTHING;

COMMIT;
