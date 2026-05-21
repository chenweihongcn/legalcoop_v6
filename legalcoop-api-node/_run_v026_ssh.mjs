import { NodeSSH } from 'node-ssh';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const ssh = new NodeSSH();
const sqlPath = resolve('migrations/V026__stage_gate_dictionary.sql');
const sql = readFileSync(sqlPath, 'utf-8');

async function main() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('Connected');
  
  // Upload SQL
  await ssh.execCommand(`cat > /tmp/V026.sql << 'EOSQL'\n${sql}\nEOSQL`);
  console.log('SQL uploaded');
  
  // Execute in PostgreSQL
  const result = await ssh.execCommand(
    `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop < /tmp/V026.sql`
  );
  console.log('STDOUT:', result.stdout);
  if (result.stderr) console.log('STDERR:', result.stderr);
  
  ssh.dispose();
  console.log('Done');
}

main().catch(e => { console.error(e); process.exit(1); });
