// Deploy + full regression: bundle, V020, cleanup old data, verify
const { Client } = require('ssh2');
const fs = require('fs');
const conn = new Client();
const PASSWORD = process.env.SSH_PASSWORD;
if (!PASSWORD) { console.error('Set SSH_PASSWORD'); process.exit(1); }

function ssh(client, cmd) {
  return new Promise((resolve, reject) => {
    client.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '', errOut = '';
      stream.on('data', d => out += d);
      stream.stderr.on('data', d => errOut += d);
      stream.on('close', () => resolve({ out, errOut }));
    });
  });
}

function sftp(client, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    client.sftp((err, sftpStream) => {
      if (err) return reject(err);
      sftpStream.fastPut(localPath, remotePath, (err2) => {
        sftpStream.end();
        if (err2) return reject(err2);
        resolve();
      });
    });
  });
}

conn.on('ready', async () => {
  console.log('SSH connected\n');

  // Step 1: Upload bundle
  console.log('=== Step 1: Upload bundle ===');
  await sftp(conn, 'legalcoop-api-node/vite-config-bundle.mjs', '/opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs');
  console.log('Bundle uploaded ✓');

  // Step 2: Run V020 migration
  console.log('\n=== Step 2: Run V020 RLS alignment ===');
  const v020 = fs.readFileSync('legalcoop-api-node/migrations/V020__interest_rls_policy_alignment.sql', 'utf8');
  const v020Escaped = v020.replace(/'/g, "'\\''");
  const v020Result = await ssh(conn, `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -c '${v020Escaped}'`);
  // Use stdin approach to avoid escaping issues
  const v020Result2 = await ssh(conn, `echo '${v020Escaped}' | docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop`);
  console.log(v020Result2.out || v020Result2.errOut);

  // Step 3: Clean up old test data from previous E2E runs
  console.log('\n=== Step 3: Clean old test data ===');
  const cleanSql = [
    "SET app.current_tenant='T-GMGEKD'",
    "DELETE FROM tenant_app.case_interest_calc_run_lines WHERE run_id IN (SELECT id FROM tenant_app.case_interest_calc_runs WHERE case_id='CASE-MXYAU9XP')",
    "DELETE FROM tenant_app.case_interest_calc_runs WHERE case_id='CASE-MXYAU9XP'",
    "DELETE FROM tenant_app.case_payment_applications WHERE case_id='CASE-MXYAU9XP'",
    "DELETE FROM tenant_app.case_interest_events WHERE case_id='CASE-MXYAU9XP'",
    "DELETE FROM tenant_app.case_interest_rule_sets WHERE case_id='CASE-MXYAU9XP'",
    "DELETE FROM tenant_app.case_claim_items WHERE case_id='CASE-MXYAU9XP'"
  ];
  for (const sql of cleanSql) {
    await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "${sql}"`);
  }
  console.log('Old test data cleaned ✓');

  // Step 4: PM2 restart
  console.log('\n=== Step 4: PM2 restart ===');
  const restart = await ssh(conn, 'pm2 restart legalcoop-api 2>&1');
  console.log(restart.out);
  await new Promise(r => setTimeout(r, 4000));

  // Step 5: Verify policies aligned
  console.log('\n=== Step 5: Verify RLS policies ===');
  const policies = await ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c \"SELECT tablename, policyname, qual FROM pg_policies WHERE schemaname='tenant_app' AND tablename LIKE 'case_%' AND tablename LIKE '%interest%' OR tablename LIKE 'case_claim%' OR tablename LIKE 'case_payment%' OR tablename LIKE '%calc%' ORDER BY tablename\"");
  console.log(policies.out);

  // Step 6: Full E2E regression
  console.log('\n=== Step 6: Full E2E regression ===');
  
  // Login
  const loginResp = await ssh(conn, "curl -s -X POST http://127.0.0.1:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin\",\"password\":\"admin123\"}'");
  let token = '';
  try { token = JSON.parse(loginResp.out).accessToken; } catch(e) {}
  if (!token) { console.error('Login failed:', loginResp.out); conn.end(); return; }
  console.log('Auth ✓');
  const AUTH = "Authorization: Bearer " + token;
  const CASE_ID = 'CASE-MXYAU9XP';

  function curl(method, urlPath, data) {
    let cmd = "curl -s -X " + method + " http://127.0.0.1:3000" + urlPath + " -H 'Content-Type: application/json' -H '" + AUTH + "'";
    if (data) cmd += " -d '" + JSON.stringify(data).replace(/'/g, "'\\''") + "'";
    return ssh(conn, cmd);
  }
  function dbq(sql) {
    return ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \"SET app.current_tenant='T-GMGEKD'; " + sql.replace(/"/g, '\\"') + "\"");
  }

  // 6a: Create claim item
  console.log('\n--- claim-items create ---');
  const ciResp = await curl('POST', '/api/tenant/cases/' + CASE_ID + '/claim-items', {
    category: 'PRINCIPAL', label: '本金债权-收口测试', amount: 300000, currency: 'CNY',
    rateBasis: 'FIXED', rateValue: 0.04, startDate: '2024-03-01',
    titleSourceType: 'JUDGMENT', titleSourceNo: '(2024)京01民初99999号',
    participatesOverdueBase: true, priorityOrder: 1
  });
  let ciData = {};
  try { ciData = JSON.parse(ciResp.out); } catch(e) {}
  console.log('API:', JSON.stringify(ciData).substring(0, 200));
  const ciId = ciData.data?.id || '';
  const ciDb = await dbq("SELECT id, category, label, created_by FROM tenant_app.case_claim_items WHERE case_id='" + CASE_ID + "' AND enabled=true");
  console.log('DB (created_by):\n' + ciDb.out);

  // 6b: List claim items
  const ciList = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/claim-items');
  console.log('GET claim-items:', JSON.stringify(JSON.parse(ciList.out).data?.length) + ' items');

  // 6c: Create rule set
  console.log('\n--- rule-sets create ---');
  const rsResp = await curl('POST', '/api/tenant/cases/' + CASE_ID + '/interest-rule-sets', {
    name: '收口测试规则', isDefault: true, overdueDailyRate: 0.000175, ruleVersionCode: 'V2.0'
  });
  let rsData = {};
  try { rsData = JSON.parse(rsResp.out); } catch(e) {}
  console.log('API:', JSON.stringify(rsData).substring(0, 200));
  const rsId = rsData.data?.id || '';
  const rsDb = await dbq("SELECT id, name, created_by FROM tenant_app.case_interest_rule_sets WHERE case_id='" + CASE_ID + "' AND enabled=true");
  console.log('DB (created_by):\n' + rsDb.out);

  // 6d: List rule sets
  const rsList = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/interest-rule-sets');
  console.log('GET rule-sets:', JSON.stringify(JSON.parse(rsList.out).data?.length) + ' items');

  // 6e: Create events
  console.log('\n--- events create ---');
  await curl('POST', '/api/tenant/cases/' + CASE_ID + '/interest-events', {
    eventType: 'TITLE_EFFECTIVE', eventDate: '2024-03-15', description: '判决生效日-收口'
  });
  await curl('POST', '/api/tenant/cases/' + CASE_ID + '/interest-events', {
    eventType: 'DUE_DATE', eventDate: '2024-04-15', description: '履行期限-收口'
  });
  const evDb = await dbq("SELECT id, event_type, created_by FROM tenant_app.case_interest_events WHERE case_id='" + CASE_ID + "' AND enabled=true");
  console.log('DB (created_by):\n' + evDb.out);
  const evList = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/interest-events');
  console.log('GET events:', JSON.stringify(JSON.parse(evList.out).data?.length) + ' items');

  // 6f: Create payment
  console.log('\n--- payment-applications create ---');
  await curl('POST', '/api/tenant/cases/' + CASE_ID + '/payment-applications', {
    effectiveDate: '2025-06-01', totalAmount: 20000,
    appliedJson: ciId ? [{ claimItemId: ciId, category: 'PRINCIPAL', appliedAmount: 20000 }] : [],
    note: '还款-收口测试'
  });
  const paDb = await dbq("SELECT id, total_amount, created_by FROM tenant_app.case_payment_applications WHERE case_id='" + CASE_ID + "' AND enabled=true");
  console.log('DB (created_by):\n' + paDb.out);
  const paList = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/payment-applications');
  console.log('GET payments:', JSON.stringify(JSON.parse(paList.out).data?.length) + ' items');

  // 6g: Calc run preview
  console.log('\n--- calc-runs preview ---');
  const crResp = await curl('POST', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs', {
    calcDate: '2026-03-24', ruleSetId: rsId || null, note: '收口计算测试'
  });
  let crData = {};
  try { crData = JSON.parse(crResp.out); } catch(e) {}
  console.log('API:', JSON.stringify(crData).substring(0, 300));
  const crId = crData.data?.id || '';
  const crDb = await dbq("SELECT id, status, created_by, grand_total FROM tenant_app.case_interest_calc_runs WHERE case_id='" + CASE_ID + "' ORDER BY created_at DESC LIMIT 1");
  console.log('DB (created_by):\n' + crDb.out);

  // 6h: Calc run lines
  if (crId) {
    const linesResp = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs/' + crId + '/lines');
    console.log('GET calc-lines:', JSON.stringify(JSON.parse(linesResp.out).data?.length) + ' lines');
  }

  // 6i: Confirm calc run
  console.log('\n--- calc-runs confirm ---');
  if (crId) {
    const confirmResp = await curl('PATCH', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs/' + crId + '/confirm');
    console.log('Confirm:', confirmResp.out.substring(0, 200));
    const confirmDb = await dbq("SELECT id, status, confirmed_by, confirmed_at FROM tenant_app.case_interest_calc_runs WHERE id='" + crId + "'");
    console.log('DB (confirmed_by):\n' + confirmDb.out);
  }

  // 6j: Calc runs list
  const crList = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs');
  console.log('GET calc-runs:', JSON.stringify(JSON.parse(crList.out).data?.length) + ' runs');

  // 6k: Platform rate index
  console.log('\n--- rate-index list ---');
  const rateResp = await curl('GET', '/api/platform/interest-rate-index');
  const rateData = JSON.parse(rateResp.out);
  console.log('GET rate-index:', rateData.data?.length + ' entries');

  // Step 7: PM2 restart + persistence check
  console.log('\n=== Step 7: PM2 restart persistence ===');
  await ssh(conn, 'pm2 restart legalcoop-api 2>&1');
  console.log('PM2 restarted. Waiting 4s...');
  await new Promise(r => setTimeout(r, 4000));

  const loginResp2 = await ssh(conn, "curl -s -X POST http://127.0.0.1:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin\",\"password\":\"admin123\"}'");
  let token2 = '';
  try { token2 = JSON.parse(loginResp2.out).accessToken; } catch(e) {}
  const AUTH2 = "Authorization: Bearer " + token2;

  function curl2(method, urlPath) {
    return ssh(conn, "curl -s -X " + method + " http://127.0.0.1:3000" + urlPath + " -H 'Content-Type: application/json' -H '" + AUTH2 + "'");
  }

  const checks = [
    ['claim-items', '/api/tenant/cases/' + CASE_ID + '/claim-items'],
    ['rule-sets', '/api/tenant/cases/' + CASE_ID + '/interest-rule-sets'],
    ['events', '/api/tenant/cases/' + CASE_ID + '/interest-events'],
    ['payments', '/api/tenant/cases/' + CASE_ID + '/payment-applications'],
    ['calc-runs', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs'],
    ['rate-index', '/api/platform/interest-rate-index']
  ];

  console.log('\nAfter restart:');
  for (const [name, path] of checks) {
    const resp = await curl2('GET', path);
    try {
      const d = JSON.parse(resp.out);
      console.log(`  ${name}: ${d.data?.length} items ✓`);
    } catch(e) {
      console.log(`  ${name}: FAILED - ${resp.out.substring(0, 100)}`);
    }
  }

  // Final row counts
  const counts = await ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \"SET app.current_tenant='T-GMGEKD'; SELECT 'claim_items' as tbl, count(*) FROM tenant_app.case_claim_items WHERE case_id='CASE-MXYAU9XP' AND enabled=true UNION ALL SELECT 'rule_sets', count(*) FROM tenant_app.case_interest_rule_sets WHERE case_id='CASE-MXYAU9XP' AND enabled=true UNION ALL SELECT 'events', count(*) FROM tenant_app.case_interest_events WHERE case_id='CASE-MXYAU9XP' AND enabled=true UNION ALL SELECT 'payments', count(*) FROM tenant_app.case_payment_applications WHERE case_id='CASE-MXYAU9XP' AND enabled=true UNION ALL SELECT 'calc_runs', count(*) FROM tenant_app.case_interest_calc_runs WHERE case_id='CASE-MXYAU9XP' UNION ALL SELECT 'calc_lines', count(*) FROM tenant_app.case_interest_calc_run_lines WHERE run_id IN (SELECT id FROM tenant_app.case_interest_calc_runs WHERE case_id='CASE-MXYAU9XP') UNION ALL SELECT 'rate_index', count(*) FROM platform_app.interest_rate_index_entries\"");
  console.log('\n=== FINAL DB ROW COUNTS ===');
  console.log(counts.out);

  console.log('=== DONE ===');
  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: PASSWORD });
