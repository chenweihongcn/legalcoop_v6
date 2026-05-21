// P1-D Smoke Test: 客户门户协作动态同步
import { NodeSSH } from 'node-ssh';

const BASE = 'https://legalcoop.cn';
const TENANT_SLUG = 'liangjian';
let TOKEN = '';
let CASE_ID = '';
let COLLAB_ID = '';
let passed = 0, failed = 0;

function ok(t) { passed++; console.log(`  ✅ ${t}`); }
function fa(t, d) { failed++; console.log(`  ❌ ${t}`, d || ''); }

async function api(method, path, body) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${TOKEN}` },
  };
  if (body) { opts.body = JSON.stringify(body); }
  const res = await fetch(`${BASE}${path}`, opts);
  const data = await res.json();
  return { status: res.status, data };
}

// Login
async function login() {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: `admin.${TENANT_SLUG}`, password: 'admin123' })
  });
  const d = await r.json();
  TOKEN = d.accessToken || d.data?.accessToken;
  if (TOKEN) { ok('Login OK'); }
  else { fa('Login', d); process.exit(1); }
}

await login();

// 1. Get a case
console.log('\n[1] GET cases');
{
  const { data } = await api('GET', '/api/tenant/cases?pageNo=1&pageSize=5');
  const items = data.data?.items || data.data || [];
  CASE_ID = items[0]?.id || items[0]?.caseId;
  if (CASE_ID) { ok(`Got case ${CASE_ID}`); }
  else { fa('No cases', data); process.exit(1); }
}

// 2. Create collab with clientVisible=true
console.log('\n[2] CREATE collab with clientVisible=true');
{
  const { status, data } = await api('POST', `/api/tenant/cases/${CASE_ID}/collaborations`, {
    category: 'JUDGE', title: 'P1-D smoke test 沟通', content: '测试内容',
    resultStatus: 'COMPLETED', clientVisible: true, clientSummary: '律师已与法官就执行方案进行沟通'
  });
  COLLAB_ID = data.data?.collabId;
  if (status === 200 && COLLAB_ID) { ok(`Created collab ${COLLAB_ID} with clientVisible`); }
  else { fa('Create collab', data); }
}

// 3. List collabs and verify clientVisible returned
console.log('\n[3] LIST collabs verify clientVisible');
{
  const { data } = await api('GET', `/api/tenant/cases/${CASE_ID}/collaborations`);
  const items = data.data || [];
  const target = items.find(i => i.collabId === COLLAB_ID);
  if (target && target.clientVisible === true && target.clientSummary === '律师已与法官就执行方案进行沟通') {
    ok('clientVisible + clientSummary in list response');
  } else { fa('clientVisible mismatch', target); }
}

// 4. Update collab clientSummary
console.log('\n[4] PATCH update clientSummary');
{
  const { status, data } = await api('PATCH', `/api/tenant/cases/${CASE_ID}/collaborations/${COLLAB_ID}`, {
    clientSummary: '法官已同意分期执行方案'
  });
  if (status === 200 && data.data?.updated) { ok('PATCH clientSummary OK'); }
  else { fa('PATCH failed', data); }
}

// 5. Toggle clientVisible off
console.log('\n[5] PATCH clientVisible=false');
{
  const { status, data } = await api('PATCH', `/api/tenant/cases/${CASE_ID}/collaborations/${COLLAB_ID}`, {
    clientVisible: false
  });
  if (status === 200) { ok('Set clientVisible=false'); }
  else { fa('PATCH visible off', data); }
}

// 6. Create another collab NOT client visible (default)
console.log('\n[6] CREATE collab default (not visible)');
{
  const { status, data } = await api('POST', `/api/tenant/cases/${CASE_ID}/collaborations`, {
    category: 'AGENCY', title: 'P1-D 不可见记录', content: '内部备忘',
    resultStatus: 'COMPLETED'
  });
  if (status === 200 && data.data?.collabId) { ok('Created non-visible collab'); }
  else { fa('Create non-visible', data); }
}

// 7. Set first collab back to visible for client portal test
console.log('\n[7] PATCH clientVisible=true again');
{
  const { status } = await api('PATCH', `/api/tenant/cases/${CASE_ID}/collaborations/${COLLAB_ID}`, {
    clientVisible: true
  });
  if (status === 200) { ok('Re-enabled clientVisible'); }
  else { fa('Re-enable failed'); }
}

// 8-12. Client Portal API tests (these may 401/404 if no client_user_id binding, that's expected)
console.log('\n[8-12] Client Portal APIs (structural test)');

// 8. GET /api/client/cases (should return 200 even if empty for tenant user)
{
  const { status, data } = await api('GET', '/api/client/cases');
  if (status === 200 && data.code === 'OK') { ok('Client cases list endpoint works'); }
  else { fa('Client cases list', data); }
}

// 9. Verify DB columns exist via SSH 
console.log('\n[9] Verify DB columns');
{
  const ssh = new NodeSSH();
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  const r = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_collaborations' AND column_name IN ('client_visible','client_summary') ORDER BY column_name;"`);
  ssh.dispose();
  const cols = r.stdout.match(/client_visible|client_summary/g) || [];
  if (cols.length >= 2) { ok('DB columns client_visible + client_summary exist'); }
  else { fa('Missing columns', r.stdout); }
}

// 10. Verify the collab record has correct values via SSH
console.log('\n[10] Verify collab data in DB');
{
  const ssh = new NodeSSH();
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  const r = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "SELECT client_visible, client_summary FROM tenant_app.case_collaborations WHERE id='${COLLAB_ID}';"`);
  ssh.dispose();
  if (r.stdout.includes('t') && r.stdout.includes('分期执行')) {
    ok('DB record clientVisible=true + updated summary');
  } else { fa('DB record mismatch', r.stdout); }
}

// 11. Cleanup: delete test collabs
console.log('\n[11] Cleanup');
{
  const { data } = await api('GET', `/api/tenant/cases/${CASE_ID}/collaborations`);
  const items = (data.data || []).filter(i => i.title?.includes('P1-D'));
  let cleaned = 0;
  for (const it of items) {
    const { status } = await api('DELETE', `/api/tenant/cases/${CASE_ID}/collaborations/${it.collabId}`);
    if (status === 200) { cleaned++; }
  }
  ok(`Cleaned ${cleaned} test records`);
}

console.log(`\n${'═'.repeat(40)}`);
console.log(`P1-D Smoke: ${passed} passed, ${failed} failed`);
if (failed > 0) { process.exit(1); }
