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

async function main() {
  const conn = new Client();
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: 'root', password: PASSWORD });
  });

  console.log('=== Service status ===');
  const status = await ssh(conn, 'systemctl status legalcoop-java --no-pager 2>&1');
  console.log(status.out);

  console.log('\n=== Port 8080 ===');
  const port = await ssh(conn, 'ss -tlnp | grep 8080 2>&1');
  console.log(port.out || '(not listening)');

  console.log('\n=== Health endpoint ===');
  const hc = await ssh(conn, 'curl -s http://127.0.0.1:8080/actuator/health 2>&1 || echo "FAIL"');
  console.log(hc.out);

  console.log('\n=== Recent logs (last 80 lines) ===');
  const logs = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 80 2>&1');
  console.log(logs.out);

  console.log('\n=== Flyway history ===');
  const fw = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 10" 2>&1`);
  console.log(fw.out);

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
