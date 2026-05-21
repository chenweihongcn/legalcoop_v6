import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

async function api(method, path, body) {
  const token = global._token;
  const b = body ? `-d '${JSON.stringify(body).replace(/'/g, "'\\''")}'` : '';
  const cmd = `curl -s -X ${method} "http://localhost:3000${path}" -H "Content-Type: application/json" -H "Authorization: Bearer ${token}" ${b}`;
  const r = await ssh.execCommand(cmd);
  try { return JSON.parse(r.stdout); } catch { return r.stdout; }
}

// Login
const login = await ssh.execCommand(`curl -s -X POST "http://localhost:3000/api/auth/login" -H "Content-Type: application/json" -d '{"username":"admin.liangjian","password":"admin123"}'`);
const loginRes = JSON.parse(login.stdout);
global._token = loginRes.accessToken;
console.log('1. Login:', global._token ? 'OK' : 'FAIL');

// Get a case
const cases = await api('GET', '/api/tenant/cases?page=1&size=1');
const caseId = cases.data?.items?.[0]?.caseId || cases.data?.items?.[0]?.id || cases.data?.[0]?.case_id || cases.data?.items?.[0]?.case_id;
if (!caseId) {
  console.log('2. DEBUG cases response:', JSON.stringify(cases).slice(0, 400));
  // Try alternative endpoint
  const cases2 = await api('GET', '/api/tenant/my-cases?page=1&size=1');
  console.log('2b. DEBUG my-cases:', JSON.stringify(cases2).slice(0, 400));
}
console.log('2. CaseId:', caseId);

// CREATE measure
const createRes = await api('POST', `/api/tenant/cases/${caseId}/execution-measures`, {
  measureType: 'FREEZE_BANK',
  targetDescription: 'P1-A冒烟测试-冻结某银行账户',
  rulingNo: '(2026)执保字第001号',
  amountInvolved: 500000.00
});
console.log('3. Create:', createRes.code === 'SUCCESS' ? 'OK' : JSON.stringify(createRes));
const measId = createRes.data?.measureId;

// LIST measures
const listRes = await api('GET', `/api/tenant/cases/${caseId}/execution-measures?page=1&size=10`);
console.log('4. List:', listRes.data?.total >= 1 ? `OK (${listRes.data.total} items)` : JSON.stringify(listRes));

// GET single
const getRes = await api('GET', `/api/tenant/cases/${caseId}/execution-measures/${measId}`);
console.log('5. Get:', getRes.data?.measureId === measId ? 'OK' : JSON.stringify(getRes));
console.log('   allowedTransitions:', getRes.data?.allowedTransitions);

// PATCH
const patchRes = await api('PATCH', `/api/tenant/cases/${caseId}/execution-measures/${measId}`, {
  resultNote: '测试备注更新'
});
console.log('6. Patch:', patchRes.code === 'SUCCESS' ? 'OK' : JSON.stringify(patchRes));

// TRANSITION: DRAFTED -> APPLIED
const t1 = await api('POST', `/api/tenant/cases/${caseId}/execution-measures/${measId}/transition`, {
  status: 'APPLIED', reason: '已递交法院'
});
console.log('7. Transition DRAFTED→APPLIED:', t1.code === 'SUCCESS' ? `OK (status=${t1.data?.status})` : JSON.stringify(t1));

// TRANSITION: APPLIED -> APPROVED
const t2 = await api('POST', `/api/tenant/cases/${caseId}/execution-measures/${measId}/transition`, {
  status: 'APPROVED', reason: '法院裁定准许'
});
console.log('8. Transition APPLIED→APPROVED:', t2.code === 'SUCCESS' ? `OK (status=${t2.data?.status})` : JSON.stringify(t2));

// TRANSITION: APPROVED -> EXECUTED
const t3 = await api('POST', `/api/tenant/cases/${caseId}/execution-measures/${measId}/transition`, {
  status: 'EXECUTED', reason: '已执行冻结'
});
console.log('9. Transition APPROVED→EXECUTED:', t3.code === 'SUCCESS' ? `OK (status=${t3.data?.status})` : JSON.stringify(t3));

// TRANSITION: EXECUTED -> EFFECTIVE (with effectiveUntil)
const futureDate = new Date(Date.now() + 3*24*60*60*1000).toISOString().split('T')[0]; // 3 days from now
const t4 = await api('POST', `/api/tenant/cases/${caseId}/execution-measures/${measId}/transition`, {
  status: 'EFFECTIVE', reason: '冻结生效'
});
console.log('10. Transition EXECUTED→EFFECTIVE:', t4.code === 'SUCCESS' ? `OK (status=${t4.data?.status})` : JSON.stringify(t4));

// PATCH effectiveUntil to make it "expiring soon"
await api('PATCH', `/api/tenant/cases/${caseId}/execution-measures/${measId}`, {
  effectiveUntil: futureDate
});

// Check expiring endpoint
const expRes = await api('GET', `/api/tenant/execution-measures/expiring?days=7`);
console.log('11. Expiring:', expRes.data?.items?.length >= 1 ? `OK (${expRes.data.items.length} expiring)` : JSON.stringify(expRes));

// DELETE
const delRes = await api('DELETE', `/api/tenant/cases/${caseId}/execution-measures/${measId}`);
console.log('12. Delete:', delRes.code === 'SUCCESS' ? 'OK' : JSON.stringify(delRes));

// Verify deleted
const get2 = await api('GET', `/api/tenant/cases/${caseId}/execution-measures/${measId}`);
console.log('13. Verify deleted:', get2.code !== 'SUCCESS' ? 'OK (gone)' : 'FAIL (still exists)');

ssh.dispose();
console.log('\n=== P1-A Smoke Test Complete ===');
