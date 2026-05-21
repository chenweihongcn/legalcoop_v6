// V078-P2 Smoke Test: Transition reasons, renewal history, children, enhanced state machine
const BASE = 'https://legalcoop.cn';
const CREDS = { username: 'admin.liangjian', password: 'admin123' };
let TOKEN = '', CASE_ID = '', M1 = '', M2 = '';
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
  const lr = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(CREDS) });
  const lj = await lr.json();
  TOKEN = lj.accessToken || lj.data?.accessToken;
  assert('T00 Login', !!TOKEN);

  const cases = await api('GET', '/api/tenant/cases?page=1&pageSize=1');
  CASE_ID = cases.data?.data?.items?.[0]?.id;
  assert('T01 Has case', !!CASE_ID);

  // ── Create parent measure (FREEZE_BANK) ──
  console.log('\n📝 Create parent FREEZE_BANK...');
  const cr1 = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures`, {
    measureType: 'FREEZE_BANK', targetDescription: 'P2测试-工行冻结', amountApplied: 500000, appliedAt: '2026-04-14',
  });
  assert('T02a Create parent 201', cr1.status === 201);
  M1 = cr1.data?.data?.measureId;

  // ── Create child measure ──
  console.log('\n🔗 Create child AUCTION...');
  const cr2 = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures`, {
    measureType: 'AUCTION', targetDescription: 'P2测试-拍卖冻结财产', parentMeasureId: M1, amountApplied: 300000,
  });
  assert('T03a Create child 201', cr2.status === 201);
  M2 = cr2.data?.data?.measureId;

  // ── T04: Verify children in detail ──
  console.log('\n🔍 T04: Detail returns children list...');
  const d = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  assert('T04a children array', Array.isArray(d.data?.data?.children), typeof d.data?.data?.children);
  assert('T04b children length=1', d.data?.data?.children?.length === 1, `got ${d.data?.data?.children?.length}`);
  assert('T04c child measureType=AUCTION', d.data?.data?.children?.[0]?.measureType === 'AUCTION');

  // ── T05: Transition with reason (REJECTED) ──
  console.log('\n⛔ T05: Rejection with reason...');
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'APPLIED' });
  const rej = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'REJECTED', reason: '材料不齐全，请补充裁定书' });
  assert('T05a Transition 200', rej.status === 200);
  const rejDetail = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  const reasons = rejDetail.data?.data?.detailJson?.transitionReasons;
  assert('T05b transitionReasons exists', Array.isArray(reasons));
  assert('T05c Has rejection reason', reasons?.some(r => r.to === 'REJECTED' && r.reason.includes('材料不齐全')));
  assert('T05d Current status=REJECTED', rejDetail.data?.data?.status === 'REJECTED');

  // ── T06: Resubmit (REJECTED→APPLIED) with reason ──
  console.log('\n🔄 T06: Resubmit after rejection...');
  const resub = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'APPLIED', reason: '已补充材料重新申请' });
  assert('T06a Resubmit 200', resub.status === 200);

  // ── T07: Full path to EFFECTIVE ──
  console.log('\n⚡ T07: Progress to EFFECTIVE...');
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'APPROVED' });
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'EXECUTED' });
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'EFFECTIVE' });

  // ── T08: SUSPENDED with reason ──
  console.log('\n⏸ T08: Suspend with reason...');
  const sus = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'SUSPENDED', reason: '被执行人提出执行异议' });
  assert('T08a Suspend 200', sus.status === 200);
  const susDetail = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  const susReasons = susDetail.data?.data?.detailJson?.transitionReasons;
  assert('T08b Has suspend reason', susReasons?.some(r => r.to === 'SUSPENDED' && r.reason.includes('异议')));
  
  // Resume
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'EFFECTIVE', reason: '异议审查完毕恢复执行' });

  // ── T09: RENEWAL_APPLIED with reason ──
  console.log('\n🔄 T09: Renewal application...');
  const renApp = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'RENEWAL_APPLIED', reason: '续冻申请：账户仍有未执行款项' });
  assert('T09a RenewalApplied 200', renApp.status === 200);
  const renDetail = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  const renReasons = renDetail.data?.data?.detailJson?.transitionReasons;
  assert('T09b Has renewal reason', renReasons?.some(r => r.to === 'RENEWAL_APPLIED' && r.reason.includes('续冻')));

  // ── T10: Confirm renewal with custom days ──
  console.log('\n✅ T10: Confirm renewal with days...');
  const renConfirm = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'EFFECTIVE', renewalDays: 365, reason: '续期365天已批准' });
  assert('T10a Renewal confirm 200', renConfirm.status === 200);
  const afterRenew = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  assert('T10b renewalCount=1', afterRenew.data?.data?.renewalCount === 1, `got ${afterRenew.data?.data?.renewalCount}`);
  const renewHist = afterRenew.data?.data?.detailJson?.renewalHistory;
  assert('T10c renewalHistory exists', Array.isArray(renewHist) && renewHist.length > 0);
  assert('T10d renewalHistory has renewalDays=365', renewHist?.[0]?.renewalDays === 365, `got ${renewHist?.[0]?.renewalDays}`);
  assert('T10e Has renewal confirm reason', afterRenew.data?.data?.detailJson?.transitionReasons?.some(r => r.to === 'EFFECTIVE' && r.reason.includes('续期365天')));

  // ── T11: All transition reasons accumulated ──
  console.log('\n📋 T11: Full transition history...');
  const allReasons = afterRenew.data?.data?.detailJson?.transitionReasons;
  assert('T11a Multiple reasons logged', allReasons?.length >= 5, `got ${allReasons?.length}`);
  const transitions = allReasons?.map(r => `${r.from}→${r.to}`);
  console.log(`    Transitions: ${transitions?.join(', ')}`);

  // ── T12: Summary still works ──
  console.log('\n📊 T12: Summary...');
  const summary = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures-summary`);
  assert('T12a Summary 200', summary.status === 200);
  assert('T12b totalCount >= 2', summary.data?.data?.totalCount >= 2);

  // ── Cleanup ──
  console.log('\n🧹 Cleanup...');
  await api('DELETE', `/api/tenant/cases/${CASE_ID}/execution-measures/${M2}`);
  await api('DELETE', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);

  console.log(`\n${'═'.repeat(50)}`);
  console.log(`✅ ${pass} passed  ❌ ${fail} failed  (total ${pass + fail})`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
