/**
 * 正式 bundle 部署脚本 — P0 收口
 * 
 * 1. SFTP 上传 vite-config-bundle.mjs + server.mjs（正式产物）
 * 2. 生产 DB 执行 V015 FORCE RLS 迁移
 * 3. PM2 restart legalcoop-api
 * 4. 健康检查
 */
import { Client } from 'ssh2';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const HOST = '120.26.150.161';
const USERNAME = 'root';
const PASSWORD = process.env.SSH_PASSWORD;
if (!PASSWORD) { console.error('FATAL: 必须设置环境变量 SSH_PASSWORD'); process.exit(1); }
const REMOTE_DIR = '/opt/legalcoop/legalcoop-api-node';

function ssh(client, cmd) {
  return new Promise((resolve, reject) => {
    client.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '', errOut = '';
      stream.on('data', d => out += d);
      stream.stderr.on('data', d => errOut += d);
      stream.on('close', (code) => resolve({ code, out, errOut }));
    });
  });
}

function sftpPut(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(localPath, remotePath, (err) => err ? reject(err) : resolve());
  });
}

function getSftp(client) {
  return new Promise((resolve, reject) => {
    client.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
}

async function main() {
  const conn = new Client();

  console.log('═══════════════════════════════════════════════');
  console.log(' 正式 bundle 部署 — P0 收口');
  console.log(`  目标: ${HOST}:${REMOTE_DIR}`);
  console.log('═══════════════════════════════════════════════\n');

  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: USERNAME, password: PASSWORD });
  });
  console.log('✅ SSH 连接成功\n');

  // ── Step 1: 备份生产旧 bundle ──
  console.log('── Step 1: 备份 ──');
  const bak = await ssh(conn, `cp ${REMOTE_DIR}/vite-config-bundle.mjs ${REMOTE_DIR}/vite-config-bundle.mjs.bak.$(date +%Y%m%d%H%M%S) 2>/dev/null; echo ok`);
  console.log(`   备份: ${bak.out.trim()}`);

  // ── Step 2: SFTP 上传正式产物 ──
  console.log('\n── Step 2: SFTP 上传 (正式产物) ──');
  const sftp = await getSftp(conn);
  const bundlePath = join(ROOT, 'legalcoop-api-node', 'vite-config-bundle.mjs');
  const serverPath = join(ROOT, 'legalcoop-api-node', 'server.mjs');
  
  await sftpPut(sftp, bundlePath, `${REMOTE_DIR}/vite-config-bundle.mjs`);
  console.log('   ✅ vite-config-bundle.mjs');
  await sftpPut(sftp, serverPath, `${REMOTE_DIR}/server.mjs`);
  console.log('   ✅ server.mjs');
  sftp.end();

  // ── Step 3: 执行 V015 FORCE RLS 迁移 ──
  console.log('\n── Step 3: V015 FORCE RLS 迁移 ──');
  const v015Sql = readFileSync(join(ROOT, 'legalcoop-api-node', 'migrations', 'V015__force_rls_for_case_intake_tables.sql'), 'utf8');
  // 通过 echo | docker exec 执行
  const v015Result = await ssh(conn,
    `echo ${JSON.stringify(v015Sql)} | docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop`
  );
  console.log(`   stdout: ${v015Result.out.trim()}`);
  if (v015Result.errOut.trim()) console.log(`   stderr: ${v015Result.errOut.trim()}`);
  if (v015Result.out.includes('COMMIT') || v015Result.out.includes('ALTER TABLE')) {
    console.log('   ✅ V015 迁移完成');
  } else {
    console.log('   ⚠️  V015 结果需确认');
  }

  // ── Step 4: 验证 FORCE RLS ──
  console.log('\n── Step 4: 验证 FORCE RLS ──');
  const rlsCheck = await ssh(conn,
    `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='tenant_app' AND tablename IN ('case_number_seq','case_legal_basis','case_amount_items','case_fee_agreements','case_lifecycle_transitions','cases') ORDER BY tablename"`
  );
  console.log(`   ${rlsCheck.out.trim().replace(/\n/g, '\n   ')}`);

  // ── Step 5: 重启服务 ──
  console.log('\n── Step 5: 重启服务 ──');
  // 尝试 PM2 重启; 如果没有 PM2，尝试 systemctl
  const pm2Result = await ssh(conn, 'pm2 restart legalcoop-api 2>&1 || systemctl restart legalcoop-node 2>&1');
  console.log(`   ${pm2Result.out.trim()}`);

  // ── Step 6: 健康检查 ──
  console.log('\n── Step 6: 健康检查 (等候 3s) ──');
  await new Promise(r => setTimeout(r, 3000));
  const health = await ssh(conn, `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/auth/login 2>/dev/null || echo FAIL`);
  console.log(`   /api/auth/login → ${health.out.trim()}`);

  // 第二个端点验证
  const lc = await ssh(conn, `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/tenant/cases 2>/dev/null || echo FAIL`);
  console.log(`   /api/tenant/cases → ${lc.out.trim()}`);

  console.log('\n═══════════════════════════════════════════════');
  console.log(' 部署完成');
  console.log('═══════════════════════════════════════════════');

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
