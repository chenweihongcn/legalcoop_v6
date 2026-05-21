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

  console.log('=== Check JDK installations ===');
  const r1 = await ssh(conn, 'ls -la /opt/jdk-25/bin/java 2>&1 || echo "NOT FOUND at /opt/jdk-25"');
  console.log(r1.out.trim());

  const r2 = await ssh(conn, 'java -version 2>&1');
  console.log(`/usr/bin/java: ${r2.out.trim() || r2.errOut.trim()}`);

  const r3 = await ssh(conn, 'ls /opt/jdk-25-tmp 2>&1 || echo "no tmp dir"');
  console.log(`tmp: ${r3.out.trim()}`);

  const r4 = await ssh(conn, 'ls /tmp/jdk25.tar.gz 2>&1 || echo "no tarball"');
  console.log(`tarball: ${r4.out.trim()}`);

  // Check systemd file
  const r5 = await ssh(conn, 'cat /etc/systemd/system/legalcoop-java.service 2>&1');
  console.log(`\n=== Systemd service ===\n${r5.out.trim()}`);

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
