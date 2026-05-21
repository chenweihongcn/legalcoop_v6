import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

async function runSQL(sql) {
  const b64 = Buffer.from(sql).toString('base64');
  const r = await ssh.execCommand(`bash -lc 'echo "${b64}" | base64 -d | sudo -u postgres psql -d legalcoop -tA'`);
  return r.stdout.trim() || r.stderr.trim();
}

// Check if V069 columns exist on calc_runs
console.log('=== calc_runs rule_instance_id column? ===');
console.log(await runSQL("SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_calc_runs' AND column_name='rule_instance_id'"));

console.log('\n=== calc_runs frozen columns? ===');
console.log(await runSQL("SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_calc_runs' AND column_name LIKE 'frozen%' ORDER BY column_name"));

console.log('\n=== calc_lines track_code column? ===');
console.log(await runSQL("SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_calc_lines' AND column_name='track_code'"));

console.log('\n=== calc_lines new columns? ===');
console.log(await runSQL("SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_calc_lines' AND column_name IN ('track_code','segment_trigger','base_source_type','rate_source_type','resolution_mode','annual_rate','cap_applied','cap_reason','line_explanation') ORDER BY column_name"));

// Quick API smoke test: Check PM2 logs for errors
console.log('\n=== PM2 recent errors ===');
const logResult = await ssh.execCommand(`pm2 logs legalcoop-api --err --nostream --lines 15 2>&1`);
console.log(logResult.stdout || logResult.stderr);

// Check deployed bundle content
console.log('\n=== Deployed bundle check ===');
const bundlePath = '/opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs';
const wc = await ssh.execCommand(`wc -l ${bundlePath}`);
console.log('Lines: ' + wc.stdout.trim());
const grep1 = await ssh.execCommand(`grep -c 'judgment_rate_templates' ${bundlePath}`);
console.log('judgment_rate_templates: ' + grep1.stdout.trim());
const grep2 = await ssh.execCommand(`grep -c 'judgment_rate_patterns' ${bundlePath}`);
console.log('judgment_rate_patterns: ' + grep2.stdout.trim());
const grep3 = await ssh.execCommand(`grep -c 'interest-templates' ${bundlePath}`);
console.log('interest-templates route: ' + grep3.stdout.trim());
const grep4 = await ssh.execCommand(`grep -c 'interest-rule-instances' ${bundlePath}`);
console.log('interest-rule-instances route: ' + grep4.stdout.trim());

// PM2 status
console.log('\n=== PM2 status ===');
const pm2 = await ssh.execCommand('pm2 list --no-color');
console.log(pm2.stdout);

ssh.dispose();
