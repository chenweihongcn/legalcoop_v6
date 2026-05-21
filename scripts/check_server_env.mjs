import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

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

  // ── Step 1: 检查 JDK 25 ──
  console.log('── Step 1: 检查 JDK 25 运行时 ──');
  let javaPath = '';
  const jdk25Check = await ssh(conn, 'if [ -x /opt/jdk-25/bin/java ]; then echo /opt/jdk-25/bin/java; /opt/jdk-25/bin/java -version 2>&1; else echo "JDK25_NOT_FOUND"; fi');
  if (!jdk25Check.out.includes('JDK25_NOT_FOUND')) {
    console.log(`   ${jdk25Check.out.trim()}`);
    javaPath = '/opt/jdk-25/bin/java';
    console.log(`   Java 路径: ${javaPath}`);
  } else {
    const javaCheck = await ssh(conn, 'which java 2>/dev/null && java -version 2>&1 || echo "JAVA_NOT_FOUND"');
    console.log(`   ${javaCheck.out.trim()}`);
    if (javaCheck.errOut) console.log(`   ${javaCheck.errOut.trim()}`);

    if (javaCheck.out.includes('JAVA_NOT_FOUND')) {
      console.log('\n   ⚠️  远端未发现 JDK 25。当前 Java 部署基线要求先安装 /opt/jdk-25，再执行部署或启动。');
    } else {
      javaPath = javaCheck.out.split('\n')[0].trim();
      console.log(`   Java 路径: ${javaPath}`);
      if (!javaCheck.out.includes('25') && !javaCheck.errOut.includes('25')) {
        console.log('   ⚠️  当前默认 java 不是 JDK 25；legalcoop-server 根模块 Maven 构建会被 enforcer 拒绝。');
      }
    }
  }

  // ── Step 2: 检查 application-prod.yml ──
  console.log('\n── Step 2: 检查生产配置 ──');
  const prodYml = await ssh(conn, 'ls -la /opt/legalcoop/application-prod.yml 2>&1 || ls -la /opt/legalcoop/legalcoop-server/ 2>&1');
  console.log(`   ${prodYml.out.trim().replace(/\n/g, '\n   ')}`);

  // Check existing config
  const cfg = await ssh(conn, 'cat /opt/legalcoop/application-prod.yml 2>/dev/null || cat /opt/legalcoop/legalcoop-server/application-prod.yml 2>/dev/null || echo "NO_PROD_CONFIG"');
  if (cfg.out.includes('NO_PROD_CONFIG')) {
    console.log('   ⚠️  未找到 application-prod.yml');
    // Check what's in legalcoop-server dir
    const serverDir = await ssh(conn, 'ls -la /opt/legalcoop/legalcoop-server/ 2>&1');
    console.log(`   server dir: ${serverDir.out.trim().replace(/\n/g, '\n   ')}`);
  } else {
    // Print config (redact passwords)
    const redacted = cfg.out.replace(/password:.*/g, 'password: [REDACTED]').replace(/secret:.*/g, 'secret: [REDACTED]');
    console.log(`   配置内容:\n   ${redacted.trim().replace(/\n/g, '\n   ')}`);

    if (/cases-endpoints-enabled:\s*true/.test(cfg.out)) {
      console.log('   ⚠️  当前配置显式启用了 Java cases。测试站/生产环境启用前必须先做单独权限验收。');
    } else if (/cases-endpoints-enabled:\s*false/.test(cfg.out)) {
      console.log('   Java cases 显式关闭: legalcoop.tenant-api.cases-endpoints-enabled=false');
    } else {
      console.log('   未发现 cases-endpoints-enabled 配置项；代码默认值仍为 false，但测试站/生产环境建议显式写 false。');
    }
  }

  // ── Step 3: 检查 Postgres 连接信息 ──
  console.log('\n── Step 3: 数据库连接信息 ──');
  const pgInfo = await ssh(conn, 'docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version()" 2>&1');
  console.log(`   ${pgInfo.out.trim().replace(/\n/g, '\n   ')}`);

  // Check flyway table exists
  const flyway = await ssh(conn, 'docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 3" 2>&1');
  console.log(`\n   最近迁移:\n   ${flyway.out.trim().replace(/\n/g, '\n   ')}`);

  // Check Nginx config for /api -> which port
  console.log('\n── Step 4: Nginx 路由检查 ──');
  const nginx = await ssh(conn, 'cat /etc/nginx/sites-enabled/legalcoop 2>/dev/null || cat /etc/nginx/conf.d/*.conf 2>/dev/null || cat /etc/nginx/sites-available/legalcoop 2>/dev/null || nginx -T 2>&1 | grep -A5 "location /api"');
  console.log(`   ${nginx.out.trim().replace(/\n/g, '\n   ')}`);

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
