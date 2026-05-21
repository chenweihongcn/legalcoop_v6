const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
const path = require('path');

const HOST = 'legalcoop.cn';
const USER = 'root';
const PASS = 'Ckp800810';
const SQL_LOCAL = path.join(__dirname, 'legalcoop-api-node', 'migrations', 'V099__subject_relations_happened_at.sql');
const SQL_REMOTE = '/tmp/V099__subject_relations_happened_at.sql';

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
    // Verify column exists
    const v = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='subject_relations' AND column_name='happened_at'"`);
    console.log('[3/3] Verify:', v.stdout.trim() || 'NOT FOUND');
    ssh.dispose();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
