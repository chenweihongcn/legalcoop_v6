import { NodeSSH } from 'node-ssh';
import fs from 'fs';
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  
  // Upload fixed server.mjs
  console.log('Uploading server.mjs...');
  await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/server.mjs', '/opt/legalcoop/legalcoop-api-node/server.mjs');
  
  // Clear PM2 logs and restart
  console.log('Restarting PM2...');
  await ssh.execCommand('pm2 flush legalcoop-api');
  await ssh.execCommand('pm2 restart legalcoop-api');
  
  // Wait for startup
  await new Promise(r => setTimeout(r, 3000));
  
  // Check logs
  const logs = await ssh.execCommand('pm2 logs legalcoop-api --lines 15 --nostream');
  const lines = [];
  lines.push('--- PM2 Logs ---');
  lines.push(logs.stdout);
  
  // Test API
  const apiTest = await ssh.execCommand('curl -s http://localhost:3000/api/public/tenants/check?slug=demo');
  lines.push('--- API check?slug=demo ---');
  lines.push(apiTest.stdout);

  const authTest = await ssh.execCommand('curl -s -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d \'{"slug":"demo","identifier":"admin","password":"test"}\'');
  lines.push('--- Auth login test ---');
  lines.push(authTest.stdout);

  fs.writeFileSync('api_fix_result.log', lines.join('\n'));
  console.log('Done, see api_fix_result.log');
  ssh.dispose();
}
run();
