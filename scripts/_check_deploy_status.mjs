import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

function ssh(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('data', d => out += d.toString());
      stream.stderr.on('data', d => out += d.toString());
      stream.on('close', () => resolve(out));
    });
  });
}

const conn = new Client();
await new Promise((resolve, reject) => {
  conn.on('ready', resolve);
  conn.on('error', reject);
  conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
});

// Check health
console.log('=== Health Check ===');
const hc = await ssh(conn, 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/api/auth/login 2>/dev/null || echo 000');
console.log('Status:', hc.trim());

// Check logs
console.log('\n=== Recent Logs ===');
const logs = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 80 --since "5 min ago" 2>&1');
console.log(logs);

// Flyway history
console.log('\n=== Flyway History (last 5) ===');
const fw = await ssh(conn, 'docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 5" 2>&1');
console.log(fw);

// Check archive table existence
console.log('=== archive_snapshots table ===');
const tbl = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT count(*) AS col_count FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='archive_snapshots'" 2>&1`);
console.log(tbl);

conn.end();
