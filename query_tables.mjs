import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({
    host: 'legalcoop.cn',
    username: 'root',
    password: 'Ckp800810'
  });
  
  const query = `
    SELECT table_name, column_name 
    FROM information_schema.columns 
    WHERE table_schema = 'tenant_app' 
    AND column_name = 'tenant_id';
  `;
  
  const result = await ssh.execCommand(`docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "${query.trim().replace(/\n/g, ' ')}"`);
  console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);
  
  ssh.dispose();
}

run();
