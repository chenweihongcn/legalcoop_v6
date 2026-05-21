import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

const sql = `
-- Fix ownership for partial V074
ALTER TABLE IF EXISTS tenant_app.collab_gate_rules OWNER TO legalcoop;
ALTER TABLE IF EXISTS tenant_app.collab_gate_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS collab_gate_rules_tenant_isolation ON tenant_app.collab_gate_rules;
CREATE POLICY collab_gate_rules_tenant_isolation ON tenant_app.collab_gate_rules
  USING (tenant_id = current_setting('app.current_tenant', true));
CREATE INDEX IF NOT EXISTS idx_collab_gate_rules_transition
  ON tenant_app.collab_gate_rules (tenant_id, from_stage_code, to_stage_code) WHERE enabled = TRUE;

-- deadline_suggestion_rules
CREATE TABLE IF NOT EXISTS tenant_app.deadline_suggestion_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  rule_code VARCHAR(64) NOT NULL,
  rule_name VARCHAR(128) NOT NULL,
  trigger_category VARCHAR(32) NOT NULL CHECK (trigger_category IN ('JUDGE','AGENCY','PARTY')),
  trigger_type VARCHAR(64),
  trigger_result_status VARCHAR(32),
  deadline_name VARCHAR(128) NOT NULL,
  deadline_days INT NOT NULL,
  deadline_desc TEXT,
  priority VARCHAR(16) NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW','NORMAL','HIGH','URGENT')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  built_in BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, rule_code)
);
ALTER TABLE IF EXISTS tenant_app.deadline_suggestion_rules OWNER TO legalcoop;
ALTER TABLE IF EXISTS tenant_app.deadline_suggestion_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deadline_rules_tenant_isolation ON tenant_app.deadline_suggestion_rules;
CREATE POLICY deadline_rules_tenant_isolation ON tenant_app.deadline_suggestion_rules
  USING (tenant_id = current_setting('app.current_tenant', true));
CREATE INDEX IF NOT EXISTS idx_deadline_rules_trigger
  ON tenant_app.deadline_suggestion_rules (tenant_id, trigger_category) WHERE enabled = TRUE;

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.collab_gate_rules TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.deadline_suggestion_rules TO legalcoop;
`;

// Upload and run as postgres
await ssh.execCommand('cat > /tmp/fix_v074.sql << \'EOSQL\'\n' + sql + '\nEOSQL');
const r1 = await ssh.execCommand('sudo -u postgres psql -d legalcoop -f /tmp/fix_v074.sql');
console.log('DDL:', r1.stdout, r1.stderr);

// Now seed data
const seed = `
DO $$
DECLARE tid TEXT;
BEGIN
  FOR tid IN SELECT tenant_id FROM platform_app.tenants WHERE status='ACTIVE'
  LOOP
    INSERT INTO tenant_app.collab_gate_rules
      (tenant_id, from_stage_code, to_stage_code, gate_level, required_category, min_count, description, sort_order, built_in)
    VALUES
      (tid, 'PRE_EXECUTION', 'EXECUTION_APPLICATION', 'HARD', 'JUDGE', 1,
       '执行立案前须至少1条法院沟通记录', 10, TRUE),
      (tid, 'FIRST_ENFORCEMENT', 'POST_TERMINATION_THIS_TIME_MANAGING', 'HARD', 'AGENCY', 2,
       '终本前须至少2条查控/协助执行记录', 20, TRUE),
      (tid, 'FIRST_ENFORCEMENT', 'POST_TERMINATION_THIS_TIME_MANAGING', 'HARD', 'PARTY', 1,
       '终本前须至少1条当事人沟通/送达记录', 30, TRUE),
      (tid, 'POST_TERMINATION_THIS_TIME_MANAGING', 'RESTORED_ENFORCEMENT', 'SOFT', 'AGENCY', 1,
       '恢复执行建议至少1条新财产线索协查记录', 40, TRUE)
    ON CONFLICT DO NOTHING;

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
`;

await ssh.execCommand('cat > /tmp/seed_v074.sql << \'EOSQL\'\n' + seed + '\nEOSQL');
const r2 = await ssh.execCommand('sudo -u postgres psql -d legalcoop -f /tmp/seed_v074.sql');
console.log('SEED:', r2.stdout, r2.stderr);

// Mark V074 as applied in migration log
const r3 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "INSERT INTO platform_app.schema_migrations (version, script_name, applied_at) VALUES (74, 'V074__collab_gates_deadline_rules.sql', NOW()) ON CONFLICT DO NOTHING;"`);
console.log('MARK:', r3.stdout, r3.stderr);

ssh.dispose();
console.log('Done');
