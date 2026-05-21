// Run V088 migration on production
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');
const fs = require('fs');
const path = require('path');

(async () => {
  const ssh = new NodeSSH();
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('[SSH] Connected');

  const sqlPath = path.join(__dirname, 'legalcoop-api-node/migrations/V088__node_tasks_and_gate_control.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  // Upload SQL file
  await ssh.putFile(sqlPath, '/tmp/V088.sql');
  console.log('[SSH] SQL uploaded');

  // Execute
  const result = await ssh.execCommand(
    `cd /opt/legalcoop/legalcoop-api-node && PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop -f /tmp/V088.sql 2>&1`
  );
  console.log('[SQL stdout]', result.stdout);
  if (result.stderr) console.log('[SQL stderr]', result.stderr);
  console.log('[DONE] Exit code:', result.code);

  ssh.dispose();
})();
