/**
 * 利息模块部署脚本
 * 
 * 1. SFTP 上传 vite-config-bundle.mjs + server.mjs
 * 2. 生产 DB 执行 V018 interest tables 迁移
 * 3. PM2 restart legalcoop-api
 * 4. 健康检查 + 利息端点验证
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
  console.log(' 利息模块部署 — V018');
  console.log(` 目标: ${HOST}:${REMOTE_DIR}`);
  console.log('═══════════════════════════════════════════════\n');

  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: USERNAME, password: PASSWORD });
  });
  console.log('✅ SSH 连接成功\n');

  // ── Step 1: 备份 ──
  console.log('── Step 1: 备份旧 bundle ──');
  const bak = await ssh(conn, `cp ${REMOTE_DIR}/vite-config-bundle.mjs ${REMOTE_DIR}/vite-config-bundle.mjs.bak.$(date +%Y%m%d%H%M%S) 2>/dev/null; echo ok`);
  console.log(`   备份: ${bak.out.trim()}`);

  // ── Step 2: SFTP 上传 ──
  console.log('\n── Step 2: SFTP 上传 ──');
  const sftp = await getSftp(conn);
  const bundlePath = join(ROOT, 'legalcoop-api-node', 'vite-config-bundle.mjs');
  const serverPath = join(ROOT, 'legalcoop-api-node', 'server.mjs');

  await sftpPut(sftp, bundlePath, `${REMOTE_DIR}/vite-config-bundle.mjs`);
  console.log('   ✅ vite-config-bundle.mjs');
  await sftpPut(sftp, serverPath, `${REMOTE_DIR}/server.mjs`);
  console.log('   ✅ server.mjs');
  sftp.end();

  // ── Step 3: 执行 V018 利息表迁移 ──
  console.log('\n── Step 3: V018 利息表迁移 ──');
  const v018Sql = readFileSync(
    join(ROOT, 'legalcoop-api-node', 'migrations', 'V018__create_interest_tables.sql'),
    'utf8'
  );
  // 使用 heredoc 避免 shell 转义问题
  const escapedSql = v018Sql.replace(/'/g, "'\\''");
  const v018Result = await ssh(conn,
    `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop <<'EOSQL'\n${v018Sql}\nEOSQL`
  );
  console.log(`   stdout: ${v018Result.out.trim().substring(0, 500)}`);
  if (v018Result.errOut.trim()) console.log(`   stderr: ${v018Result.errOut.trim().substring(0, 500)}`);

  // 验证表是否创建成功
  const tableCheck = await ssh(conn,
    `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' AND tablename LIKE 'case_%interest%' OR tablename LIKE 'case_claim%' OR tablename LIKE 'case_payment%' ORDER BY tablename"`
  );
  console.log(`\n   新表检查:\n   ${tableCheck.out.trim().replace(/\n/g, '\n   ')}`);

  // 验证 platform_app.interest_rate_index_entries
  const rateCheck = await ssh(conn,
    `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT count(*) as lpr_count FROM platform_app.interest_rate_index_entries"`
  );
  console.log(`\n   LPR 数据:\n   ${rateCheck.out.trim().replace(/\n/g, '\n   ')}`);

  // ── Step 4: 验证 RLS ──
  console.log('\n── Step 4: 验证 FORCE RLS ──');
  const rlsCheck = await ssh(conn,
    `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='tenant_app' AND tablename IN ('case_claim_items','case_interest_rule_sets','case_interest_events','case_payment_applications','case_interest_calc_runs','case_interest_calc_run_lines') ORDER BY tablename"`
  );
  console.log(`   ${rlsCheck.out.trim().replace(/\n/g, '\n   ')}`);

  // ── Step 5: 重启服务 ──
  console.log('\n── Step 5: 重启服务 ──');
  const pm2Result = await ssh(conn, 'pm2 restart legalcoop-api 2>&1 || systemctl restart legalcoop-node 2>&1');
  console.log(`   ${pm2Result.out.trim()}`);

  // ── Step 6: 健康检查 ──
  console.log('\n── Step 6: 健康检查 (等候 3s) ──');
  await new Promise(r => setTimeout(r, 3000));

  const health = await ssh(conn, `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/auth/login 2>/dev/null || echo FAIL`);
  console.log(`   /api/auth/login → ${health.out.trim()}`);

  const casesCheck = await ssh(conn, `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/tenant/cases 2>/dev/null || echo FAIL`);
  console.log(`   /api/tenant/cases → ${casesCheck.out.trim()}`);

  // 利息模块端点检查  
  const rateEndpoint = await ssh(conn, `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/platform/interest-rate-index 2>/dev/null || echo FAIL`);
  console.log(`   /api/platform/interest-rate-index → ${rateEndpoint.out.trim()}`);

  console.log('\n═══════════════════════════════════════════════');
  console.log(' 利息模块部署完成');
  console.log('═══════════════════════════════════════════════');

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
