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

  const s = await ssh(conn, 'systemctl is-active legalcoop-java 2>&1');
  console.log('status:', s.out.trim());

  const p = await ssh(conn, 'ss -tlnp | grep 8080');
  console.log('port 8080:', p.out.trim() || '(no listener)');

  const h = await ssh(conn, 'curl -s -m5 http://127.0.0.1:8080/actuator/health 2>&1 || echo "failed"');
  console.log('health:', h.out.trim());

  const logs = await ssh(conn, 'journalctl -u legalcoop-java --no-pager -n 30 2>&1');
  console.log('\n=== Last 30 log lines ===');
  console.log(logs.out);

  conn.end();
}
main().catch(e => { console.error(e); process.exit(1); });
