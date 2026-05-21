import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({
    host: 'legalcoop.cn',
    username: 'root',
    password: 'Ckp800810'
  });
  
  const query = `
    SELECT
      tc.table_schema, 
      tc.constraint_name, 
      tc.table_name, 
      kcu.column_name, 
      ccu.table_schema AS foreign_table_schema,
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name 
    FROM 
      information_schema.table_constraints AS tc 
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
        AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'tenant_app';
  `;
  
  const result = await ssh.execCommand(`docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "${query.trim().replace(/\n/g, ' ')}"`);
  console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);
  
  ssh.dispose();
}

run();
