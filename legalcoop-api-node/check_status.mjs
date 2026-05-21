import { NodeSSH } from 'node-ssh';
import fs from 'fs';
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  
  const lines = [];
  async function exec(label, cmd) {
    const res = await ssh.execCommand(cmd);
    lines.push(`--- ${label} ---`);
    lines.push(res.stdout);
    if (res.stderr) lines.push('STDERR: ' + res.stderr);
  }
  
  await exec('dist contents', 'ls -la /opt/legalcoop/legalcoop-web/dist/');
  await exec('index.html check', 'head -3 /opt/legalcoop/legalcoop-web/dist/index.html');
  await exec('pm2 list', 'pm2 list');
  await exec('pm2 logs', 'pm2 logs legalcoop-api --lines 20 --nostream');
  await exec('curl localhost:3000', 'curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/public/tenants/check?slug=demo 2>&1');
  await exec('curl localhost index', 'curl -s -o /dev/null -w "%{http_code}" https://localhost/ -k 2>&1');
  await exec('node version', 'node -v');

  fs.writeFileSync('deploy_status.log', lines.join('\n'));
  console.log('Done, see deploy_status.log');
  ssh.dispose();
}
run();
