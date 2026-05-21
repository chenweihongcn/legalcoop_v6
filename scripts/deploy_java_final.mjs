import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const HOST = '120.26.150.161';
const PASSWORD = 'Ckp800810';
const REMOTE_DIR = '/opt/legalcoop';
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

function sftpPut(sftp, local, remote) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(local, remote, (err) => err ? reject(err) : resolve());
  });
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  const conn = new Client();
  console.log('═══════════════════════════════════════════════');
  console.log(' LegalCoop Java 后端 — 部署 (JDK 25 baseline)');
  console.log('═══════════════════════════════════════════════\n');

  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: 'root', password: PASSWORD });
  });
  console.log('✅ SSH 连接成功\n');

  // Step 1: Stop
  console.log('── Step 1: 停止服务 ──');
  await ssh(conn, 'systemctl stop legalcoop-java 2>/dev/null; true');
  console.log('   stopped');

  // Step 2: Enforce JDK 25 runtime baseline
  console.log('\n── Step 2: 确认并切换 systemd 使用 JDK 25 ──');
  const fixSvc = await ssh(conn, `
    test -x /opt/jdk-25/bin/java || { echo "JDK25_MISSING"; exit 1; }
    sed -i 's|/usr/bin/java|/opt/jdk-25/bin/java|' /etc/systemd/system/legalcoop-java.service 2>/dev/null
    systemctl daemon-reload
    grep ExecStart /etc/systemd/system/legalcoop-java.service
  `);
  console.log(`   ${fixSvc.out.trim()}`);
  if (fixSvc.out.includes('JDK25_MISSING')) {
    conn.end();
    throw new Error('远端缺少 /opt/jdk-25/bin/java。当前 Java 部署基线不再回退到 JDK 21。');
  }

  console.log('   Node 仍保持 /api/tenant/cases* 主链所有权；本脚本不允许把 cases 路由改回 8080。');

  // Step 3: Upload JAR
  console.log('\n── Step 3: 上传 JAR (JDK 25 baseline) ──');
  const sftp = await getSftp(conn);
  const t0 = Date.now();
  await sftpPut(sftp, LOCAL_JAR, `${REMOTE_DIR}/legalcoop-bootstrap.jar`);
  sftp.end();
  console.log(`   ✅ 上传完成 (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

  const casesGuard = await ssh(conn, `
    if grep -q 'cases-endpoints-enabled:[[:space:]]*true' ${REMOTE_DIR}/application-prod.yml 2>/dev/null; then
      echo "CASES_ENDPOINTS_ENABLED_TRUE"
    elif grep -q 'cases-endpoints-enabled:[[:space:]]*false' ${REMOTE_DIR}/application-prod.yml 2>/dev/null; then
      echo "CASES_ENDPOINTS_ENABLED_FALSE"
    else
      echo "CASES_ENDPOINTS_DEFAULT_FALSE"
    fi
  `);
  console.log(`   Java cases 配置状态: ${casesGuard.out.trim()}`);
  if (casesGuard.out.includes('CASES_ENDPOINTS_ENABLED_TRUE')) {
    conn.end();
    throw new Error('application-prod.yml 显式启用了 Java cases。测试站/生产环境启用前必须先完成单独权限验收。');
  }

  // Step 4: Start
  console.log('\n── Step 4: 启动服务 ──');
  await ssh(conn, 'systemctl start legalcoop-java 2>&1');
  console.log('   started');

  // Step 5: Health check
  console.log('\n── Step 5: 健康检查 ──');
  let healthy = false;
  for (let i = 0; i < 15; i++) {
    await sleep(5000);
    const elapsed = (i + 1) * 5;
    const status = await ssh(conn, 'systemctl is-active legalcoop-java 2>&1');
    const hc = await ssh(conn, 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/actuator/health 2>/dev/null || echo 000');
    console.log(`   [${elapsed}s] status=${status.out.trim()} health → ${hc.out.trim()}`);

    if (hc.out.trim() === '200') {
      healthy = true;
      break;
    }
    if (status.out.trim() === 'failed' || status.out.trim() === 'inactive') {
      console.log('   ⚠️ 服务停止');
      break;
    }
  }

  // Step 6: Logs
  console.log('\n── Step 6: 日志 (last 50) ──');
  const logs = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 50 2>&1');
  console.log(logs.out);

  if (healthy) {
    // Flyway verification
    console.log('── Step 7: Flyway 迁移 ──');
    const fw = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 10" 2>&1`);
    console.log(fw.out);

    // Delay interest tables
    console.log('── Step 8: 利息模块表 ──');
    const dt = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' AND tablename LIKE 'case_delay%' ORDER BY tablename" 2>&1`);
    console.log(dt.out);

    // settlement_type column
    const col = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_payment_events' AND column_name='settlement_type'" 2>&1`);
    console.log(col.out);

    // Enable auto-start
    await ssh(conn, 'systemctl enable legalcoop-java 2>&1');

    // Nginx
    console.log('── Step 9: Nginx ──');
    const nginx = await ssh(conn, `
      if grep -q "8080" /etc/nginx/sites-enabled/legalcoop 2>/dev/null; then
        echo "Already has 8080"
      else
        sed -i '/location \/api\//i \\    # Java API (delay interest only; /api/tenant/cases* remains on Node mainline)\\n    location /api/tenant/delay-interest/ {\\n        proxy_pass http://127.0.0.1:8080;\\n        proxy_set_header Host \\$host;\\n        proxy_set_header X-Real-IP \\$remote_addr;\\n        proxy_set_header X-Forwarded-For \\$proxy_add_x_forwarded_for;\\n        proxy_set_header X-Forwarded-Proto \\$scheme;\\n    }\\n' /etc/nginx/sites-enabled/legalcoop 2>/dev/null
        nginx -t 2>&1 && systemctl reload nginx 2>&1 && echo "Nginx reloaded" || echo "Nginx config error"
      fi
    `);
    console.log(`   ${nginx.out.trim()}`);
  }

  console.log('\n═══════════════════════════════════════════════');
  console.log(healthy ? ' ✅ 部署成功！' : ' ⚠️ 部署未完成 — 请检查日志');
  console.log('═══════════════════════════════════════════════');
  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
