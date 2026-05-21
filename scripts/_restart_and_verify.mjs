import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { dirname } from 'path';
import { fileURLToPath } from 'url';
const __dirname = dirname(fileURLToPath(import.meta.url));

function ssh(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('data', d => out += d.toString());
      stream.stderr.on('data', d => out += d.toString());
      stream.on('close', (code) => resolve({ out, code }));
    });
  });
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

const conn = new Client();
await new Promise((resolve, reject) => {
  conn.on('ready', resolve);
  conn.on('error', reject);
  conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
});
console.log('✅ SSH connected\n');

// Step 1: Restart service
console.log('── Step 1: 重启 legalcoop-java 服务 ──');
const restart = await ssh(conn, 'systemctl restart legalcoop-java 2>&1; echo "exit=$?"');
console.log(restart.out);

// Step 2: Health check
console.log('── Step 2: 健康检查（等待启动 15s）──');
let healthy = false;
for (let i = 0; i < 8; i++) {
  await sleep(5000);
  const hc = await ssh(conn, 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/api/auth/login 2>/dev/null || echo 000');
  const code = hc.out.trim();
  console.log(`   [${(i + 1) * 5}s] /api/auth/login → ${code}`);
  if (code === '200' || code === '401' || code === '405') {
    healthy = true;
    break;
  }
}

if (!healthy) {
  console.log('\n⚠️  服务未在 40s 内就绪，检查日志：');
  const logs = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 60 2>&1');
  console.log(logs.out);
} else {
  console.log('\n✅ Java 后端已就绪');
}

// Step 3: Verify Flyway migration
console.log('\n── Step 3: 验证 Flyway 迁移 ──');
const flyway = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 5" 2>&1`);
console.log(flyway.out);

// Step 4: Verify archive_snapshots table
console.log('── Step 4: 验证 archive_snapshots 表 ──');
const table = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='archive_snapshots' ORDER BY ordinal_position" 2>&1`);
console.log(table.out);

// Step 5: Verify archive_section column on documents
console.log('── Step 5: 验证 documents.archive_section 列 ──');
const col = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='documents' AND column_name='archive_section'" 2>&1`);
console.log(col.out);

// Step 6: Test archive endpoint
console.log('── Step 6: 测试归档 API 端点 ──');
// First get a JWT token
const loginResp = await ssh(conn, `curl -s -X POST http://127.0.0.1:8080/api/auth/login -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin123"}' 2>&1`);
console.log('Login response:', loginResp.out.substring(0, 200));

let token = '';
try {
  const parsed = JSON.parse(loginResp.out);
  token = parsed.data?.token || parsed.token || '';
} catch {}

if (token) {
  // Need a case ID - list cases first
  const casesResp = await ssh(conn, `curl -s http://127.0.0.1:8080/api/tenant/cases?page=1&size=1 -H 'Authorization: Bearer ${token}' 2>&1`);
  console.log('Cases response:', casesResp.out.substring(0, 300));

  let caseId = '';
  try {
    const caseData = JSON.parse(casesResp.out);
    caseId = caseData.data?.items?.[0]?.id || caseData.data?.records?.[0]?.id || '';
  } catch {}

  if (caseId) {
    console.log(`\n使用案件 ID: ${caseId}`);
    const archiveResp = await ssh(conn, `curl -s http://127.0.0.1:8080/api/tenant/cases/${caseId}/archive-snapshots -H 'Authorization: Bearer ${token}' 2>&1`);
    console.log('Archive snapshots endpoint:', archiveResp.out.substring(0, 500));

    const suggestResp = await ssh(conn, `curl -s http://127.0.0.1:8080/api/tenant/cases/${caseId}/archive-suggestion -H 'Authorization: Bearer ${token}' 2>&1`);
    console.log('\nArchive suggestion endpoint:', suggestResp.out.substring(0, 500));
  } else {
    console.log('未找到案件 ID，跳过归档端点测试');
  }
} else {
  console.log('登录失败，跳过 API 测试');
}

console.log('\n═══════════════════════════════════════════════');
console.log(healthy ? ' ✅ 后端部署 + 迁移验证完成！' : ' ⚠️ 后端启动异常，请检查日志');
console.log('═══════════════════════════════════════════════');

conn.end();
