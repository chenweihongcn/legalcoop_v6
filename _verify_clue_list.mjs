import { NodeSSH } from 'node-ssh';

const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

// Login
const loginRes = await ssh.execCommand(
  "curl -s -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin\",\"password\":\"admin123\"}'"
);
let token = '';
try {
  const obj = JSON.parse(loginRes.stdout || '{}');
  token = obj.accessToken || obj?.data?.accessToken || obj?.data?.token || '';
} catch {}
console.log('login token prefix:', token ? token.substring(0, 20) + '...' : '(none)');

// Test clue list
const clueRes = await ssh.execCommand(
  `curl -s 'http://localhost:3000/api/tenant/cases/CASE-44UE34AM/clues' -H 'Authorization: Bearer ${token}'`
);
let parsed = {};
try { parsed = JSON.parse(clueRes.stdout || '{}'); } catch {}
console.log('clue list code:', parsed.code, 'count:', Array.isArray(parsed.data) ? parsed.data.length : 'N/A', 'msg:', parsed.message || '(none)');

// Test clue create
const createRes = await ssh.execCommand(
  `curl -s -X POST 'http://localhost:3000/api/tenant/cases/CASE-44UE34AM/clues' -H 'Authorization: Bearer ${token}' -H 'Content-Type: application/json' -d '{"clueType":"BANK_ACCOUNT","title":"测试线索","source":"LAWYER_FOUND"}'`
);
let cp = {};
try { cp = JSON.parse(createRes.stdout || '{}'); } catch {}
console.log('clue create code:', cp.code, 'id:', cp.data?.clueId, 'msg:', cp.message || '(none)');

ssh.dispose();
