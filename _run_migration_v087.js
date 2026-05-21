const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
(async () => {
  const ssh = new NodeSSH();
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('SSH connected');

  // First upload the migration file
  await ssh.putFile(
    require('path').join(__dirname, 'legalcoop-api-node', 'migrations', 'V087__workflow_templates_and_approvals.sql'),
    '/opt/legalcoop/legalcoop-api-node/migrations/V087__workflow_templates_and_approvals.sql'
  );
  console.log('Migration file uploaded');

  // Then run it
  const r = await ssh.execCommand(
    'PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop -f /opt/legalcoop/legalcoop-api-node/migrations/V087__workflow_templates_and_approvals.sql 2>&1'
  );
  console.log('STDOUT:', r.stdout);
  if (r.stderr) console.log('STDERR:', r.stderr);

  // Restart PM2
  const r2 = await ssh.execCommand('pm2 restart legalcoop-api 2>&1');
  console.log('PM2 restart:', r2.stdout);

  ssh.dispose();
  console.log('Done');
})();
