import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
async function run() {
  await ssh.connect({host:'legalcoop.cn', username:'root', password:'Ckp800810'});
  const res = await ssh.execCommand('pm2 logs legalcoop-api --lines 50 --nostream', { cwd: '/opt/legalcoop/legalcoop-api-node' });
  console.log(res.stdout, res.stderr);
  ssh.dispose();
}
run();
