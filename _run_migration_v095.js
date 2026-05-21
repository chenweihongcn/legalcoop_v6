const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
const ssh = new NodeSSH();
const HOST = 'legalcoop.cn';

async function main() {
  await ssh.connect({ host: HOST, port: 22, username: 'root', password: 'Ckp800810', readyTimeout: 60000, keepaliveInterval: 5000 });
  console.log('[1/3] Connected');

  // Upload migration
  await ssh.putFile(
    'I:/LegalCoop_v6/legalcoop-api-node/migrations/V095__fee_agreement_extension.sql',
    '/tmp/V095__fee_agreement_extension.sql'
  );
  console.log('[2/3] Migration uploaded');

  // Run migration
  const r = await ssh.execCommand('sudo -u postgres psql -d legalcoop -f /tmp/V095__fee_agreement_extension.sql');
  console.log('STDOUT:', r.stdout);
  if (r.stderr) console.log('STDERR:', r.stderr);

  // Verify columns
  const v = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_fee_agreements' AND column_name IN ('base_fee','minimum_fee','has_minimum_fee','payment_schedule','formula_template') ORDER BY column_name"`);
  console.log('[3/3] Verify:', v.stdout);

  ssh.dispose();
}
main().catch(e => { console.error(e); process.exit(1); });
