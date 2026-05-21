-- V074: 阶段门禁(协作前置条件) + 法律期限建议规则
-- P1-C: 协作记录变为案件推进的硬性依据

-- ═══ 1. 协作门禁规则表 ═══
CREATE TABLE IF NOT EXISTS tenant_app.collab_gate_rules (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       VARCHAR(64) NOT NULL,
  from_stage_code VARCHAR(64) NOT NULL,
  to_stage_code   VARCHAR(64) NOT NULL,
  gate_level      VARCHAR(16) NOT NULL DEFAULT 'SOFT'
                  CHECK (gate_level IN ('SOFT','HARD')),
  required_category VARCHAR(32) NOT NULL
                  CHECK (required_category IN ('JUDGE','AGENCY','PARTY')),
  min_count       INT NOT NULL DEFAULT 1,
  required_result_status VARCHAR(32),       -- NULL = any status
  description     TEXT,
  enabled         BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order      INT NOT NULL DEFAULT 0,
  built_in        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE tenant_app.collab_gate_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS collab_gate_rules_tenant_isolation ON tenant_app.collab_gate_rules;
CREATE POLICY collab_gate_rules_tenant_isolation ON tenant_app.collab_gate_rules
  USING (tenant_id = current_setting('app.current_tenant', true));

CREATE INDEX IF NOT EXISTS idx_collab_gate_rules_transition
  ON tenant_app.collab_gate_rules (tenant_id, from_stage_code, to_stage_code)
  WHERE enabled = TRUE;

-- ═══ 2. 法律期限建议规则表 ═══
CREATE TABLE IF NOT EXISTS tenant_app.deadline_suggestion_rules (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         VARCHAR(64) NOT NULL,
  rule_code         VARCHAR(64) NOT NULL,
  rule_name         VARCHAR(128) NOT NULL,
  trigger_category  VARCHAR(32) NOT NULL
                    CHECK (trigger_category IN ('JUDGE','AGENCY','PARTY')),
  trigger_type      VARCHAR(64),               -- NULL = any type
  trigger_result_status VARCHAR(32),           -- NULL = any status
  deadline_name     VARCHAR(128) NOT NULL,      -- 期限名称
  deadline_days     INT NOT NULL,               -- 建议天数
  deadline_desc     TEXT,                        -- 说明
  priority          VARCHAR(16) NOT NULL DEFAULT 'NORMAL'
                    CHECK (priority IN ('LOW','NORMAL','HIGH','URGENT')),
  enabled           BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order        INT NOT NULL DEFAULT 0,
  built_in          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, rule_code)
);

ALTER TABLE tenant_app.deadline_suggestion_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deadline_rules_tenant_isolation ON tenant_app.deadline_suggestion_rules;
CREATE POLICY deadline_rules_tenant_isolation ON tenant_app.deadline_suggestion_rules
  USING (tenant_id = current_setting('app.current_tenant', true));

CREATE INDEX IF NOT EXISTS idx_deadline_rules_trigger
  ON tenant_app.deadline_suggestion_rules (tenant_id, trigger_category)
  WHERE enabled = TRUE;

-- ═══ 3. 种子数据 ═══
DO $$
DECLARE tid TEXT;
BEGIN
  FOR tid IN SELECT id FROM platform_app.tenants WHERE status='ACTIVE'
  LOOP
    -- ── 3a. 协作门禁种子 ──
    INSERT INTO tenant_app.collab_gate_rules
      (tenant_id, from_stage_code, to_stage_code, gate_level, required_category, min_count, description, sort_order, built_in)
    VALUES
      -- 执前准备→执行立案: 至少1条法院联络
      (tid, 'PRE_EXECUTION', 'EXECUTION_APPLICATION', 'HARD', 'JUDGE', 1,
       '执行立案前须至少1条法院沟通记录（确认管辖/预立案等）', 10, TRUE),
      -- 首次执行→终本: 至少2条查控(AGENCY) + 至少1条PARTY沟通
      (tid, 'FIRST_ENFORCEMENT', 'POST_TERMINATION_THIS_TIME_MANAGING', 'HARD', 'AGENCY', 2,
       '终本前须至少2条查控/协助执行记录', 20, TRUE),
      (tid, 'FIRST_ENFORCEMENT', 'POST_TERMINATION_THIS_TIME_MANAGING', 'HARD', 'PARTY', 1,
       '终本前须至少1条当事人沟通/送达记录', 30, TRUE),
      -- 终本→恢复执行: 至少1条新执行线索(AGENCY)
      (tid, 'POST_TERMINATION_THIS_TIME_MANAGING', 'RESTORED_ENFORCEMENT', 'SOFT', 'AGENCY', 1,
       '恢复执行建议至少1条新财产线索协查记录', 40, TRUE)
    ON CONFLICT DO NOTHING;

    -- ── 3b. 期限建议种子 ──
    INSERT INTO tenant_app.deadline_suggestion_rules
      (tenant_id, rule_code, rule_name, trigger_category, trigger_type, trigger_result_status,
       deadline_name, deadline_days, deadline_desc, priority, sort_order, built_in)
    VALUES
      (tid, 'DL_RULING_REVIEW', '裁定复议期', 'JUDGE', NULL, 'COMPLETED',
       '复议期限', 10, '收到裁定书后10日内可提出复议', 'HIGH', 10, TRUE),
      (tid, 'DL_SEIZURE_EXPIRY', '查封续期提醒', 'AGENCY', NULL, 'COMPLETED',
       '查封存续期', 365, '不动产查封期限一般1年，需在到期前续封', 'HIGH', 20, TRUE),
      (tid, 'DL_SETTLEMENT_PERFORM', '和解履行期', 'PARTY', NULL, 'FOLLOW_UP',
       '和解履行期限', 30, '执行和解协议签署后的履行期限', 'URGENT', 30, TRUE),
      (tid, 'DL_COURT_HEARING', '开庭/听证准备', 'JUDGE', NULL, 'FOLLOW_UP',
       '庭审准备期限', 7, '法院通知开庭/听证后准备期', 'HIGH', 40, TRUE),
      (tid, 'DL_EXECUTION_REPORT', '执行异议期', 'JUDGE', NULL, 'COMPLETED',
       '执行异议期限', 15, '收到执行通知后15日内可提出异议', 'NORMAL', 50, TRUE),
      (tid, 'DL_APPEAL_PERIOD', '上诉期', 'JUDGE', NULL, 'COMPLETED',
       '上诉期限', 15, '民事判决上诉期15日', 'URGENT', 60, TRUE),
      (tid, 'DL_AGENCY_RESPONSE', '协查回函期', 'AGENCY', NULL, 'FOLLOW_UP',
       '协查回函期限', 15, '协查函发出后预期回函周期', 'NORMAL', 70, TRUE)
    ON CONFLICT (tenant_id, rule_code) DO NOTHING;
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.collab_gate_rules TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.deadline_suggestion_rules TO legalcoop;
