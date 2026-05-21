import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({
    host: 'legalcoop.cn',
    username: 'root',
    password: 'Ckp800810'
  });
  
  const result = await ssh.execCommand("docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -c \"\\d tenant_app.role_permissions\"");
  console.log(result.stdout);
  
  ssh.dispose();
}

run();
