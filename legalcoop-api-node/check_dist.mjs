import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
async function run() {
  await ssh.connect({host:'legalcoop.cn', username:'root', password:'Ckp800810'});
  const res = await ssh.execCommand('ls -la /opt/legalcoop/legalcoop-web/dist');
  console.log(res.stdout);
  ssh.dispose();
}
run();
