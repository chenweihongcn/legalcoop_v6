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
  }

  // Check what dist-old has (backup from before)
  await exec('dist-old ls', 'ls -la /opt/legalcoop/legalcoop-web/dist-old/ 2>&1');
  // Check old bundle head
  await exec('old bundle head', 'head -5 /opt/legalcoop/legalcoop-web/dist-old/../../../legalcoop-api-node/vite-config-bundle.mjs.bak 2>&1 || head -5 /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs');
  // Check pm2 config
  await exec('pm2 config', 'cat /opt/legalcoop/legalcoop-api-node/ecosystem.config.cjs 2>&1 || echo "no ecosystem"');
  // What script does PM2 use
  await exec('pm2 show', 'pm2 show legalcoop-api | head -20');
  // Server.mjs head
  await exec('server.mjs head', 'head -10 /opt/legalcoop/legalcoop-api-node/server.mjs');
  // bundle head  
  await exec('bundle head', 'head -20 /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs');
  // bundle tail
  await exec('bundle tail', 'tail -20 /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs');
  
  fs.writeFileSync('debug_status.log', lines.join('\n'));
  console.log('Done');
  ssh.dispose();
}
run();
