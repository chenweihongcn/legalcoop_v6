import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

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

async function main() {
  const conn = new Client();
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
  });
  console.log('SSH connected');

  // Step 1: stop service
  console.log('\n── Stop service ──');
  await ssh(conn, 'systemctl stop legalcoop-java 2>/dev/null; true');
  console.log('stopped');

  // Step 2: show current config
  console.log('\n── Current config (baseline section) ──');
  const cat1 = await ssh(conn, 'grep -A5 baseline /opt/legalcoop/application-prod.yml 2>&1');
  console.log(cat1.out);

  // Step 3: Fix — quote the baseline-version value
  console.log('\n── Fix baseline-version ──');
  const fix = await ssh(conn, `sed -i "s/baseline-version: 20260326.9700/baseline-version: '20260326.9700'/" /opt/legalcoop/application-prod.yml`);
  console.log(fix.errOut || 'done');

  // Verify
  const cat2 = await ssh(conn, 'grep baseline /opt/legalcoop/application-prod.yml 2>&1');
  console.log(cat2.out);

  // Step 4: Restart service
  console.log('\n── Restart service ──');
  await ssh(conn, 'systemctl start legalcoop-java');
  console.log('started — waiting for healthy...');

  // Step 5: Health check
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const elapsed = (i + 1) * 5;
    const status = await ssh(conn, 'systemctl is-active legalcoop-java 2>&1');
    const hc = await ssh(conn, 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/actuator/health 2>/dev/null || echo 000');
    console.log(`  [${elapsed}s] status=${status.out.trim()} health=${hc.out.trim()}`);

    if (hc.out.trim() === '200') {
      console.log('\n✅ Service is healthy!');

      // Flyway verification
      console.log('\n── Flyway history ──');
      const fw = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 10" 2>&1`);
      console.log(fw.out);

      // Tables
      console.log('── Delay-interest tables ──');
      const dt = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' AND tablename LIKE 'case_delay%' ORDER BY tablename" 2>&1`);
      console.log(dt.out);

      // settlement_type
      const col = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_payment_events' AND column_name='settlement_type'" 2>&1`);
      console.log(col.out);

      // Enable auto-start
      await ssh(conn, 'systemctl enable legalcoop-java 2>&1');
      console.log('Service enabled for auto-start');

      // Nginx
      console.log('\n── Nginx config ──');
      const nginx = await ssh(conn, `
        if grep -q "8080" /etc/nginx/sites-enabled/legalcoop 2>/dev/null; then
          echo "Already has 8080 route"
        else
          # Insert Java route before the Node.js /api/ route  
          sed -i '/location \\/api\\//i \\    # Java API (delay interest)\\n    location /api/tenant/delay-interest/ {\\n        proxy_pass http://127.0.0.1:8080;\\n        proxy_set_header Host \\$host;\\n        proxy_set_header X-Real-IP \\$remote_addr;\\n        proxy_set_header X-Forwarded-For \\$proxy_add_x_forwarded_for;\\n        proxy_set_header X-Forwarded-Proto \\$scheme;\\n    }\\n' /etc/nginx/sites-enabled/legalcoop 2>/dev/null
          nginx -t 2>&1 && systemctl reload nginx 2>&1 && echo "Nginx updated and reloaded" || echo "Nginx config error"
        fi
      `);
      console.log(nginx.out.trim());

      console.log('\n═══════════════════════════');
      console.log('  ✅ 部署完成！');
      console.log('═══════════════════════════');
      conn.end();
      return;
    }

    if (status.out.trim() === 'failed' || status.out.trim() === 'inactive') {
      console.log('\n❌ Service failed');
      const logs = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 60 2>&1');
      console.log(logs.out);
      conn.end();
      return;
    }
  }

  console.log('\n⚠️ Timeout — checking logs');
  const logs = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 60 2>&1');
  console.log(logs.out);
  conn.end();
}

main().catch(e => { console.error(e); process.exit(1); });
