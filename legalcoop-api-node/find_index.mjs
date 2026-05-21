import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
async function run() {
  await ssh.connect({host:'legalcoop.cn', username:'root', password:'Ckp800810'});
  const res = await ssh.execCommand('find /opt/legalcoop/legalcoop-web -maxdepth 3 -name index.html');
  console.log(res.stdout);
  ssh.dispose();
}
run();
