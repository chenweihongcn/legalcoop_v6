const { NodeSSH } = require(require('path').join('i:\\LegalCoop_v6', 'legalcoop-api-node', 'node_modules', 'node-ssh'));
(async () => {
  const ssh = new NodeSSH();
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('Connected, uploading seed SQL...');
  await ssh.putFile('i:\\LegalCoop_v6\\legalcoop-api-node\\seed_pboc_loan_rates.sql', '/tmp/seed_pboc_loan_rates.sql');
  console.log('Executing seed SQL...');
  const r = await ssh.execCommand('PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop -f /tmp/seed_pboc_loan_rates.sql 2>&1 | tail -5');
  console.log(r.stdout);
  if (r.stderr) console.log('stderr:', r.stderr);
  // Verify count
  const v = await ssh.execCommand("PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop -t -c \"SELECT COUNT(*) FROM platform_app.interest_rate_index_entries WHERE index_code LIKE 'PBOC_LOAN_%'\"");
  console.log('PBOC_LOAN rows:', v.stdout.trim());
  ssh.dispose();
})().catch(e => { console.error(e); process.exit(1); });
