import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
async function run() {
  await ssh.connect({host:'legalcoop.cn', username:'root', password:'Ckp800810'});
  const res = await ssh.execCommand('tail -n 20 /var/log/nginx/error.log');
  console.log('STDOUT:', res.stdout);
  console.log('STDERR:', res.stderr);
  ssh.dispose();
}
run();
