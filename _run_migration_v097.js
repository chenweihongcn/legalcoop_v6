const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
const fs = require('fs');
const path = require('path');

const HOST = 'legalcoop.cn';
const USER = 'root';
const PASS = 'Ckp800810';
const SQL_LOCAL = path.join(__dirname, 'legalcoop-api-node', 'migrations', 'V097__subject_relations_legal_fields.sql');
const SQL_REMOTE = '/tmp/V097__subject_relations_legal_fields.sql';

(async () => {
  const ssh = new NodeSSH();
  try {
    await ssh.connect({ host: HOST, username: USER, password: PASS, readyTimeout: 60000, keepaliveInterval: 5000 });
    console.log('[1/3] Connected');
    await ssh.putFile(SQL_LOCAL, SQL_REMOTE);
    console.log('[2/3] Migration uploaded');
    const r = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -f ${SQL_REMOTE}`);
    if (r.stdout) console.log('STDOUT:', r.stdout);
    if (r.stderr) console.log('STDERR:', r.stderr);
    // Verify
    const v = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='subject_relations' AND column_name IN ('legal_basis','document_ref') ORDER BY column_name"`);
    console.log('[3/3] Verify:', v.stdout.trim());
    ssh.dispose();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
