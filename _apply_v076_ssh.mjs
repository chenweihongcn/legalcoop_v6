// Apply V076 settlement negotiation migration remotely via node-ssh
import { NodeSSH } from 'node-ssh';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ssh = new NodeSSH();

async function main() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('Connected to server');

  const sqlPath = path.join(__dirname, 'legalcoop-api-node', 'migrations', 'V076__settlement_negotiation.sql');
  const sql = readFileSync(sqlPath, 'utf-8');

  // Upload SQL file
  const remotePath = '/tmp/v076.sql';
  await ssh.execCommand(`cat > ${remotePath}`, { stdin: sql });
  console.log('Uploaded V076 SQL');

  // Execute
  const result = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -f ${remotePath}`);
  console.log('STDOUT:', result.stdout);
  if (result.stderr) { console.log('STDERR:', result.stderr); }
  console.log('V076 migration applied.');

  ssh.dispose();
}

main().catch(e => { console.error(e); process.exit(1); });
