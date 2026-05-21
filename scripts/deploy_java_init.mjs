import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';

const HOST = '120.26.150.161';
const PASSWORD = 'Ckp800810';
const REMOTE_DIR = '/opt/legalcoop';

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

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  const conn = new Client();
  console.log('═══════════════════════════════════════════════');
  console.log(' LegalCoop Java 后端 — 首次部署 (JDK 25 baseline)');
  console.log('═══════════════════════════════════════════════\n');

  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: 'root', password: PASSWORD });
  });
  console.log('✅ SSH 连接成功\n');

  console.log('── Step 0: 确认远端 JDK 25 基线 ──');
  const jdkCheck = await ssh(conn, '/opt/jdk-25/bin/java -version 2>&1');
  const jdkCheckText = jdkCheck.out.trim() || jdkCheck.errOut.trim();
  console.log(`   ${jdkCheckText}`);
  if (!jdkCheckText.includes('25')) {
    conn.end();
    throw new Error('远端缺少 /opt/jdk-25/bin/java。首次部署前需先完成 JDK 25 安装。');
  }

  // ── Step 1: 创建 application-prod.yml ──
  console.log('── Step 1: 创建 application-prod.yml ──');
  const prodYml = `# LegalCoop Java API - Production Configuration
spring:
  datasource:
    url: jdbc:postgresql://127.0.0.1:5432/legalcoop
    username: lc_app
    password: lc_app_dev
  flyway:
    user: legalcoop
    password: legalcoop
    baseline-version: 20260326.9700
  data:
    redis:
      host: 127.0.0.1
      port: 6379

logging:
  level:
    com.legalcoop: INFO
    org.springframework.web: WARN
    org.flywaydb: INFO

legalcoop:
  jwt:
    secret: LegalCoop-Prod-JWT-S3cret-Key-2026-Must-Be-At-Least-256-Bits-Long!!
  tenant-api:
    cases-endpoints-enabled: false
`;
  const writeYml = await ssh(conn, `cat > ${REMOTE_DIR}/application-prod.yml << 'ENDYML'
${prodYml}
ENDYML
echo "exit=$?"`);
  console.log(`   写入: ${writeYml.out.trim()}`);
  console.log('   Java /api/tenant/cases* 已写入显式关闭配置，Node 仍是案件主链真源。');

  // ── Step 2: 创建 systemd 服务 ──
  console.log('\n── Step 2: 创建 systemd 服务 ──');
  const serviceUnit = `[Unit]
Description=LegalCoop Java API Server
After=network.target docker.service
Requires=docker.service

[Service]
Type=simple
User=root
WorkingDirectory=${REMOTE_DIR}
Environment=JAVA_HOME=/opt/jdk-25
ExecStart=/opt/jdk-25/bin/java -Xms256m -Xmx512m -jar ${REMOTE_DIR}/legalcoop-bootstrap.jar --spring.profiles.active=prod --spring.config.additional-location=file:${REMOTE_DIR}/application-prod.yml
Restart=on-failure
RestartSec=10
StandardOutput=journal
StandardError=journal
Environment=LANG=en_US.UTF-8

[Install]
WantedBy=multi-user.target`;
  const writeService = await ssh(conn, `cat > /etc/systemd/system/legalcoop-java.service << 'ENDSVC'
${serviceUnit}
ENDSVC
systemctl daemon-reload
echo "exit=$?"`);
  console.log(`   写入: ${writeService.out.trim()}`);

  // ── Step 3: 启动 Java 服务 ──
  console.log('\n── Step 3: 启动 Java 服务 ──');
  const start = await ssh(conn, 'systemctl start legalcoop-java 2>&1; echo "exit=$?"');
  console.log(`   ${start.out.trim()}`);
  if (start.errOut.trim()) console.log(`   stderr: ${start.errOut.trim()}`);

  // ── Step 4: 等待启动 + Flyway 迁移 ──
  console.log('\n── Step 4: 等待启动 + 健康检查 ──');
  let healthy = false;
  for (let i = 0; i < 12; i++) {
    await sleep(5000);
    const elapsed = (i + 1) * 5;

    // Check if process is still alive
    const status = await ssh(conn, 'systemctl is-active legalcoop-java 2>&1');
    const isActive = status.out.trim();

    const hc = await ssh(conn, 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/actuator/health 2>/dev/null || echo 000');
    const code = hc.out.trim();
    console.log(`   [${elapsed}s] status=${isActive} /actuator/health → ${code}`);

    if (code === '200') {
      healthy = true;
      break;
    }
    if (isActive === 'failed' || isActive === 'inactive') {
      console.log('   ⚠️  服务已停止，检查日志...');
      break;
    }
  }

  // ── Step 5: 查看启动日志 ──
  console.log('\n── Step 5: 启动日志 ──');
  const logs = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 60 2>&1');
  console.log(logs.out);

  if (healthy) {
    // ── Step 6: 验证 Flyway 迁移 ──
    console.log('\n── Step 6: 验证 Flyway 迁移 ──');
    const fw = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 10" 2>&1`);
    console.log(`   ${fw.out.trim().replace(/\\n/g, '\\n   ')}`);

    // 验证 case_delay 表
    console.log('\n── Step 7: 验证利息模块表 ──');
    const tables = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' AND tablename LIKE 'case_delay%' ORDER BY tablename" 2>&1`);
    console.log(`   ${tables.out.trim().replace(/\\n/g, '\\n   ')}`);

    // 验证 settlement_type 列
    const col = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_payment_events' AND column_name='settlement_type'" 2>&1`);
    console.log(`\n   settlement_type 列:\n   ${col.out.trim().replace(/\\n/g, '\\n   ')}`);

    // ── Step 8: 更新 Nginx 路由 ──
    console.log('\n── Step 8: 更新 Nginx 路由 (仅 delay-interest 走 Java 8080) ──');
    // Add /api/tenant/delay-interest specific route to Java backend
    // Keep /api/tenant/cases* and all other case APIs on Node.js mainline
    const nginxPatch = await ssh(conn, `
      if grep -q "8080" /etc/nginx/sites-enabled/legalcoop 2>/dev/null; then
        echo "Nginx already has 8080 route, skipping"
      else
        sed -i '/location \/api\//i \\
    # Java API routes (delay interest only; /api/tenant/cases* remains on Node mainline)\\n    location /api/tenant/delay-interest/ {\\n        proxy_pass http://127.0.0.1:8080;\\n        proxy_set_header Host \\$host;\\n        proxy_set_header X-Real-IP \\$remote_addr;\\n        proxy_set_header X-Forwarded-For \\$proxy_add_x_forwarded_for;\\n        proxy_set_header X-Forwarded-Proto \\$scheme;\\n    }\\n' /etc/nginx/sites-enabled/legalcoop 2>/dev/null || echo "sed failed"
        nginx -t 2>&1 && systemctl reload nginx 2>&1 && echo "Nginx reloaded OK" || echo "Nginx config error"
      fi
    `);
    console.log(`   ${nginxPatch.out.trim()}`);
    if (nginxPatch.errOut.trim()) console.log(`   stderr: ${nginxPatch.errOut.trim()}`);

    // ── Step 9: 启用开机自启动 ──
    console.log('\n── Step 9: 启用开机自启 ──');
    const enable = await ssh(conn, 'systemctl enable legalcoop-java 2>&1');
    console.log(`   ${enable.out.trim()}`);
    if (enable.errOut.trim()) console.log(`   ${enable.errOut.trim()}`);
  }

  console.log('\n═══════════════════════════════════════════════');
  console.log(healthy ? ' ✅ Java 后端部署成功！' : ' ⚠️ 部署未完成 — 请检查日志');
  console.log('═══════════════════════════════════════════════');

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
