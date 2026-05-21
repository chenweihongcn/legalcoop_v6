/**
 * Java 后端部署脚本
 * 1. SFTP 上传 legalcoop-bootstrap JAR
 * 2. 原子替换（备份旧 JAR → mv new jar）
 * 3. systemctl restart
 * 4. 等待 Flyway 迁移 + 健康检查
 */
import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const HOST = '120.26.150.161';
const USERNAME = 'root';
const PASSWORD = process.env.SSH_PASSWORD || 'Ckp800810';
const REMOTE_DIR = '/opt/legalcoop';
const JAR_NAME = 'legalcoop-bootstrap.jar';
const LOCAL_JAR = join(ROOT, 'legalcoop-server', 'legalcoop-bootstrap', 'target', 'legalcoop-bootstrap-0.1.0-SNAPSHOT.jar');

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

function getSftp(client) {
  return new Promise((resolve, reject) => {
    client.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
}

function sftpPut(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(localPath, remotePath, (err) => err ? reject(err) : resolve());
  });
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  const conn = new Client();

  console.log('═══════════════════════════════════════════════');
  console.log(' LegalCoop Java 后端部署');
  console.log(` 目标: ${HOST}:${REMOTE_DIR}`);
  console.log(` JAR:  ${LOCAL_JAR}`);
  console.log('═══════════════════════════════════════════════\n');

  // 验证本地 JAR 存在
  try { readFileSync(LOCAL_JAR); } catch { console.error('FATAL: JAR 不存在:', LOCAL_JAR); process.exit(1); }

  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: USERNAME, password: PASSWORD });
  });
  console.log('✅ SSH 连接成功\n');

  // ── Step 1: 备份 ──
  console.log('── Step 1: 备份旧 JAR ──');
  const ts = new Date().toISOString().replace(/[-:T]/g, '').substring(0, 14);
  const bak = await ssh(conn, `cp ${REMOTE_DIR}/${JAR_NAME} ${REMOTE_DIR}/${JAR_NAME}.bak.${ts} 2>/dev/null; echo $?`);
  console.log(`   备份: rc=${bak.out.trim()}`);

  // ── Step 2: 停止服务 ──
  console.log('\n── Step 2: 停止服务 ──');
  const stop = await ssh(conn, `systemctl stop legalcoop-api 2>&1; echo "exit=$?"`);
  console.log(`   ${stop.out.trim()}`);

  // ── Step 3: 上传新 JAR ──
  console.log('\n── Step 3: SFTP 上传 JAR (51 MB) ──');
  const sftp = await getSftp(conn);
  const t0 = Date.now();
  await sftpPut(sftp, LOCAL_JAR, `${REMOTE_DIR}/${JAR_NAME}`);
  sftp.end();
  console.log(`   ✅ 上传完成 (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

  // ── Step 4: 启动服务（Flyway 迁移自动执行） ──
  console.log('\n── Step 4: 启动服务 ──');
  const start = await ssh(conn, `systemctl start legalcoop-api 2>&1; echo "exit=$?"`);
  console.log(`   ${start.out.trim()}`);

  // ── Step 5: 健康检查 ──
  console.log('\n── Step 5: 健康检查 (等候启动 15s) ──');
  let healthy = false;
  for (let i = 0; i < 6; i++) {
    await sleep(5000);
    const hc = await ssh(conn, `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/api/auth/login 2>/dev/null || echo 000`);
    const code = hc.out.trim();
    console.log(`   [${(i + 1) * 5}s] /api/auth/login → ${code}`);
    if (code === '200' || code === '401' || code === '405') {
      healthy = true;
      break;
    }
  }

  if (!healthy) {
    console.log('\n⚠️  服务未在 30s 内就绪，检查日志：');
    const logs = await ssh(conn, `journalctl -u legalcoop-api --no-pager -n 40 2>&1`);
    console.log(logs.out);
  }

  // ── Step 6: 验证迁移 ──
  console.log('\n── Step 6: 验证 Flyway 迁移 ──');
  const flyway = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description, installed_on FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 5" 2>&1`);
  console.log(`   ${flyway.out.trim().replace(/\n/g, '\n   ')}`);

  // ── Step 7: 验证新列 ──
  console.log('\n── Step 7: 验证 settlement_type 列 ──');
  const col = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_payment_events' AND column_name='settlement_type'" 2>&1`);
  console.log(`   ${col.out.trim().replace(/\n/g, '\n   ')}`);

  console.log('\n═══════════════════════════════════════════════');
  console.log(healthy ? ' ✅ 部署成功！' : ' ⚠️ 部署完成但健康检查未通过，请检查日志');
  console.log('═══════════════════════════════════════════════');

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
