import { NodeSSH } from 'node-ssh';

const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

// Check tables
const r1 = await ssh.execCommand("sudo -u postgres psql -d legalcoop -t -c \"SELECT table_schema||'.'||table_name FROM information_schema.tables WHERE table_name IN ('court_directory','judge_directory')\"");
console.log('Tables found:', r1.stdout.trim() || 'NONE');

// Check columns
const r2 = await ssh.execCommand("sudo -u postgres psql -d legalcoop -t -c \"SELECT column_name FROM information_schema.columns WHERE table_name='case_collaborations' AND column_name IN ('judge_id','court_id')\"");
console.log('Columns found:', r2.stdout.trim() || 'NONE');

// Get token
const tokenCmd = "curl -s http://localhost:3000/api/auth/login -X POST -H 'Content-Type: application/json' -d '{\"username\":\"admin.liangjian\",\"password\":\"admin123\"}'";
const tr = await ssh.execCommand(tokenCmd);
console.log('Login raw:', tr.stdout.substring(0, 300));
const loginData = JSON.parse(tr.stdout);
const token = loginData.data?.accessToken || loginData.data?.token || loginData.accessToken;
console.log('Token:', token ? token.substring(0, 20) + '...' : 'FAIL');
console.log('Token:', token ? 'OK' : 'FAIL');

// Test court-directory API
const cr = await ssh.execCommand("curl -s http://localhost:3000/api/tenant/court-directory -H 'Authorization: Bearer " + token + "'");
console.log('Court API:', cr.stdout.substring(0, 200));

// Test judge-directory API
const jr = await ssh.execCommand("curl -s http://localhost:3000/api/tenant/judge-directory -H 'Authorization: Bearer " + token + "'");
console.log('Judge API:', jr.stdout.substring(0, 200));

// Create a court
const cc = await ssh.execCommand("curl -s -X POST http://localhost:3000/api/tenant/court-directory -H 'Authorization: Bearer " + token + "' -H 'Content-Type: application/json' -d '{\"name\":\"P0B测试中级人民法院\",\"level\":\"INTERMEDIATE\",\"province\":\"北京\"}'");
const courtData = JSON.parse(cc.stdout);
console.log('Create Court:', courtData.code, courtData.data?.courtId);

// Create a judge
const jc = await ssh.execCommand("curl -s -X POST http://localhost:3000/api/tenant/judge-directory -H 'Authorization: Bearer " + token + "' -H 'Content-Type: application/json' -d '{\"name\":\"张法官\",\"courtId\":\"" + (courtData.data?.courtId || '') + "\",\"courtName\":\"P0B测试中级人民法院\",\"title\":\"审判员\"}'");
const judgeData = JSON.parse(jc.stdout);
console.log('Create Judge:', judgeData.code, judgeData.data?.judgeId);

// Create collab with judgeId
const collab = await ssh.execCommand("curl -s -X POST 'http://localhost:3000/api/tenant/cases/CASE-001/collaborations' -H 'Authorization: Bearer " + token + "' -H 'Content-Type: application/json' -d '{\"category\":\"JUDGE\",\"title\":\"P0B测试法官\",\"contactName\":\"张法官\",\"contactOrg\":\"P0B测试中级人民法院\",\"judgeId\":\"" + (judgeData.data?.judgeId || '') + "\",\"courtId\":\"" + (courtData.data?.courtId || '') + "\"}'");
console.log('Create Collab w/ judgeId:', collab.stdout.substring(0, 200));

// Search judge by name
const js = await ssh.execCommand("curl -s 'http://localhost:3000/api/tenant/judge-directory?q=%E5%BC%A0' -H 'Authorization: Bearer " + token + "'");
console.log('Search judges:', js.stdout.substring(0, 200));

console.log('\\n=== ALL TESTS COMPLETE ===');

ssh.dispose();
