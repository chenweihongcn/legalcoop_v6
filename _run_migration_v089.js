const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');
const fs = require('fs');
const path = require('path');

(async () => {
  const ssh = new NodeSSH();
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('SSH connected');

  const sqlPath = path.join(__dirname, 'legalcoop-api-node', 'migrations', 'V089__investigation_branch_tasks.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  // Upload SQL
  await ssh.execCommand(`cat > /tmp/v089.sql << 'EOSQL'\n${sql}\nEOSQL`);
  console.log('SQL uploaded');

  // Execute as postgres superuser
  const result = await ssh.execCommand(
    `sudo -u postgres psql -d legalcoop -f /tmp/v089.sql`
  );
  console.log('STDOUT:', result.stdout);
  if (result.stderr) console.log('STDERR:', result.stderr);

  // Cleanup
  await ssh.execCommand('rm -f /tmp/v089.sql');
  ssh.dispose();
  console.log('Migration V089 done');
})().catch(e => { console.error(e); process.exit(1); });
