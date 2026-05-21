// Quick persistence check after PM2 restart
const { Client } = require('ssh2');
const conn = new Client();
conn.on('ready', async () => {
  function ssh(client, cmd) {
    return new Promise((resolve, reject) => {
      client.exec(cmd, (err, stream) => {
        if (err) return reject(err);
        let out = '';
        stream.on('data', d => out += d);
        stream.stderr.on('data', d => out += d);
        stream.on('close', () => resolve(out));
      });
    });
  }

  // Login
  const loginResp = await ssh(conn, "curl -s -X POST http://127.0.0.1:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin\",\"password\":\"admin123\"}'");
  let token = '';
  try { token = JSON.parse(loginResp).accessToken; } catch(e) {}
  if (!token) { console.log('Login failed:', loginResp); conn.end(); return; }
  const AUTH = "Authorization: Bearer " + token;
  const CASE_ID = 'CASE-MXYAU9XP';

  function curl(path) {
    return ssh(conn, "curl -s http://127.0.0.1:3000" + path + " -H 'Content-Type: application/json' -H '" + AUTH + "'");
  }

  console.log('=== After PM2 restart — persistence check ===');
  const checks = [
    ['claim-items', '/api/tenant/cases/' + CASE_ID + '/claim-items'],
    ['rule-sets', '/api/tenant/cases/' + CASE_ID + '/interest-rule-sets'],
    ['events', '/api/tenant/cases/' + CASE_ID + '/interest-events'],
    ['payments', '/api/tenant/cases/' + CASE_ID + '/payment-applications'],
    ['calc-runs', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs'],
    ['rate-index', '/api/platform/interest-rate-index']
  ];

  for (const [name, path] of checks) {
    const resp = await curl(path);
    try {
      const d = JSON.parse(resp);
      console.log(`  ${name}: ${d.data?.length} items ✓`);
    } catch(e) {
      console.log(`  ${name}: FAILED - ${resp.substring(0, 200)}`);
    }
  }

  // Final row counts
  const counts = await ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \"SET app.current_tenant='T-GMGEKD'; SELECT 'claim_items' as tbl, count(*) FROM tenant_app.case_claim_items WHERE case_id='CASE-MXYAU9XP' AND enabled=true UNION ALL SELECT 'rule_sets', count(*) FROM tenant_app.case_interest_rule_sets WHERE case_id='CASE-MXYAU9XP' AND enabled=true UNION ALL SELECT 'events', count(*) FROM tenant_app.case_interest_events WHERE case_id='CASE-MXYAU9XP' AND enabled=true UNION ALL SELECT 'payments', count(*) FROM tenant_app.case_payment_applications WHERE case_id='CASE-MXYAU9XP' AND enabled=true UNION ALL SELECT 'calc_runs', count(*) FROM tenant_app.case_interest_calc_runs WHERE case_id='CASE-MXYAU9XP' UNION ALL SELECT 'calc_lines', count(*) FROM tenant_app.case_interest_calc_run_lines WHERE run_id IN (SELECT id FROM tenant_app.case_interest_calc_runs WHERE case_id='CASE-MXYAU9XP') UNION ALL SELECT 'rate_index', count(*) FROM platform_app.interest_rate_index_entries\"");
  console.log('\n=== FINAL DB ROW COUNTS ===');
  console.log(counts);

  // RLS policy verification
  const policies = await ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \"SELECT tablename, policyname FROM pg_policies WHERE schemaname='tenant_app' AND (tablename LIKE 'case_claim%' OR tablename LIKE 'case_interest%' OR tablename LIKE 'case_payment%') ORDER BY tablename\"");
  console.log('=== RLS POLICIES ===');
  console.log(policies);

  conn.end();
});
conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: process.env.SSH_PASSWORD });
