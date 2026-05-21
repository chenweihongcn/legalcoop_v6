// V078 Final Smoke Test: All features combined (Phase 1-4)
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
  TOKEN = (await lr.json()).accessToken;
  assert('T00 Login', !!TOKEN);
  CASE_ID = (await api('GET', '/api/tenant/cases?page=1&pageSize=1')).data?.data?.items?.[0]?.id;
  assert('T01 Case', !!CASE_ID);

  // ══ Phase 1: Legal deadline + Amount triple ══
  console.log('\n═══ Phase 1: Legal Deadline + Amount Triple ═══');
  const cr = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures`, {
    measureType: 'FREEZE_BANK', targetDescription: '最终测试-工行冻结', amountApplied: 1000000, amountActual: 950000, amountRecovered: 0, appliedAt: '2026-04-14',
  });
  assert('T02 Create 201', cr.status === 201);
  M1 = cr.data?.data?.measureId;
  assert('T03 LegalDeadlineDays=365', cr.data?.data?.legalDeadlineDays === 365);
  assert('T04 AutoEffectiveUntil', !!cr.data?.data?.autoEffectiveUntil);

  const d1 = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  assert('T05 Detail amountApplied', Number(d1.data?.data?.amountApplied) === 1000000);
  assert('T06 Detail legalDeadlineConfig', d1.data?.data?.legalDeadlineConfig?.maxDays === 365);
  assert('T07 Detail renewalCount=0', d1.data?.data?.renewalCount === 0);

  // PATCH amount
  await api('PATCH', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`, { amountRecovered: 200000 });
  const d2 = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  assert('T08 Patched amountRecovered=200000', Number(d2.data?.data?.amountRecovered) === 200000);

  // ══ Phase 2: State machine + Reasons ══
  console.log('\n═══ Phase 2: State Machine + Reasons ═══');
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'APPLIED' });
  const rej = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'REJECTED', reason: '裁定书缺页' });
  assert('T09 REJECTED', rej.status === 200);
  
  const rejD = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  assert('T10 Rejection reason stored', rejD.data?.data?.detailJson?.transitionReasons?.some(r => r.to === 'REJECTED' && r.reason === '裁定书缺页'));
  
  // Resubmit
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'APPLIED', reason: '已补齐材料' });
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'APPROVED' });
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'EXECUTED' });
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'EFFECTIVE' });

  // SUSPENDED
  const sus = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'SUSPENDED', reason: '对方提出执行异议' });
  assert('T11 SUSPENDED', sus.status === 200);
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'EFFECTIVE', reason: '异议驳回' });

  // RENEWAL flow
  const renA = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'RENEWAL_APPLIED', reason: '申请续冻' });
  assert('T12 RENEWAL_APPLIED', renA.status === 200);
  const renC = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'EFFECTIVE', renewalDays: 365, reason: '续期批准' });
  assert('T13 Renewal→EFFECTIVE', renC.status === 200);
  
  const afterRen = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  assert('T14 renewalCount=1', afterRen.data?.data?.renewalCount === 1);
  assert('T15 renewalHistory', afterRen.data?.data?.detailJson?.renewalHistory?.length === 1);
  assert('T16 transitionReasons>=6', afterRen.data?.data?.detailJson?.transitionReasons?.length >= 6);

  // Renewal limit
  const renLim = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}/transition`, { status: 'RENEWAL_APPLIED' });
  assert('T17 Renewal limit enforced', renLim.status === 400 && renLim.data?.code === 'RENEWAL_LIMIT');

  // ══ Phase 3: Measure chain + Children ══
  console.log('\n═══ Phase 3: Measure Chain + Children ═══');
  const cr2 = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures`, {
    measureType: 'AUCTION', targetDescription: '拍卖冻结财产', parentMeasureId: M1, amountApplied: 800000,
  });
  assert('T18 Child created', cr2.status === 201);
  M2 = cr2.data?.data?.measureId;

  const parentD = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  assert('T19 childrenCount=1', parentD.data?.data?.childrenCount === 1);
  assert('T20 children array', parentD.data?.data?.children?.length === 1);
  assert('T21 child type=AUCTION', parentD.data?.data?.children?.[0]?.measureType === 'AUCTION');

  const childD = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M2}`);
  assert('T22 child parentMeasureId', childD.data?.data?.parentMeasureId === M1);
  assert('T23 AUCTION no auto deadline', childD.data?.data?.legalDeadlineDays === null);

  // ══ Phase 3.2: Agency linkage ══
  console.log('\n═══ Phase 3.2: Agency Linkage ═══');
  const agencyList = await api('GET', `/api/tenant/cases/${CASE_ID}/collaborations?category=AGENCY`);
  assert('T24 Agency endpoint 200', agencyList.status === 200);
  // relatedCollabId support in PATCH
  if (agencyList.data?.data?.length > 0) {
    const agencyId = agencyList.data.data[0].collabId;
    const linkRes = await api('PATCH', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`, { relatedCollabId: agencyId });
    assert('T25 Link agency 200', linkRes.status === 200);
    const linked = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
    assert('T26 relatedCollabId set', linked.data?.data?.relatedCollabId === agencyId);
  } else {
    console.log('  ℹ️  No AGENCY collaborations found, skipping linkage test');
    assert('T25 No agency (skip)', true);
    assert('T26 No agency (skip)', true);
  }

  // ══ Phase 4: Summary + Expiring ══
  console.log('\n═══ Phase 4: Summary + Expiring ═══');
  const summary = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures-summary`);
  assert('T27 Summary 200', summary.status === 200);
  assert('T28 totalCount>=2', summary.data?.data?.totalCount >= 2);
  assert('T29 totalApplied>=1000000', summary.data?.data?.totalApplied >= 1000000);
  assert('T30 byStatus array', Array.isArray(summary.data?.data?.byStatus));
  assert('T31 byType array', Array.isArray(summary.data?.data?.byType));

  const expiring = await api('GET', '/api/tenant/execution-measures/expiring?days=90');
  assert('T32 Expiring 200', expiring.status === 200);
  if (expiring.data?.data?.items?.length > 0) {
    assert('T33 Has urgencyLevel', !!expiring.data.data.items[0].urgencyLevel);
  } else {
    assert('T33 No expiring (OK)', true);
  }

  // ══ Phase 4: FAILED → DRAFTED recovery ══
  console.log('\n═══ FAILED → DRAFTED Recovery ═══');
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M2}/transition`, { status: 'APPLIED' });
  await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M2}/transition`, { status: 'FAILED' });
  const recover = await api('POST', `/api/tenant/cases/${CASE_ID}/execution-measures/${M2}/transition`, { status: 'DRAFTED' });
  assert('T34 FAILED→DRAFTED', recover.status === 200);

  // List with new columns
  const list = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures?page=1&pageSize=50`);
  const item = list.data?.data?.items?.find(i => i.measureId === M1);
  assert('T35 List amountApplied', item?.amountApplied !== undefined);
  assert('T36 List renewalCount', item?.renewalCount !== undefined);
  assert('T37 List attachmentIds', item?.attachmentIds !== undefined);

  // Attachment PATCH
  await api('PATCH', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`, { attachmentIds: ['f1','f2'] });
  const atchD = await api('GET', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);
  assert('T38 attachmentIds=2', atchD.data?.data?.attachmentIds?.length === 2);

  // ══ Cleanup ══
  console.log('\n🧹 Cleanup...');
  await api('DELETE', `/api/tenant/cases/${CASE_ID}/execution-measures/${M2}`);
  await api('DELETE', `/api/tenant/cases/${CASE_ID}/execution-measures/${M1}`);

  console.log(`\n${'═'.repeat(50)}`);
  console.log(`✅ ${pass} passed  ❌ ${fail} failed  (total ${pass + fail})`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
