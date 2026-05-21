import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
async function run() {
  await ssh.connect({host:'legalcoop.cn', username:'root', password:'Ckp800810'});
  const res = await ssh.execCommand('tail -n 50 /var/log/nginx/error.log');
  console.log(res.stdout);
  ssh.dispose();
}
run();
