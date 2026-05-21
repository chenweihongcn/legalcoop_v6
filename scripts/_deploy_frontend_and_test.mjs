import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { readdirSync, statSync, readFileSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DIST_DIR = join(ROOT, 'legalcoop-web', 'dist');
const REMOTE_DIST = '/opt/legalcoop/legalcoop-web/dist';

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

function getSftp(conn) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
}

function sftpMkdir(sftp, path) {
  return new Promise((resolve) => {
    sftp.mkdir(path, (err) => resolve()); // ignore "already exists"
  });
}

function sftpPut(sftp, local, remote) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(local, remote, (err) => err ? reject(err) : resolve());
  });
}

// Recursively upload directory
async function uploadDir(sftp, localDir, remoteDir) {
  await sftpMkdir(sftp, remoteDir);
  const entries = readdirSync(localDir);
  let count = 0;
  for (const entry of entries) {
    const localPath = join(localDir, entry);
    const remotePath = remoteDir + '/' + entry;
    const stat = statSync(localPath);
    if (stat.isDirectory()) {
      count += await uploadDir(sftp, localPath, remotePath);
    } else {
      await sftpPut(sftp, localPath, remotePath);
      count++;
    }
  }
  return count;
}

const conn = new Client();
await new Promise((resolve, reject) => {
  conn.on('ready', resolve);
  conn.on('error', reject);
  conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
});
console.log('✅ SSH connected\n');

// Step 1: Upload frontend dist
console.log('── Step 1: 部署前端 dist ──');
const sftp = await getSftp(conn);
await ssh(conn, `rm -rf ${REMOTE_DIST}/*`);
const t0 = Date.now();
const fileCount = await uploadDir(sftp, DIST_DIR, REMOTE_DIST);
sftp.end();
console.log(`   ✅ 上传 ${fileCount} 文件完成 (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

// Step 2: Verify Nginx config
console.log('\n── Step 2: Reload Nginx ──');
const ng = await ssh(conn, 'nginx -t 2>&1 && nginx -s reload 2>&1; echo "exit=$?"');
console.log(`   ${ng.trim()}`);

// Step 3: Test archive API with JWT
console.log('\n── Step 3: 测试归档 API 端点 ──');
const loginResp = await ssh(conn, `curl -s -X POST http://127.0.0.1:8080/api/auth/login -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin123"}'`);
let token = '';
try {
  const parsed = JSON.parse(loginResp);
  token = parsed.data?.token || parsed.token || '';
  console.log('   登录:', token ? '✅ 获取到 token' : '❌ 无 token');
  if (!token) console.log('   Response:', loginResp.substring(0, 300));
} catch {
  console.log('   登录响应:', loginResp.substring(0, 300));
}

if (token) {
  // Get a case ID
  const casesResp = await ssh(conn, `curl -s 'http://127.0.0.1:8080/api/tenant/cases?page=1&size=1' -H 'Authorization: Bearer ${token}'`);
  let caseId = '';
  try {
    const caseData = JSON.parse(casesResp);
    const items = caseData.data?.items || caseData.data?.records || [];
    caseId = items[0]?.id || '';
    console.log(`   案件列表: ${items.length > 0 ? '✅' : '❌'} ${caseId ? 'ID=' + caseId : '无案件'}`);
  } catch {
    console.log('   案件列表:', casesResp.substring(0, 300));
  }

  if (caseId) {
    // Test archive-snapshots endpoint
    const snap = await ssh(conn, `curl -s 'http://127.0.0.1:8080/api/tenant/cases/${caseId}/archive-snapshots' -H 'Authorization: Bearer ${token}'`);
    console.log(`   GET /archive-snapshots: ${snap.substring(0, 500)}`);

    // Test archive-suggestion
    const suggest = await ssh(conn, `curl -s 'http://127.0.0.1:8080/api/tenant/cases/${caseId}/archive-suggestion' -H 'Authorization: Bearer ${token}'`);
    console.log(`   GET /archive-suggestion: ${suggest.substring(0, 500)}`);

    // Test archive-statistics
    const stats = await ssh(conn, `curl -s 'http://127.0.0.1:8080/api/tenant/cases/${caseId}/archive-statistics' -H 'Authorization: Bearer ${token}'`);
    console.log(`   GET /archive-statistics: ${stats.substring(0, 500)}`);

    // Test global archive-snapshots list
    const global = await ssh(conn, `curl -s 'http://127.0.0.1:8080/api/tenant/archive-snapshots' -H 'Authorization: Bearer ${token}'`);
    console.log(`   GET /archive-snapshots (global): ${global.substring(0, 500)}`);
  }
}

console.log('\n═══════════════════════════════════════════════');
console.log(' ✅ 前端部署 + API 验证完成');
console.log('═══════════════════════════════════════════════');

conn.end();
