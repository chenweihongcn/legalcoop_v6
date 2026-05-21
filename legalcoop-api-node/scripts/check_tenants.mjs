import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({
    host: 'legalcoop.cn',
    username: 'root',
    password: 'Ckp800810'
  });
  
  const result = await ssh.execCommand("docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -t -c \"SELECT id, name FROM platform_app.tenants;\"");
  console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);
  
  ssh.dispose();
}

run();
