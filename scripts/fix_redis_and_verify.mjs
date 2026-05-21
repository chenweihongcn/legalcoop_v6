import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';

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
  console.log('Connected');

  // Check if Redis is installed
  console.log('── Check Redis ──');
  const which = await ssh(conn, 'which redis-server 2>&1 || echo "not found"');
  console.log('redis-server:', which.out.trim());

  const running = await ssh(conn, 'ss -tlnp | grep 6379 2>&1');
  console.log('port 6379:', running.out.trim() || '(not listening)');

  // Install Redis if needed
  if (which.out.includes('not found')) {
    console.log('\n── Install Redis ──');
    const install = await ssh(conn, 'apt-get update -qq && apt-get install -y -qq redis-server 2>&1 | tail -5');
    console.log(install.out);
  }

  // Start Redis
  console.log('\n── Start Redis ──');
  const start = await ssh(conn, 'systemctl start redis-server 2>&1 && systemctl enable redis-server 2>&1 && echo OK');
  console.log(start.out.trim() || start.errOut.trim());

  // Verify
  const verify = await ssh(conn, 'redis-cli ping 2>&1');
  console.log('redis-cli ping:', verify.out.trim());

  // Now check Java health again
  console.log('\n── Java health check ──');
  await new Promise(r => setTimeout(r, 3000));
  const h = await ssh(conn, 'curl -s http://127.0.0.1:8080/actuator/health 2>&1');
  console.log(h.out);

  // Flyway tables
  console.log('\n── Flyway history ──');
  const fw = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 10" 2>&1`);
  console.log(fw.out);

  // Delay interest tables
  console.log('── Delay-interest tables ──');
  const dt = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' AND tablename LIKE 'case_delay%' ORDER BY tablename" 2>&1`);
  console.log(dt.out);

  // settlement_type column
  console.log('── settlement_type column ──');
  const col = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_payment_events' AND column_name='settlement_type'" 2>&1`);
  console.log(col.out);

  // Nginx - add Java route
  console.log('── Nginx update ──');
  const nginx = await ssh(conn, `
    if grep -q "8080" /etc/nginx/sites-enabled/legalcoop 2>/dev/null; then
      echo "Already has 8080 route"
    else
      sed -i '/location \\/api\\//i \\    # Java API (delay interest)\\n    location /api/tenant/delay-interest/ {\\n        proxy_pass http://127.0.0.1:8080;\\n        proxy_set_header Host \\$host;\\n        proxy_set_header X-Real-IP \\$remote_addr;\\n        proxy_set_header X-Forwarded-For \\$proxy_add_x_forwarded_for;\\n        proxy_set_header X-Forwarded-Proto \\$scheme;\\n    }\\n' /etc/nginx/sites-enabled/legalcoop 2>/dev/null
      nginx -t 2>&1 && systemctl reload nginx 2>&1 && echo "Nginx updated and reloaded" || echo "Nginx config error"
    fi
  `);
  console.log(nginx.out.trim());

  console.log('\n═══════════════════════════');
  console.log('  Done');
  console.log('═══════════════════════════');
  conn.end();
}
main().catch(e => { console.error(e); process.exit(1); });
