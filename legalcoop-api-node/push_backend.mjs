import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
async function run() {
  await ssh.connect({host:'legalcoop.cn', username:'root', password:'Ckp800810'});
  console.log('Uploading server.mjs...');
  await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/server.mjs', '/opt/legalcoop/legalcoop-api-node/server.mjs');
  console.log('Uploading vite-config-bundle.mjs...');
  await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/vite-config-bundle.mjs', '/opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs');
  console.log('Uploading ecosystem.config.cjs...');
  await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/ecosystem.config.cjs', '/opt/legalcoop/legalcoop-api-node/ecosystem.config.cjs');
  console.log('Uploading package.json...');
  await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/package.json', '/opt/legalcoop/legalcoop-api-node/package.json');
  console.log('Installing production dependencies...');
  const installRes = await ssh.execCommand('npm install --omit=dev', { cwd: '/opt/legalcoop/legalcoop-api-node' });
  if (installRes.stdout) console.log(installRes.stdout);
  if (installRes.stderr) console.error(installRes.stderr);
  console.log('Reloading PM2 with updated env support...');
  const res = await ssh.execCommand('pm2 startOrReload ecosystem.config.cjs --only legalcoop-api --update-env', { cwd: '/opt/legalcoop/legalcoop-api-node' });
  console.log(res.stdout);
  if (res.stderr) console.error(res.stderr);
  ssh.dispose();
}
run();
