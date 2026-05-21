import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localBundle = path.join(__dirname, 'legalcoop-api-node', 'vite-config-bundle.mjs');
const remoteBundle = '/opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs';

const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('SSH connected');

  await ssh.putFile(localBundle, remoteBundle);
  console.log('bundle uploaded');

  const check = await ssh.execCommand('node --check /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs');
  if (check.stdout) console.log(check.stdout);
  if (check.stderr) console.log(check.stderr);

  const restart = await ssh.execCommand('pm2 restart legalcoop-api && pm2 status legalcoop-api');
  if (restart.stdout) console.log(restart.stdout);
  if (restart.stderr) console.log(restart.stderr);

  const probe = await ssh.execCommand('curl -sk -o /dev/null -w "%{http_code}" https://legalcoop.cn/api/tenant/cases/CASE-4Q2BRXW7/documents');
  console.log('probe-status:', probe.stdout || probe.stderr || 'n/a');

  ssh.dispose();
}

run().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
