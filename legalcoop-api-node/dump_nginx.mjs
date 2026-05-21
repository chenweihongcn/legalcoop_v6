import { NodeSSH } from 'node-ssh';
import fs from 'fs';
const ssh = new NodeSSH();
async function run() {
  await ssh.connect({host:'legalcoop.cn', username:'root', password:'Ckp800810'});
  const res = await ssh.execCommand('tail -n 30 /var/log/nginx/error.log');
  fs.writeFileSync('nginx.log', res.stdout + '\n---\n' + res.stderr);
  ssh.dispose();
}
run();
