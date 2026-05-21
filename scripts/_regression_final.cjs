/**
 * Final regression: tests interest module + all non-interest DB-backed handlers
 * After pool cleanup (no more per-request Pool, all env-var config)
 */
const http = require('http');

const BASE = 'http://120.26.150.161:3000';
const CASE_ID = 'CASE-MXYAU9XP';
let TOKEN = '';
let passed = 0, failed = 0;

function req(method, path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(BASE + path);
    const opts = { hostname: url.hostname, port: url.port, path: url.pathname + url.search, method, headers: { 'Content-Type': 'application/json' } };
    if (TOKEN) opts.headers['Authorization'] = `Bearer ${TOKEN}`;
    const r = http.request(opts, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(d) }); }
        catch { resolve({ status: res.statusCode, data: d }); }
      });
    });
    r.on('error', reject);
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
}

function check(label, ok, detail) {
  if (ok) { passed++; console.log(`  ✅ ${label}`); }
  else { failed++; console.log(`  ❌ ${label} — ${detail || 'FAILED'}`); }
}

// Helper: extract data from {code:"OK", data: ...} wrapper
function d(resp) { return resp.data?.data ?? resp.data; }

async function run() {
  // 1. Auth
  console.log('\n=== 1. AUTH ===');
  const auth = await req('POST', '/api/auth/login', { username: 'admin', password: 'admin123' });
  check('Login', auth.status === 200 && auth.data.accessToken, `status=${auth.status}`);
  TOKEN = auth.data.accessToken;

  // 2. Interest module (previously verified, quick sanity)
  console.log('\n=== 2. INTEREST MODULE ===');
  const ci = await req('GET', `/api/tenant/cases/${CASE_ID}/claim-items`);
  check('claim-items GET', ci.status === 200, `status=${ci.status}`);
  const rs = await req('GET', `/api/tenant/cases/${CASE_ID}/interest-rule-sets`);
  check('rule-sets GET', rs.status === 200, `status=${rs.status}`);
  const ev = await req('GET', `/api/tenant/cases/${CASE_ID}/interest-events`);
  check('events GET', ev.status === 200, `status=${ev.status}`);
  const ri = await req('GET', `/api/platform/interest-rate-index?indexCode=LPR_1Y`);
  check('rate-index GET', ri.status === 200, `status=${ri.status}`);

  // 3. Non-interest DB handlers (the 13 that were fixed)
  console.log('\n=== 3. NON-INTEREST HANDLERS ===');
  
  // archive-readiness
  const ar = await req('GET', `/api/tenant/cases/${CASE_ID}/archive-readiness`);
  check('archive-readiness', ar.status === 200 && d(ar).checklist, `status=${ar.status}`);

  // retrospective GET
  const retro = await req('GET', `/api/tenant/cases/${CASE_ID}/retrospective`);
  check('retrospective GET', retro.status === 200, `status=${retro.status}`);

  // retrospective POST
  const retroPost = await req('POST', `/api/tenant/cases/${CASE_ID}/retrospective`, { rating: 4, outcome: '回收成功', successTags: ['速度快'], improvementTags: ['文书规范'], followupItems: [], typicalIssues: '' });
  check('retrospective POST', retroPost.status === 200 && d(retroPost).saved, `status=${retroPost.status}`);

  // extract-playbook
  const ep = await req('GET', `/api/tenant/cases/${CASE_ID}/extract-playbook`);
  check('extract-playbook', ep.status === 200 && d(ep).title, `status=${ep.status}`);

  // playbooks list
  const pbl = await req('GET', '/api/tenant/playbooks');
  check('playbooks GET', pbl.status === 200 && Array.isArray(d(pbl)), `status=${pbl.status}`);

  // playbooks POST
  const pbp = await req('POST', '/api/tenant/playbooks', { title: 'E2E测试打法', sourceCaseIds: [CASE_ID] });
  check('playbooks POST', pbp.status === 200 && d(pbp).id, `status=${pbp.status}`);

  // playbooks/:id GET
  if (d(pbp)?.id) {
    const pbg = await req('GET', `/api/tenant/playbooks/${d(pbp).id}`);
    check('playbooks/:id GET', pbg.status === 200 && d(pbg).title, `status=${pbg.status}`);
    // cleanup
    await req('DELETE', `/api/tenant/playbooks/${d(pbp).id}`);
  }

  // funds/summary
  const fs = await req('GET', `/api/tenant/cases/${CASE_ID}/funds/summary`);
  check('funds/summary', fs.status === 200 && 'totalReceived' in d(fs), `status=${fs.status}`);

  // fund-transactions GET
  const ftg = await req('GET', `/api/tenant/cases/${CASE_ID}/fund-transactions`);
  check('fund-transactions GET', ftg.status === 200, `status=${ftg.status}`);

  // fund-transactions POST
  const ftp = await req('POST', `/api/tenant/cases/${CASE_ID}/fund-transactions`, { type: 'court_transfer', amount: 100, note: 'E2E测试' });
  check('fund-transactions POST', ftp.status === 200 && d(ftp).transactionId, `status=${ftp.status}`);

  // fund-allocations GET
  const fag = await req('GET', `/api/tenant/cases/${CASE_ID}/fund-allocations`);
  check('fund-allocations GET', fag.status === 200, `status=${fag.status}`);

  // fund-allocations POST
  const fap = await req('POST', `/api/tenant/cases/${CASE_ID}/fund-allocations`, { allocationType: 'to_applicant', amount: 50, receiverName: 'E2E测试' });
  check('fund-allocations POST', fap.status === 200 && d(fap).allocationId, `status=${fap.status}`);

  // tasks GET
  const tg = await req('GET', `/api/tenant/cases/${CASE_ID}/tasks`);
  check('tasks GET', tg.status === 200, `status=${tg.status}`);

  // tasks POST
  const tp = await req('POST', `/api/tenant/cases/${CASE_ID}/tasks`, { title: 'E2E测试任务', taskType: 'follow_up' });
  check('tasks POST', tp.status === 200 && d(tp).taskId, `status=${tp.status}`);

  // tasks/:id PATCH
  if (d(tp)?.taskId) {
    const tu = await req('PATCH', `/api/tenant/cases/${CASE_ID}/tasks/${d(tp).taskId}`, { status: 'DONE' });
    check('tasks PATCH', tu.status === 200, `status=${tu.status}`);
  }

  // alerts GET
  const alg = await req('GET', `/api/tenant/cases/${CASE_ID}/alerts`);
  check('alerts GET', alg.status === 200, `status=${alg.status}`);

  // alerts POST
  const alp = await req('POST', `/api/tenant/cases/${CASE_ID}/alerts`, { alertType: 'deadline', severity: 'HIGH', title: 'E2E测试预警' });
  check('alerts POST', alp.status === 200 && d(alp).alertId, `status=${alp.status}`);

  // alerts/:id PATCH (dismiss)
  if (d(alp)?.alertId) {
    const ald = await req('PATCH', `/api/tenant/cases/${CASE_ID}/alerts/${d(alp).alertId}`, { status: 'DISMISSED' });
    check('alerts PATCH dismiss', ald.status === 200, `status=${ald.status}`);
  }

  // milestones POST
  const ml = await req('POST', `/api/tenant/cases/${CASE_ID}/milestones`, { title: 'E2E里程碑', category: 'TEST' });
  check('milestones POST', ml.status === 200 && d(ml).milestoneId, `status=${ml.status}`);

  // 4. Actor check — verify no hardcoded "admin" in created_by
  console.log('\n=== 4. ACTOR CHECK ===');
  // Re-read the fund-transaction we just created
  const ftCheck = await req('GET', `/api/tenant/cases/${CASE_ID}/fund-transactions`);
  if (d(ftCheck)?.length) {
    const latest = d(ftCheck).find(t => t.note === 'E2E测试');
    if (latest) {
      check('fund-tx created_by != admin', latest.createdBy !== 'admin', `got: ${latest.createdBy}`);
      check('fund-tx created_by = 管理员', latest.createdBy === '管理员', `got: ${latest.createdBy}`);
    }
  }
  // Check task
  const tCheck = await req('GET', `/api/tenant/cases/${CASE_ID}/tasks`);
  if (d(tCheck)?.length) {
    const latestTask = d(tCheck).find(t => t.title === 'E2E测试任务');
    if (latestTask) {
      check('task created_by != admin', latestTask.createdBy !== 'admin', `got: ${latestTask.createdBy}`);
    }
  }

  // 5. Summary
  console.log(`\n═══════════════════════════════`);
  console.log(`PASSED: ${passed}  FAILED: ${failed}`);
  console.log(`═══════════════════════════════`);
  if (failed === 0) console.log('🟢 ALL GREEN — 可以终签');
  else console.log('🔴 有失败 — 不可终签');
}

run().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
