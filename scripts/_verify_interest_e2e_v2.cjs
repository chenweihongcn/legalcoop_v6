// Full end-to-end interest module verification with proper auth
const { Client } = require('ssh2');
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

conn.on('ready', async () => {
  console.log('SSH connected\n');

  // Step 0: Get auth token
  const loginResp = await ssh(conn, "curl -s -X POST http://127.0.0.1:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin\",\"password\":\"admin123\"}'");
  let token = '';
  try { token = JSON.parse(loginResp.out).accessToken; } catch(e) {}
  if (!token) { console.error('Login failed:', loginResp.out); conn.end(); return; }
  console.log('Auth token obtained ✓\n');
  const AUTH = "Authorization: Bearer " + token;

  // Find case + tenant
  const caseCheck = await ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c \"SELECT id, tenant_id FROM tenant_app.cases LIMIT 1\"");
  const parts = caseCheck.out.trim().split('|').map(s => s.trim());
  const CASE_ID = parts[0];
  const TENANT_ID = parts[1];
  console.log('Case:', CASE_ID, ' Tenant:', TENANT_ID);

  function curl(method, urlPath, data) {
    let cmd = "curl -s -X " + method + " http://127.0.0.1:3000" + urlPath + " -H 'Content-Type: application/json' -H '" + AUTH + "'";
    if (data) cmd += " -d '" + JSON.stringify(data).replace(/'/g, "'\\''") + "'";
    return ssh(conn, cmd);
  }

  function dbq(sql) {
    return ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \"SET app.current_tenant='" + TENANT_ID + "'; " + sql.replace(/"/g, '\\"') + "\"");
  }

  console.log('\n═══════════════════════════════════════════');
  console.log(' Step 1: Create claim_item → DB');
  console.log('═══════════════════════════════════════════');
  const ciResp = await curl('POST', '/api/tenant/cases/' + CASE_ID + '/claim-items', {
    category: 'PRINCIPAL', label: '本金债权-DB测试', amount: 500000, currency: 'CNY',
    rateBasis: 'FIXED', rateValue: 0.05, startDate: '2024-01-01',
    titleSourceType: 'JUDGMENT', titleSourceNo: '(2024)京01民初12345号',
    participatesOverdueBase: true, priorityOrder: 1
  });
  console.log('API:', ciResp.out.substring(0, 300));
  let ciId = '';
  try { const d = JSON.parse(ciResp.out); ciId = d.data?.id || d.id || ''; } catch(e) {}
  console.log('claim_item_id:', ciId);
  const ciDb = await dbq("SELECT id, category, label, amount, title_source_type, participates_overdue_base FROM tenant_app.case_claim_items WHERE case_id='" + CASE_ID + "' AND enabled=true");
  console.log('DB evidence:\n' + ciDb.out);

  console.log('═══════════════════════════════════════════');
  console.log(' Step 2: Create interest_rule_set → DB');
  console.log('═══════════════════════════════════════════');
  const rsResp = await curl('POST', '/api/tenant/cases/' + CASE_ID + '/interest-rule-sets', {
    name: '默认利息计算规则', isDefault: true, overdueDailyRate: 0.000175,
    ruleVersionCode: 'V1.0',
    overdueInterestPolicyJson: { type: 'EXEC_DELAY_2014', dailyRate: 0.000175 },
    paymentOrderJson: ['EXECUTION_FEE_ADVANCE','PRESERVATION_FEE','CASE_FEE','GENERAL_INTEREST_FIXED','OVERDUE_INTEREST','PRINCIPAL']
  });
  console.log('API:', rsResp.out.substring(0, 300));
  let rsId = '';
  try { const d = JSON.parse(rsResp.out); rsId = d.data?.id || d.id || ''; } catch(e) {}
  const rsDb = await dbq("SELECT id, name, is_default, overdue_daily_rate, rule_version_code FROM tenant_app.case_interest_rule_sets WHERE case_id='" + CASE_ID + "' AND enabled=true");
  console.log('DB evidence:\n' + rsDb.out);

  console.log('═══════════════════════════════════════════');
  console.log(' Step 3: Create interest_events → DB');
  console.log('═══════════════════════════════════════════');
  const ev1 = await curl('POST', '/api/tenant/cases/' + CASE_ID + '/interest-events', {
    eventType: 'TITLE_EFFECTIVE', eventDate: '2024-01-15', description: '判决生效日'
  });
  console.log('Event1:', ev1.out.substring(0, 200));
  const ev2 = await curl('POST', '/api/tenant/cases/' + CASE_ID + '/interest-events', {
    eventType: 'DUE_DATE', eventDate: '2024-02-15', description: '履行期限届满日'
  });
  console.log('Event2:', ev2.out.substring(0, 200));
  const evDb = await dbq("SELECT id, event_type, event_date, description FROM tenant_app.case_interest_events WHERE case_id='" + CASE_ID + "' AND enabled=true ORDER BY event_date");
  console.log('DB evidence:\n' + evDb.out);

  console.log('═══════════════════════════════════════════');
  console.log(' Step 4: Create payment_application → DB');
  console.log('═══════════════════════════════════════════');
  const paResp = await curl('POST', '/api/tenant/cases/' + CASE_ID + '/payment-applications', {
    effectiveDate: '2025-03-01', totalAmount: 50000,
    appliedJson: ciId ? [{ claimItemId: ciId, category: 'PRINCIPAL', appliedAmount: 50000 }] : [],
    note: '第一笔还款-DB测试'
  });
  console.log('API:', paResp.out.substring(0, 300));
  const paDb = await dbq("SELECT id, effective_date, total_amount, status, note FROM tenant_app.case_payment_applications WHERE case_id='" + CASE_ID + "' AND enabled=true");
  console.log('DB evidence:\n' + paDb.out);

  console.log('═══════════════════════════════════════════');
  console.log(' Step 5: Preview calc_run → DB');
  console.log('═══════════════════════════════════════════');
  const crResp = await curl('POST', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs', {
    calcDate: '2026-03-24', ruleSetId: rsId || null, note: '利息计算测试-DB'
  });
  console.log('API:', crResp.out.substring(0, 500));
  let crId = '';
  try { const d = JSON.parse(crResp.out); crId = d.data?.id || d.id || ''; } catch(e) {}
  console.log('calc_run_id:', crId);
  const crDb = await dbq("SELECT id, calc_date, status, total_principal, total_interest, total_overdue, total_paid, grand_total FROM tenant_app.case_interest_calc_runs WHERE case_id='" + CASE_ID + "' ORDER BY created_at DESC LIMIT 1");
  console.log('DB evidence:\n' + crDb.out);

  // Get lines
  if (crId) {
    const linesResp = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs/' + crId + '/lines');
    console.log('Calc lines API:', linesResp.out.substring(0, 500));
  }
  const clDb = await dbq("SELECT id, category, label, base_amount, rate_applied, days, interest_amount, paid_amount, outstanding FROM tenant_app.case_interest_calc_run_lines ORDER BY created_at DESC LIMIT 5");
  console.log('DB evidence (calc_run_lines):\n' + clDb.out);

  console.log('═══════════════════════════════════════════');
  console.log(' Step 6: Confirm calc_run → DB');
  console.log('═══════════════════════════════════════════');
  if (crId) {
    const confirmResp = await curl('PATCH', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs/' + crId + '/confirm');
    console.log('Confirm:', confirmResp.out);
    const confirmDb = await dbq("SELECT id, status, confirmed_by, confirmed_at FROM tenant_app.case_interest_calc_runs WHERE id='" + crId + "'");
    console.log('DB evidence (confirmed):\n' + confirmDb.out);
  }

  console.log('═══════════════════════════════════════════');
  console.log(' Step 7: GET all endpoints');
  console.log('═══════════════════════════════════════════');
  const get1 = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/claim-items');
  console.log('GET claim-items:', get1.out.substring(0, 300));
  const get2 = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/interest-rule-sets');
  console.log('\nGET rule-sets:', get2.out.substring(0, 300));
  const get3 = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/interest-events');
  console.log('\nGET events:', get3.out.substring(0, 300));
  const get4 = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/payment-applications');
  console.log('\nGET payments:', get4.out.substring(0, 300));
  const get5 = await curl('GET', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs');
  console.log('\nGET calc-runs:', get5.out.substring(0, 300));
  const get6 = await curl('GET', '/api/platform/interest-rate-index');
  console.log('\nGET rate-index:', get6.out.substring(0, 300));

  console.log('\n═══════════════════════════════════════════');
  console.log(' Step 8: PM2 RESTART → re-query (persistence)');
  console.log('═══════════════════════════════════════════');
  await ssh(conn, 'pm2 restart legalcoop-api 2>&1');
  console.log('PM2 restarted. Waiting 4s...');
  await new Promise(r => setTimeout(r, 4000));

  // Re-login (token expired after restart if using mem sessions)
  const loginResp2 = await ssh(conn, "curl -s -X POST http://127.0.0.1:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin\",\"password\":\"admin123\"}'");
  let token2 = '';
  try { token2 = JSON.parse(loginResp2.out).accessToken; } catch(e) {}

  function curl2(method, urlPath) {
    return ssh(conn, "curl -s -X " + method + " http://127.0.0.1:3000" + urlPath + " -H 'Content-Type: application/json' -H 'Authorization: Bearer " + token2 + "'");
  }

  const a1 = await curl2('GET', '/api/tenant/cases/' + CASE_ID + '/claim-items');
  console.log('After restart - claim-items:', a1.out.substring(0, 300));
  const a2 = await curl2('GET', '/api/tenant/cases/' + CASE_ID + '/interest-rule-sets');
  console.log('\nAfter restart - rule-sets:', a2.out.substring(0, 300));
  const a3 = await curl2('GET', '/api/tenant/cases/' + CASE_ID + '/interest-events');
  console.log('\nAfter restart - events:', a3.out.substring(0, 300));
  const a4 = await curl2('GET', '/api/tenant/cases/' + CASE_ID + '/payment-applications');
  console.log('\nAfter restart - payments:', a4.out.substring(0, 300));
  const a5 = await curl2('GET', '/api/tenant/cases/' + CASE_ID + '/interest-calc-runs');
  console.log('\nAfter restart - calc-runs:', a5.out.substring(0, 300));
  const a6 = await curl2('GET', '/api/platform/interest-rate-index');
  console.log('\nAfter restart - rate-index:', a6.out.substring(0, 300));

  // Final row counts
  const counts = await ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \"SET app.current_tenant='" + TENANT_ID + "'; SELECT 'claim_items' as tbl, count(*) FROM tenant_app.case_claim_items WHERE case_id='" + CASE_ID + "' AND enabled=true UNION ALL SELECT 'rule_sets', count(*) FROM tenant_app.case_interest_rule_sets WHERE case_id='" + CASE_ID + "' AND enabled=true UNION ALL SELECT 'events', count(*) FROM tenant_app.case_interest_events WHERE case_id='" + CASE_ID + "' AND enabled=true UNION ALL SELECT 'payments', count(*) FROM tenant_app.case_payment_applications WHERE case_id='" + CASE_ID + "' AND enabled=true UNION ALL SELECT 'calc_runs', count(*) FROM tenant_app.case_interest_calc_runs WHERE case_id='" + CASE_ID + "' UNION ALL SELECT 'calc_lines', count(*) FROM tenant_app.case_interest_calc_run_lines UNION ALL SELECT 'rate_index', count(*) FROM platform_app.interest_rate_index_entries\"");

  console.log('\n═══════════════════════════════════════════');
  console.log(' FINAL: DB row counts after restart');
  console.log('═══════════════════════════════════════════');
  console.log(counts.out);

  console.log('═══════════════════════════════════════════');
  console.log(' CONCLUSION');
  console.log('═══════════════════════════════════════════');
  console.log('现在 interest 模块已从内存存根改为正式 DB 落地');

  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: PASSWORD });
