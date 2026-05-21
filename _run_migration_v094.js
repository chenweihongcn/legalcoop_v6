const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
const ssh = new NodeSSH();
const HOST = 'legalcoop.cn';

async function main() {
  await ssh.connect({ host: HOST, port: 22, username: 'root', password: 'Ckp800810', readyTimeout: 60000, keepaliveInterval: 5000 });
  console.log('[1/3] Connected');

  // Upload migration
  await ssh.putFile(
    'I:/LegalCoop_v6/legalcoop-api-node/migrations/V094__due_diligence_fields.sql',
    '/tmp/V094__due_diligence_fields.sql'
  );
  console.log('[2/3] Migration uploaded');

  // Run migration
  const r = await ssh.execCommand('sudo -u postgres psql -d legalcoop -f /tmp/V094__due_diligence_fields.sql');
  console.log('STDOUT:', r.stdout);
  if (r.stderr) console.log('STDERR:', r.stderr);

  // Verify columns
  const v = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='cases' AND column_name IN ('interest_amount','penalty_amount','execution_basis_no','due_diligence_memo') ORDER BY column_name"`);
  console.log('[3/3] Verify:', v.stdout);

  ssh.dispose();
}
main().catch(e => { console.error(e); process.exit(1); });
