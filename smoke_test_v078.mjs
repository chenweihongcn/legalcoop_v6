// V078 Smoke Test: Enhanced Execution Measures
// Tests: new columns, legal deadline engine, amount triple, expanded state machine, summary, expiring urgency

const BASE = 'https://legalcoop.cn';
const LOGIN_URL = `${BASE}/api/auth/login`;
const CREDS = { username: 'admin.liangjian', password: 'admin123' };

let TOKEN = '';
let CASE_ID = '';
let MEASURE_ID = '';
let pass = 0, fail = 0;

function assert(label, cond, detail) {
  if (cond) { console.log(`  ✅ ${label}`); pass++; }
  else { console.log(`  ❌ ${label}${detail ? ' — ' + detail : ''}`); fail++; }
}

async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` } };
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch(`${BASE}${path}`, opts);
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data };
}

async function main() {
  console.log('🔐 Login...');
  const lr = await fetch(LOGIN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(CREDS) });
  const lj = await lr.json();
  TOKEN = lj.accessToken || lj.data?.accessToken;
  assert('T00 Login', !!TOKEN);

  // Find a case
  console.log('\n📋 Finding a case...');
  const cases = await api('GET', '/api/tenant/cases?page=1&pageSize=1');
  CASE_ID = cases.data?.data?.items?.[0]?.id;
  assert('T01 Has case', !!CASE_ID, CASE_ID);

  // ── T02: Create measure with amount triple + auto deadline ──
  console.log('\n📝 T02: Create enhanced measure (FREEZE_BANK with amounts)...');
  const createRes = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures`, {
    measureType: 'FREEZE_BANK',
    targetDescription: 'V078测试 - 工行尾号5678',
    amountApplied: 500000,
    amountActual: 480000,
    amountRecovered: 0,
    appliedAt: '2026-04-14',
    rulingNo: '(2026)执保V078号',
  });
  assert('T02a Create 201', createRes.status === 201, `status=${createRes.status}`);
  MEASURE_ID = createRes.data?.data?.measureId;
  assert('T02b Has measureId', !!MEASURE_ID);
  assert('T02c LegalDeadlineDays=365', createRes.data?.data?.legalDeadlineDays === 365, `got ${createRes.data?.data?.legalDeadlineDays}`);
  assert('T02d AutoEffectiveUntil set', !!createRes.data?.data?.autoEffectiveUntil, createRes.data?.data?.autoEffectiveUntil);

  // ── T03: GET detail - verify new fields ──
  console.log('\n🔍 T03: GET detail with new fields...');
  const detail = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}`);
  assert('T03a Status 200', detail.status === 200);
  const d = detail.data?.data;
  assert('T03b amountApplied=500000', d?.amountApplied !== null && Number(d?.amountApplied) === 500000, `got ${d?.amountApplied}`);
  assert('T03c amountActual=480000', d?.amountActual !== null && Number(d?.amountActual) === 480000, `got ${d?.amountActual}`);
  assert('T03d amountRecovered=0', Number(d?.amountRecovered) === 0);
  assert('T03e legalDeadlineDays=365', d?.legalDeadlineDays === 365, `got ${d?.legalDeadlineDays}`);
  assert('T03f autoEffectiveUntil', !!d?.autoEffectiveUntil);
  assert('T03g renewalCount=0', d?.renewalCount === 0, `got ${d?.renewalCount}`);
  assert('T03h legalDeadlineConfig', d?.legalDeadlineConfig?.maxDays === 365, `got ${JSON.stringify(d?.legalDeadlineConfig)}`);
  assert('T03i childrenCount=0', d?.childrenCount === 0, `got ${d?.childrenCount}`);
  assert('T03j attachmentIds empty', Array.isArray(d?.attachmentIds), `got ${typeof d?.attachmentIds}`);
  assert('T03k allowedTransitions includes APPLIED', d?.allowedTransitions?.includes('APPLIED'));

  // ── T04: PATCH with new amount fields ──
  console.log('\n✏️ T04: PATCH amountRecovered...');
  const patchRes = await api('PATCH', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}`, {
    amountRecovered: 100000,
  });
  assert('T04a Patch 200', patchRes.status === 200);
  const after = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}`);
  assert('T04b amountRecovered=100000', Number(after.data?.data?.amountRecovered) === 100000, `got ${after.data?.data?.amountRecovered}`);

  // ── T05: State transitions - DRAFTED → APPLIED → APPROVED → EXECUTED → EFFECTIVE ──
  console.log('\n⚡ T05: Full state machine progression...');
  const t1 = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'APPLIED' });
  assert('T05a → APPLIED', t1.status === 200 && t1.data?.data?.newStatus === 'APPLIED', `${t1.status} ${JSON.stringify(t1.data?.data)}`);

  // T05b: Test REJECTED (new state)
  const t2 = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'REJECTED' });
  assert('T05b → REJECTED', t2.status === 200 && t2.data?.data?.newStatus === 'REJECTED', `${t2.status} ${JSON.stringify(t2.data?.data)}`);

  // T05c: REJECTED → APPLIED (resubmit)
  const t3 = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'APPLIED' });
  assert('T05c REJECTED → APPLIED (resubmit)', t3.status === 200, `${t3.status}`);

  // Continue to EFFECTIVE
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'APPROVED' });
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'EXECUTED' });
  const t4 = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'EFFECTIVE' });
  assert('T05d → EFFECTIVE', t4.status === 200, `${t4.status}`);

  // Verify effective_until is auto-calculated
  const eff = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}`);
  assert('T05e effective_until auto-set', !!eff.data?.data?.effectiveUntil, `got ${eff.data?.data?.effectiveUntil}`);

  // ── T06: RENEWAL_APPLIED (new state) ──
  console.log('\n🔄 T06: Renewal workflow...');
  const renewApply = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'RENEWAL_APPLIED' });
  assert('T06a → RENEWAL_APPLIED', renewApply.status === 200, `${renewApply.status} ${JSON.stringify(renewApply.data)}`);

  const renewApprove = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'EFFECTIVE' });
  assert('T06b RENEWAL → EFFECTIVE', renewApprove.status === 200);

  const afterRenew = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}`);
  assert('T06c renewalCount=1', afterRenew.data?.data?.renewalCount === 1, `got ${afterRenew.data?.data?.renewalCount}`);

  // ── T07: Renewal limit ──
  console.log('\n🚫 T07: Renewal limit check...');
  const renew2 = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'RENEWAL_APPLIED' });
  assert('T07a 2nd renewal blocked (FREEZE_BANK max=1)', renew2.status === 400 && renew2.data?.code === 'RENEWAL_LIMIT', `${renew2.status} ${renew2.data?.code}`);

  // ── T08: SUSPENDED (new state) ──
  console.log('\n⏸ T08: Suspend workflow...');
  // Move to SUSPENDED instead
  // EFFECTIVE allows SUSPENDED
  const suspend = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'SUSPENDED' });
  assert('T08a → SUSPENDED', suspend.status === 200, `${suspend.status} ${JSON.stringify(suspend.data)}`);

  const resume = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}/transition`, { status: 'EFFECTIVE' });
  assert('T08b SUSPENDED → EFFECTIVE', resume.status === 200);

  // ── T09: Measure chain (parent) ──
  console.log('\n🔗 T09: Measure chain (parent-child)...');
  const childRes = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures`, {
    measureType: 'AUCTION',
    targetDescription: 'V078子措施 - 拍卖冻结财产',
    parentMeasureId: MEASURE_ID,
    amountApplied: 300000,
  });
  assert('T09a Child measure created', childRes.status === 201);
  const parentDetail = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}`);
  assert('T09b Parent childrenCount=1', parentDetail.data?.data?.childrenCount === 1, `got ${parentDetail.data?.data?.childrenCount}`);
  const childId = childRes.data?.data?.measureId;
  const childDetail = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${childId}`);
  assert('T09c Child parentMeasureId set', childDetail.data?.data?.parentMeasureId === MEASURE_ID);
  assert('T09d AUCTION - no auto deadline', childDetail.data?.data?.legalDeadlineDays === null, `got ${childDetail.data?.data?.legalDeadlineDays}`);

  // ── T10: Summary endpoint ──
  console.log('\n📊 T10: Summary endpoint...');
  const summary = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures-summary`);
  assert('T10a Summary 200', summary.status === 200);
  const s = summary.data?.data;
  assert('T10b totalCount >= 2', s?.totalCount >= 2, `got ${s?.totalCount}`);
  assert('T10c totalApplied >= 500000', s?.totalApplied >= 500000, `got ${s?.totalApplied}`);
  assert('T10d byStatus array', Array.isArray(s?.byStatus), typeof s?.byStatus);
  assert('T10e byType array', Array.isArray(s?.byType), typeof s?.byType);

  // ── T11: Expiring endpoint with urgency ──
  console.log('\n⏰ T11: Expiring with urgency levels...');
  const expiring = await api('GET', '/api/tenant/execution-measures/expiring?days=90');
  assert('T11a Expiring 200', expiring.status === 200);
  // Verify urgencyLevel field exists on items if any
  if (expiring.data?.data?.items?.length > 0) {
    assert('T11b Has urgencyLevel', !!expiring.data.data.items[0].urgencyLevel, expiring.data.data.items[0].urgencyLevel);
    assert('T11c Has amountApplied', expiring.data.data.items[0].amountApplied !== undefined);
  } else {
    assert('T11b No expiring items (OK)', true);
    assert('T11c N/A', true);
  }

  // ── T12: FAILED → DRAFTED (new transition) ──
  console.log('\n💀 T12: FAILED → DRAFTED recovery...');
  // Move child to APPLIED then FAILED, then back to DRAFTED
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${childId}/transition`, { status: 'APPLIED' });
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${childId}/transition`, { status: 'FAILED' });
  const recover = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${childId}/transition`, { status: 'DRAFTED' });
  assert('T12a FAILED → DRAFTED', recover.status === 200, `${recover.status} ${JSON.stringify(recover.data)}`);

  // ── T13: List with new columns ──
  console.log('\n📋 T13: List includes new columns...');
  const list = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures?page=1&pageSize=50`);
  assert('T13a List 200', list.status === 200);
  const item = list.data?.data?.items?.find(i => i.measureId === MEASURE_ID);
  assert('T13b Item has amountApplied', item?.amountApplied !== undefined);
  assert('T13c Item has renewalCount', item?.renewalCount !== undefined);
  assert('T13d Item has attachmentIds', item?.attachmentIds !== undefined);

  // ── T14: PATCH attachmentIds ──
  console.log('\n📎 T14: Attachment IDs...');
  const atchRes = await api('PATCH', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}`, {
    attachmentIds: ['file-001', 'file-002'],
  });
  assert('T14a Patch attachmentIds 200', atchRes.status === 200);
  const atchDetail = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}`);
  assert('T14b attachmentIds length=2', atchDetail.data?.data?.attachmentIds?.length === 2, `got ${atchDetail.data?.data?.attachmentIds?.length}`);

  // ── Cleanup ──
  console.log('\n🧹 Cleanup...');
  await api('DELETE', `/api/tenant/cases/${CASE_ID}/execution-measures/${childId}`);
  await api('DELETE', `/api/tenant/cases/${CASE_ID}/execution-measures/${MEASURE_ID}`);

  console.log(`\n${'═'.repeat(50)}`);
  console.log(`✅ ${pass} passed  ❌ ${fail} failed  (total ${pass + fail})`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
