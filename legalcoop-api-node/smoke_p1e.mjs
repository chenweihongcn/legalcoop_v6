// P1-E Smoke Test: 日程聚合 Calendar Events
const BASE = 'https://legalcoop.cn';
const TENANT_SLUG = 'liangjian';
let TOKEN = '';
let CASE_ID = '';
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

// 2. Cross-case calendar-events (no filters)
console.log('\n[2] GET /api/tenant/calendar-events (cross-case)');
{
  const { status, data } = await api('GET', '/api/tenant/calendar-events');
  if (status === 200 && data.code === 'OK' && data.data?.kpi) {
    const k = data.data.kpi;
    ok(`Cross-case OK — ${data.data.total} items, overdue=${k.overdueCount} today=${k.todayCount} week=${k.weekCount}`);
  } else { fa('Cross-case calendar', data); }
}

// 3. Cross-case with date range
console.log('\n[3] GET calendar-events with date range');
{
  const start = new Date(Date.now() - 30*86400000).toISOString().slice(0,10);
  const end = new Date(Date.now() + 90*86400000).toISOString().slice(0,10);
  const { status, data } = await api('GET', `/api/tenant/calendar-events?startDate=${start}&endDate=${end}`);
  if (status === 200 && data.code === 'OK') {
    ok(`Date range OK — ${data.data.total} items in ${start}~${end}`);
  } else { fa('Date range', data); }
}

// 4. Cross-case with type filter
console.log('\n[4] GET calendar-events type=TASK');
{
  const { status, data } = await api('GET', '/api/tenant/calendar-events?type=TASK');
  if (status === 200 && data.code === 'OK') {
    const allTask = (data.data.items || []).every(i => i.eventType === 'TASK');
    if (data.data.items.length === 0 || allTask) {
      ok(`Type filter OK — ${data.data.total} TASK items`);
    } else { fa('Type filter returned non-TASK items'); }
  } else { fa('Type filter', data); }
}

// 5. Cross-case with status filter
console.log('\n[5] GET calendar-events status=OVERDUE');
{
  const start = new Date(Date.now() - 365*86400000).toISOString().slice(0,10);
  const end = new Date(Date.now() + 1*86400000).toISOString().slice(0,10);
  const { status, data } = await api('GET', `/api/tenant/calendar-events?startDate=${start}&endDate=${end}&status=OVERDUE`);
  if (status === 200 && data.code === 'OK') {
    const allOverdue = (data.data.items || []).every(i => i.eventStatus === 'OVERDUE');
    if (data.data.items.length === 0 || allOverdue) {
      ok(`Status filter OK — ${data.data.total} OVERDUE items`);
    } else { fa('Status filter returned non-OVERDUE items'); }
  } else { fa('Status filter', data); }
}

// 6. Case-level calendar-events
console.log('\n[6] GET /api/tenant/cases/:id/calendar-events');
{
  const { status, data } = await api('GET', `/api/tenant/cases/${CASE_ID}/calendar-events`);
  if (status === 200 && data.code === 'OK' && data.data?.kpi !== undefined) {
    const allSameCase = (data.data.items || []).every(i => i.caseId === CASE_ID);
    if (data.data.items.length === 0 || allSameCase) {
      ok(`Case-level OK — ${data.data.total} items for ${CASE_ID}`);
    } else { fa('Case-level returned other case items'); }
  } else { fa('Case-level calendar', data); }
}

// 7. Case-level with type filter
console.log('\n[7] Case-level type=FOLLOW_UP');
{
  const { status, data } = await api('GET', `/api/tenant/cases/${CASE_ID}/calendar-events?type=FOLLOW_UP`);
  if (status === 200 && data.code === 'OK') {
    ok(`Case+type filter OK — ${data.data.total} FOLLOW_UP items`);
  } else { fa('Case+type filter', data); }
}

// 8. Invalid case
console.log('\n[8] Case-level 404 for invalid case');
{
  const { status, data } = await api('GET', '/api/tenant/cases/INVALID-XXXX/calendar-events');
  if (status === 404 && data.code === 'NOT_FOUND') {
    ok('Invalid case returns 404');
  } else { fa('Invalid case', data); }
}

// 9. KPI structure validation
console.log('\n[9] KPI fields validation');
{
  const { data } = await api('GET', '/api/tenant/calendar-events');
  const k = data.data?.kpi;
  if (k && typeof k.todayCount === 'number' && typeof k.weekCount === 'number' && typeof k.overdueCount === 'number') {
    ok('KPI structure valid (todayCount, weekCount, overdueCount)');
  } else { fa('KPI structure', k); }
}

// 10. Item field structure
console.log('\n[10] Item field structure');
{
  const start = new Date(Date.now() - 180*86400000).toISOString().slice(0,10);
  const end = new Date(Date.now() + 180*86400000).toISOString().slice(0,10);
  const { data } = await api('GET', `/api/tenant/calendar-events?startDate=${start}&endDate=${end}`);
  const items = data.data?.items || [];
  if (items.length > 0) {
    const it = items[0];
    const hasFields = it.eventType && it.sourceId && it.caseId && it.dueAt && it.eventStatus;
    if (hasFields) {
      ok(`Item fields OK — eventType=${it.eventType} eventStatus=${it.eventStatus} title=${(it.title||'').substring(0,30)}`);
    } else { fa('Missing item fields', it); }
  } else {
    ok('No items to validate (empty is OK)');
  }
}

// 11. Create a collab with next_date, verify it appears in calendar
console.log('\n[11] Create collab with nextDate → appears in calendar');
let testCollabId = '';
{
  const nextDate = new Date(Date.now() + 3*86400000).toISOString().slice(0,10);
  const { status, data } = await api('POST', `/api/tenant/cases/${CASE_ID}/collaborations`, {
    category: 'JUDGE', title: 'P1-E 日程测试', content: '测试日程聚合',
    resultStatus: 'FOLLOW_UP', nextDate
  });
  testCollabId = data.data?.collabId;
  if (status === 200 && testCollabId) {
    // Now check calendar
    const { data: cal } = await api('GET', `/api/tenant/cases/${CASE_ID}/calendar-events?startDate=${nextDate}&endDate=${nextDate}`);
    const found = (cal.data?.items || []).find(i => i.sourceId === testCollabId && i.eventType === 'COLLAB_NEXT');
    if (found) {
      ok(`Collab ${testCollabId} appears in calendar as COLLAB_NEXT`);
    } else { fa('Collab not found in calendar', cal.data?.items?.length); }
  } else { fa('Create collab', data); }
}

// 12. Cleanup
console.log('\n[12] Cleanup');
{
  if (testCollabId) {
    const { status } = await api('DELETE', `/api/tenant/cases/${CASE_ID}/collaborations/${testCollabId}`);
    if (status === 200) { ok('Cleaned test collab'); }
    else { fa('Cleanup failed'); }
  } else { ok('No cleanup needed'); }
}

console.log(`\n${'═'.repeat(40)}`);
console.log(`P1-E Smoke: ${passed} passed, ${failed} failed`);
if (failed > 0) { process.exit(1); }
