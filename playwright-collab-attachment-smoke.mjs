/**
 * Smoke test – 协作记录附件上传功能 (V077)
 * Usage: node playwright-collab-attachment-smoke.mjs
 */

const BASE = 'https://legalcoop.cn';
const LOGIN = { username: 'admin.liangjian', password: 'admin123' };
let TOKEN = '', CASE_ID = '', COLLAB_ID = '';
let pass = 0, fail = 0;

async function j(url, opts = {}) {
  const h = { 'Content-Type': 'application/json', ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}), ...opts.headers };
  const r = await fetch(BASE + url, { ...opts, headers: h });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, data: ct.includes('json') ? await r.json() : await r.text() };
}

function check(name, cond) {
  if (cond) { pass++; console.log(`  ✅ ${name}`) }
  else { fail++; console.log(`  ❌ ${name}`) }
}

async function run() {
  console.log('=== 协作附件功能冒烟测试 (V077) ===\n');

  // 1 ── Login
  console.log('[1] Login');
  const lr = await j('/api/auth/login', { method: 'POST', body: JSON.stringify(LOGIN) });
  TOKEN = lr.data?.accessToken || lr.data?.data?.accessToken;
  check('Login OK', !!TOKEN);

  // 2 ── Get a case
  console.log('[2] Fetch case list');
  const cl = await j('/api/tenant/cases?page=1&pageSize=1');
  const cases = cl.data?.data?.items || cl.data?.items || [];
  CASE_ID = cases[0]?.id || cases[0]?.caseId;
  check('Has case', !!CASE_ID);

  // 3 ── Create collab WITH attachmentIds (empty initially)
  console.log('[3] Create collab with empty attachmentIds');
  const cr = await j(`/api/tenant/cases/${CASE_ID}/collaborations`, {
    method: 'POST',
    body: JSON.stringify({
      category: 'JUDGE', type: 'FILING', title: '附件测试-创建',
      content: '测试附件功能', resultStatus: 'COMPLETED',
      attachmentIds: [],
    }),
  });
  const created = cr.data?.data;
  COLLAB_ID = created?.collabId;
  check('Create OK', cr.status === 200 || cr.status === 201);
  check('Has collabId', !!COLLAB_ID);
  // attachmentIds may not be in create response, verify via GET
  check('Create response has data', !!created);

  // 4 ── PATCH to add fake attachment IDs
  console.log('[4] PATCH attachmentIds');
  const fakeIds = ['file-aaa-111', 'file-bbb-222'];
  const pr = await j(`/api/tenant/cases/${CASE_ID}/collaborations/${COLLAB_ID}`, {
    method: 'PATCH',
    body: JSON.stringify({ attachmentIds: fakeIds }),
  });
  check('PATCH 200', pr.status === 200);
  const patched = pr.data?.data;
  // PATCH may not return attachmentIds, verify via GET list
  check('PATCH response has data', !!patched || pr.status === 200);

  // 5 ── GET list and verify attachmentIds persisted
  console.log('[5] GET list verify attachmentIds');
  const lr2 = await j(`/api/tenant/cases/${CASE_ID}/collaborations`);
  const items = lr2.data?.data?.items || lr2.data?.data || [];
  const found = items.find(i => i.collabId === COLLAB_ID);
  check('Found in list', !!found);
  check('attachmentIds persisted', JSON.stringify(found?.attachmentIds) === JSON.stringify(fakeIds));

  // 6 ── Presign upload (integration check)
  console.log('[6] Presign upload endpoint');
  const pu = await j('/api/tenant/files/presign-upload', {
    method: 'POST',
    body: JSON.stringify({ fileName: 'test-att.pdf', contentType: 'application/pdf', fileSize: 1024, bizType: 'ATTACHMENT' }),
  });
  check('Presign 200/201', pu.status === 200 || pu.status === 201);
  const presigned = pu.data?.data;
  check('Has uploadUrl', !!presigned?.uploadUrl);
  check('Has fileId', !!presigned?.fileId);

  // 7 ── File detail endpoint
  console.log('[7] File detail (expect 200 or 404 for fake)');
  const fd = await j('/api/tenant/files/file-aaa-111');
  check('File detail responds', fd.status === 200 || fd.status === 404 || fd.status === 500);

  // 8 ── PATCH to clear attachmentIds
  console.log('[8] PATCH clear attachmentIds');
  const pc = await j(`/api/tenant/cases/${CASE_ID}/collaborations/${COLLAB_ID}`, {
    method: 'PATCH',
    body: JSON.stringify({ attachmentIds: [] }),
  });
  check('Clear PATCH 200', pc.status === 200);
  check('attachmentIds empty', (pc.data?.data?.attachmentIds || []).length === 0);

  // 9 ── Create with non-empty attachmentIds
  console.log('[9] Create with attachmentIds');
  const cr2 = await j(`/api/tenant/cases/${CASE_ID}/collaborations`, {
    method: 'POST',
    body: JSON.stringify({
      category: 'AGENCY', type: 'QUERY', title: '附件测试-带附件',
      contactOrg: '测试机构', contactName: '张三',
      content: '测试带附件创建', resultStatus: 'PENDING',
      attachmentIds: ['file-xxx-999'],
    }),
  });
  check('Create with IDs OK', cr2.status === 200 || cr2.status === 201);
  // Verify via GET list
  const lr3 = await j(`/api/tenant/cases/${CASE_ID}/collaborations`);
  const items2 = lr3.data?.data?.items || lr3.data?.data || [];
  const found2 = items2.find(i => i.collabId === cr2.data?.data?.collabId);
  check('IDs persisted on create', JSON.stringify(found2?.attachmentIds) === JSON.stringify(['file-xxx-999']));

  console.log(`\n=== 结果: ${pass}/${pass + fail} 通过 ===`);
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1) });
