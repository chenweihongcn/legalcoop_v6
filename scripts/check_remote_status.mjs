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

  console.log('=== systemctl list ===');
  const svc = await ssh(conn, 'systemctl list-units --type=service --state=running 2>&1 | grep -i legal');
  console.log(svc.out || '(no legalcoop systemd services)');

  console.log('\n=== Java processes ===');
  const java = await ssh(conn, 'ps aux | grep -i "[j]ava\\|[s]pring" 2>&1');
  console.log(java.out || '(no Java processes)');

  console.log('\n=== PM2 list ===');
  const pm2 = await ssh(conn, 'pm2 list 2>&1');
  console.log(pm2.out);

  console.log('\n=== Docker containers ===');
  const docker = await ssh(conn, 'docker ps --format "{{.Names}} {{.Status}}" 2>&1');
  console.log(docker.out);

  console.log('\n=== /opt/legalcoop/ contents ===');
  const ls = await ssh(conn, 'ls -lh /opt/legalcoop/ 2>&1');
  console.log(ls.out);

  console.log('\n=== Listening ports ===');
  const ports = await ssh(conn, 'ss -tlnp | grep -E "8080|3000|5432" 2>&1');
  console.log(ports.out);

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
