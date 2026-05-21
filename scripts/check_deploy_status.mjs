import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
const __dirname = dirname(fileURLToPath(import.meta.url));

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

  console.log('=== systemd status ===');
  const s = await ssh(conn, 'systemctl status legalcoop-java --no-pager -l 2>&1');
  console.log(s.out);

  console.log('=== journalctl last 80 ===');
  const j = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 80 2>&1');
  console.log(j.out);

  console.log('=== port 8080 ===');
  const p = await ssh(conn, 'ss -tlnp | grep 8080 2>&1');
  console.log(p.out || '(no listener)');

  console.log('=== curl health ===');
  const h = await ssh(conn, 'curl -s http://127.0.0.1:8080/actuator/health 2>&1 || echo "connect failed"');
  console.log(h.out);

  conn.end();
}
main().catch(e => { console.error(e); process.exit(1); });
