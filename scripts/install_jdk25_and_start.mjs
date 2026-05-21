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

  // Check tarball
  console.log('── 检查 tarball ──');
  const tarInfo = await ssh(conn, 'ls -lh /tmp/jdk25.tar.gz 2>&1; file /tmp/jdk25.tar.gz 2>&1');
  console.log(tarInfo.out.trim());

  // Check what's inside
  console.log('\n── tarball 内容检查 ──');
  const tarList = await ssh(conn, 'tar tf /tmp/jdk25.tar.gz 2>&1 | head -5');
  console.log(tarList.out.trim());
  if (tarList.errOut.trim()) {
    console.log(`stderr: ${tarList.errOut.trim()}`);
    
    // Maybe it's an HTML error page, not a real tarball
    console.log('\n── 检查是否为 HTML 错误页 ──');
    const head = await ssh(conn, 'head -c 200 /tmp/jdk25.tar.gz 2>&1');
    console.log(head.out.trim());
    
    // Re-download using Oracle URL directly
    console.log('\n── 重新下载 JDK 25 (Oracle) ──');
    const dl = await ssh(conn, `
      cd /tmp && rm -f jdk25.tar.gz
      curl -fsSL -o jdk25.tar.gz "https://download.oracle.com/java/25/latest/jdk-25_linux-x64_bin.tar.gz" 2>&1
      echo "dl_exit=$?"
      ls -lh jdk25.tar.gz 2>&1
      file jdk25.tar.gz 2>&1
    `);
    console.log(dl.out.trim());
    if (dl.errOut.trim()) console.log(`stderr: ${dl.errOut.trim()}`);
  }

  // Extract
  console.log('\n── 解压 JDK 25 ──');
  const extract = await ssh(conn, `
    rm -rf /opt/jdk-25
    mkdir -p /opt/jdk-25
    tar xf /tmp/jdk25.tar.gz -C /opt/jdk-25 --strip-components=1 2>&1
    echo "extract_exit=$?"
    /opt/jdk-25/bin/java -version 2>&1
  `);
  console.log(extract.out.trim());
  if (extract.errOut.trim()) console.log(`stderr: ${extract.errOut.trim()}`);

  const javaVer = await ssh(conn, '/opt/jdk-25/bin/java -version 2>&1');
  const verStr = javaVer.out.trim() || javaVer.errOut.trim();
  console.log(`\nJava: ${verStr}`);

  if (!verStr.includes('25')) {
    console.log('❌ JDK 25 安装失败, 尝试 Adoptium API...');
    const dlAdopt = await ssh(conn, `
      cd /tmp && rm -f jdk25.tar.gz
      # Try Adoptium feature release 25
      curl -L -o jdk25.tar.gz "https://api.adoptium.net/v3/binary/latest/25/ea/linux/x64/jdk/hotspot/normal/eclipse?project=jdk" 2>&1
      echo "dl_exit=$?"
      ls -lh jdk25.tar.gz
      file jdk25.tar.gz
    `);
    console.log(dlAdopt.out.trim());
    if (dlAdopt.errOut.trim()) console.log(`stderr: ${dlAdopt.errOut.trim().substring(0, 300)}`);

    const extract2 = await ssh(conn, `
      rm -rf /opt/jdk-25
      mkdir -p /opt/jdk-25
      tar xf /tmp/jdk25.tar.gz -C /opt/jdk-25 --strip-components=1 2>&1
      echo "extract_exit=$?"
      /opt/jdk-25/bin/java -version 2>&1
    `);
    console.log(extract2.out.trim());
    if (extract2.errOut.trim()) console.log(`stderr: ${extract2.errOut.trim()}`);
  }

  // If JDK 25 still not working, abort instead of falling back to Java 21
  const finalCheck = await ssh(conn, '/opt/jdk-25/bin/java -version 2>&1');
  if (!finalCheck.out.includes('25') && !finalCheck.errOut.includes('25')) {
    console.log('\n❌ JDK 25 不可用，已中止。当前 legalcoop-server 构建/部署基线固定为 JDK 25，不再回退到 Java 21。');
    conn.end();
    process.exit(1);
  } else {
    // Update systemd
    console.log('\n── 更新 systemd 使用 JDK 25 ──');
    const upd = await ssh(conn, `
      sed -i 's|/usr/bin/java|/opt/jdk-25/bin/java|' /etc/systemd/system/legalcoop-java.service
      systemctl daemon-reload
      systemctl restart legalcoop-java
      echo "restart_exit=$?"
    `);
    console.log(upd.out.trim());

    // Wait and check
    console.log('\n── 健康检查 ──');
    for (let i = 0; i < 12; i++) {
      await sleep(5000);
      const hc = await ssh(conn, 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/actuator/health 2>/dev/null || echo 000');
      const status = await ssh(conn, 'systemctl is-active legalcoop-java 2>&1');
      console.log(`   [${(i+1)*5}s] status=${status.out.trim()} health → ${hc.out.trim()}`);
      if (hc.out.trim() === '200') {
        console.log('   ✅ 服务启动成功！');
        
        // Verify Flyway + tables
        const fw = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 10" 2>&1`);
        console.log('\n── Flyway 迁移结果 ──');
        console.log(fw.out);

        const dt = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' AND tablename LIKE 'case_delay%' ORDER BY tablename" 2>&1`);
        console.log('── 延迟利息表 ──');
        console.log(dt.out);

        // Enable auto-start + nginx
        await ssh(conn, 'systemctl enable legalcoop-java 2>&1');
        
        const nginx = await ssh(conn, `
          if grep -q "8080" /etc/nginx/sites-enabled/legalcoop 2>/dev/null; then
            echo "Already has 8080"
          else
            sed -i '/location \\/api\\//i \\    location /api/tenant/delay-interest/ {\\n        proxy_pass http://127.0.0.1:8080;\\n        proxy_set_header Host \\$host;\\n        proxy_set_header X-Real-IP \\$remote_addr;\\n        proxy_set_header X-Forwarded-For \\$proxy_add_x_forwarded_for;\\n        proxy_set_header X-Forwarded-Proto \\$scheme;\\n    }\\n' /etc/nginx/sites-enabled/legalcoop
            nginx -t 2>&1 && systemctl reload nginx && echo "Nginx OK" || echo "Nginx FAIL"
          fi
        `);
        console.log(`\nNginx: ${nginx.out.trim()}`);
        break;
      }
      if (status.out.trim() === 'failed') {
        const logs = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 30 2>&1');
        console.log('\n── 失败日志 ──');
        console.log(logs.out);
        break;
      }
    }
  }

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
