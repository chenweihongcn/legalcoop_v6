import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
async function run() {
  await ssh.connect({host:'legalcoop.cn', username:'root', password:'Ckp800810'});
  console.log('Uploading dist.zip...');
  await ssh.putFile('I:/LegalCoop_v6/legalcoop-web/dist.zip', '/opt/legalcoop/legalcoop-web/dist.zip');
  console.log('Unzipping correctly...');
  await ssh.execCommand('cd /opt/legalcoop/legalcoop-web && rm -rf dist && unzip dist.zip -d dist && rm dist.zip');
  console.log('Done.');
  ssh.dispose();
}
run();
