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

  // Test API endpoints directly on port 3000
  await exec('API health check', 'curl -s http://localhost:3000/api/public/tenants/check?slug=demo');
  await exec('Auth login test', 'curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/auth/login');
  await exec('API notifications', 'curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/tenant/notifications');
  
  // Also test through Nginx
  await exec('Nginx API', 'curl -sk -o /dev/null -w "%{http_code}" https://localhost/api/tenant/notifications');
  
  fs.writeFileSync('api_status.log', lines.join('\n'));
  console.log('Done, see api_status.log');
  ssh.dispose();
}
run();
