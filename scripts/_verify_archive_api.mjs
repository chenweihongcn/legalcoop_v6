import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

function ssh(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('data', d => out += d.toString());
      stream.stderr.on('data', d => out += d.toString());
      stream.on('close', () => resolve(out));
    });
  });
}

const conn = new Client();
await new Promise((resolve, reject) => {
  conn.on('ready', resolve);
  conn.on('error', reject);
  conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
});

// 1) Check dist was deployed
console.log('=== Frontend dist ===');
const dist = await ssh(conn, 'ls -la /opt/legalcoop/legalcoop-web/dist/index.html 2>&1; ls /opt/legalcoop/legalcoop-web/dist/assets/ | wc -l');
console.log(dist.trim());

// 2) Login
console.log('\n=== Login ===');
const loginResp = await ssh(conn, `curl -s -X POST http://127.0.0.1:8080/api/auth/login -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin123","tenantSlug":"tuanduiyanshi"}'`);
let token = '';
try {
  const p = JSON.parse(loginResp);
  token = p.data?.token || p.token || p.accessToken || '';
  console.log(token ? 'OK (got token)' : 'FAIL: ' + loginResp.substring(0, 200));
} catch { console.log('Parse fail:', loginResp.substring(0, 200)); }

if (!token) { conn.end(); process.exit(1); }

// 3) Get a case
console.log('\n=== Cases ===');
const casesResp = await ssh(conn, `curl -s 'http://127.0.0.1:8080/api/tenant/cases?page=1&size=1' -H 'Authorization: Bearer ${token}'`);
let caseId = '';
try {
  const c = JSON.parse(casesResp);
  const items = c.data?.items || c.data?.records || [];
  caseId = items[0]?.id || '';
  console.log(caseId ? `Found: ${caseId}` : 'No cases. Response: ' + casesResp.substring(0, 200));
} catch { console.log('Parse fail:', casesResp.substring(0, 300)); }

if (!caseId) { conn.end(); process.exit(1); }

// 4) Archive snapshots
console.log('\n=== GET /cases/{id}/archive-snapshots ===');
const snap = await ssh(conn, `curl -s 'http://127.0.0.1:8080/api/tenant/cases/${caseId}/archive-snapshots' -H 'Authorization: Bearer ${token}'`);
console.log(snap.substring(0, 600));

// 5) Archive suggestion
console.log('\n=== GET /cases/{id}/archive-suggestion ===');
const sug = await ssh(conn, `curl -s 'http://127.0.0.1:8080/api/tenant/cases/${caseId}/archive-suggestion' -H 'Authorization: Bearer ${token}'`);
console.log(sug.substring(0, 600));

// 6) Archive statistics
console.log('\n=== GET /cases/{id}/archive-statistics ===');
const stats = await ssh(conn, `curl -s 'http://127.0.0.1:8080/api/tenant/cases/${caseId}/archive-statistics' -H 'Authorization: Bearer ${token}'`);
console.log(stats.substring(0, 600));

// 7) Global snapshot list
console.log('\n=== GET /archive-snapshots (global) ===');
const gl = await ssh(conn, `curl -s 'http://127.0.0.1:8080/api/tenant/archive-snapshots' -H 'Authorization: Bearer ${token}'`);
console.log(gl.substring(0, 600));

console.log('\n=== DONE ===');
conn.end();
