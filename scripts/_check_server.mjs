import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
const __dirname = dirname(fileURLToPath(import.meta.url));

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
console.log('SSH connected');

const cmds = [
  'ps aux | grep java | grep -v grep',
  'systemctl list-units --type=service 2>/dev/null | grep -i legal',
  'ls -lh /opt/legalcoop/*.jar 2>/dev/null',
  'which java 2>/dev/null',
  'cat /etc/systemd/system/legalcoop*.service 2>/dev/null || echo "no systemd service file"',
  'docker ps --format "{{.Names}} {{.Status}}" 2>/dev/null | head -20',
];

for (const cmd of cmds) {
  console.log(`\n>>> ${cmd}`);
  console.log(await ssh(conn, cmd));
}

conn.end();
