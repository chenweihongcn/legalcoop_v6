import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
const BASE = 'http://127.0.0.1:3000';
let pass = 0, fail = 0, _token = '';
function ok(l) { pass++; console.log('  OK ' + l); }
function no(l, d) { fail++; console.error('  FAIL ' + l + ': ' + d); }
async function api(method, path, body) {
  const parts = ['curl', '-s', '-X', method, BASE + path];
  if (_token) parts.push('-H', 'Authorization: Bearer ' + _token);
  if (body) parts.push('-H', 'Content-Type: application/json', '-d', JSON.stringify(body));
  const cmd = parts.map(a => "'" + a.replace(/'/g, "'\\''") + "'").join(' ');
  const r = await ssh.execCommand(cmd);
  try { return JSON.parse(r.stdout); } catch { return { _raw: r.stdout, _err: r.stderr }; }
}
const loginJ = await api('POST', '/api/auth/login', { username: 'admin.liangjian', password: 'admin123' });
_token = loginJ.accessToken;
if (_token) ok('Login'); else { no('Login', JSON.stringify(loginJ)); process.exit(1); }
const casesJ = await api('GET', '/api/tenant/cases?page=1&size=1');
const caseId = casesJ.data?.items?.[0]?.id;
if (caseId) ok('Got case ' + caseId); else { no('Get case', JSON.stringify(casesJ)); process.exit(1); }
const cJ = await api('POST', '/api/tenant/cases/' + caseId + '/collaborations', {
  title: 'P1B-smoke', category: 'JUDGE', resultStatus: 'FOLLOW_UP', resultNote: 'need FU',
  followUpAction: 'prep docs', nextDate: '2026-05-01', followUpPriority: 'HIGH'
});
const collabId = cJ.data?.collabId;
const autoFuId = cJ.data?.autoFollowUpId;
if (collabId) ok('Collab ' + collabId); else no('Create collab', JSON.stringify(cJ));
if (autoFuId) ok('Auto FU ' + autoFuId); else no('Auto FU', JSON.stringify(cJ));
const listJ = await api('GET', '/api/tenant/cases/' + caseId + '/collaborations/' + collabId + '/follow-ups');
if (listJ.data?.items?.length >= 1) ok('List FU ' + listJ.data.items.length); else no('List FU', JSON.stringify(listJ));
const crJ = await api('POST', '/api/tenant/cases/' + caseId + '/collaborations/' + collabId + '/follow-ups', {
  actionRequired: 'manual test', dueDate: '2026-04-20', assignedToName: 'tester', priority: 'URGENT'
});
const mFuId = crJ.data?.followUpId;
if (mFuId) ok('Manual FU ' + mFuId); else no('Create FU', JSON.stringify(crJ));
if (mFuId) {
  const pJ = await api('PATCH', '/api/tenant/cases/' + caseId + '/collaborations/' + collabId + '/follow-ups/' + mFuId, {
    status: 'DONE', resultNote: 'done'
  });
  if (pJ.data?.updated === true) ok('Complete FU'); else no('Complete FU', JSON.stringify(pJ));
}
const myJ = await api('GET', '/api/tenant/follow-ups/my');
if (myJ.data?.items !== undefined) ok('My FUs ' + myJ.data.items.length); else no('My FUs', JSON.stringify(myJ));
const odJ = await api('POST', '/api/tenant/follow-ups/check-overdue');
if (odJ.data?.markedOverdue !== undefined) ok('Overdue check ' + odJ.data.markedOverdue); else no('Overdue', JSON.stringify(odJ));
if (autoFuId) {
  const dJ = await api('DELETE', '/api/tenant/cases/' + caseId + '/collaborations/' + collabId + '/follow-ups/' + autoFuId);
  if (dJ.code === 'SUCCESS' || dJ.data) ok('Delete FU'); else no('Delete FU', JSON.stringify(dJ));
}
await api('DELETE', '/api/tenant/cases/' + caseId + '/collaborations/' + collabId);
console.log('\nP1-B: ' + pass + ' pass, ' + fail + ' fail');
ssh.dispose();
process.exit(fail > 0 ? 1 : 0);
// P1-B smoke test: follow-up chain + notification
