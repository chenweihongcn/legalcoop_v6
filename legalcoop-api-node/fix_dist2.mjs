import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
async function run() {
  await ssh.connect({host:'legalcoop.cn', username:'root', password:'Ckp800810'});
  const ls = await ssh.execCommand('ls -la /opt/legalcoop/legalcoop-web && ls -la /opt/legalcoop/legalcoop-web/dist || echo "No dist"');
  console.log(ls.stdout);
  ssh.dispose();
}
run();
