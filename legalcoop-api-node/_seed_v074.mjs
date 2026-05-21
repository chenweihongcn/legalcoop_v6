import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

const seed = `
DO $$
DECLARE tid TEXT;
BEGIN
  FOR tid IN SELECT id FROM platform_app.tenants WHERE status='ACTIVE'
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
console.log('SEED STDOUT:', r2.stdout);
if (r2.stderr) console.log('SEED STDERR:', r2.stderr);

// Verify
const r3 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT count(*) FROM tenant_app.collab_gate_rules;"`);
console.log('Gate rules count:', r3.stdout.trim());
const r4 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT count(*) FROM tenant_app.deadline_suggestion_rules;"`);
console.log('Deadline rules count:', r4.stdout.trim());

ssh.dispose();
console.log('Done');
