import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';

const HOST = '120.26.150.161';
const PASSWORD = 'Ckp800810';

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
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: 'root', password: PASSWORD });
  });
  console.log('✅ SSH 连接成功\n');

  // Step 1: 先停止崩溃循环
  console.log('── Step 1: 停止服务崩溃循环 ──');
  const stop = await ssh(conn, 'systemctl stop legalcoop-java 2>&1; echo "exit=$?"');
  console.log(`   ${stop.out.trim()}`);

  // Step 2: 安装 JDK 25 (Adoptium/Eclipse Temurin)
  console.log('\n── Step 2: 安装 JDK 25 ──');
  // Check server architecture
  const arch = await ssh(conn, 'uname -m');
  console.log(`   架构: ${arch.out.trim()}`);

  // Download JDK 25 from Adoptium (Eclipse Temurin)
  // For x86_64 Linux
  console.log('   下载 Eclipse Temurin JDK 25...');
  const download = await ssh(conn, `
    cd /tmp
    if [ -f /opt/jdk-25/bin/java ]; then
      echo "JDK 25 already installed"
    else
      # Try downloading from Adoptium API
      curl -fsSL "https://api.adoptium.net/v3/binary/latest/25/ga/linux/x64/jdk/hotspot/normal/eclipse?project=jdk" -o jdk25.tar.gz 2>&1
      if [ $? -ne 0 ]; then
        # Fallback: download from Oracle
        curl -fsSL "https://download.oracle.com/java/25/latest/jdk-25_linux-x64_bin.tar.gz" -o jdk25.tar.gz 2>&1
      fi
      echo "Download exit=$?"
      ls -lh jdk25.tar.gz
      mkdir -p /opt/jdk-25-tmp
      tar xf jdk25.tar.gz -C /opt/jdk-25-tmp --strip-components=1
      mv /opt/jdk-25-tmp /opt/jdk-25
      rm -f jdk25.tar.gz
      echo "Installed:"
      /opt/jdk-25/bin/java -version 2>&1
    fi
  `);
  console.log(`   ${download.out.trim()}`);
  if (download.errOut.trim()) console.log(`   stderr: ${download.errOut.trim().substring(0, 500)}`);

  // Verify
  const javaVer = await ssh(conn, '/opt/jdk-25/bin/java -version 2>&1');
  console.log(`\n   Java 验证: ${javaVer.out.trim() || javaVer.errOut.trim()}`);

  if (!javaVer.out.includes('25') && !javaVer.errOut.includes('25')) {
    console.log('   ❌ JDK 25 安装失败');
    conn.end();
    return;
  }

  // Step 3: 更新 systemd 服务使用 JDK 25
  console.log('\n── Step 3: 更新 systemd 服务使用 JDK 25 ──');
  const updateSvc = await ssh(conn, `
    sed -i 's|/usr/bin/java|/opt/jdk-25/bin/java|' /etc/systemd/system/legalcoop-java.service
    systemctl daemon-reload
    echo "exit=$?"
  `);
  console.log(`   ${updateSvc.out.trim()}`);

  // Step 4: 启动服务
  console.log('\n── Step 4: 启动 Java 服务 ──');
  const start = await ssh(conn, 'systemctl start legalcoop-java 2>&1; echo "exit=$?"');
  console.log(`   ${start.out.trim()}`);

  // Step 5: 健康检查
  console.log('\n── Step 5: 等待启动 + 健康检查 ──');
  let healthy = false;
  for (let i = 0; i < 12; i++) {
    await sleep(5000);
    const elapsed = (i + 1) * 5;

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
      console.log('   ⚠️  服务已停止');
      break;
    }
  }

  // Step 6: 查看日志
  console.log('\n── Step 6: 启动日志 (last 40) ──');
  const logs = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 40 2>&1');
  console.log(logs.out);

  if (healthy) {
    // Verify Flyway
    console.log('\n── Step 7: 验证 Flyway 迁移 ──');
    const fw = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 10" 2>&1`);
    console.log(fw.out);

    // Verify delay tables
    const dt = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' AND tablename LIKE 'case_delay%' ORDER BY tablename" 2>&1`);
    console.log(dt.out);

    // Verify settlement_type column
    const col = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_payment_events' AND column_name='settlement_type'" 2>&1`);
    console.log(col.out);

    // Enable auto-start
    await ssh(conn, 'systemctl enable legalcoop-java 2>&1');
    console.log('   ✅ 已启用开机自启');

    // Update Nginx
    console.log('\n── Step 8: 更新 Nginx 路由 ──');
    const nginxPatch = await ssh(conn, `
      if grep -q "8080" /etc/nginx/sites-enabled/legalcoop 2>/dev/null; then
        echo "Already has 8080 route"
      else
        # Insert Java API route before the general /api/ block
        sed -i '/location \\/api\\//i \\    # Java API (Spring Boot)\\n    location /api/tenant/delay-interest/ {\\n        proxy_pass http://127.0.0.1:8080;\\n        proxy_set_header Host \\$host;\\n        proxy_set_header X-Real-IP \\$remote_addr;\\n        proxy_set_header X-Forwarded-For \\$proxy_add_x_forwarded_for;\\n        proxy_set_header X-Forwarded-Proto \\$scheme;\\n    }\\n' /etc/nginx/sites-enabled/legalcoop
        nginx -t 2>&1 && systemctl reload nginx 2>&1 && echo "Nginx reloaded OK" || echo "Nginx config error"
      fi
    `);
    console.log(`   ${nginxPatch.out.trim()}`);
    if (nginxPatch.errOut.trim()) console.log(`   stderr: ${nginxPatch.errOut.trim()}`);
  }

  console.log('\n═══════════════════════════════════════════════');
  console.log(healthy ? ' ✅ 部署成功！' : ' ⚠️ 部署未完成');
  console.log('═══════════════════════════════════════════════');

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
