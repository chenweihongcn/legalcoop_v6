const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
const path = require('path');

const HOST = 'legalcoop.cn';
const USER = 'root';
const PASS = 'Ckp800810';
const SQL_LOCAL = path.join(__dirname, 'legalcoop-api-node', 'migrations', 'V101__backfill_shadow_clues.sql');
const SQL_REMOTE = '/tmp/V101__backfill_shadow_clues.sql';

(async () => {
  const ssh = new NodeSSH();
  try {
    await ssh.connect({ host: HOST, username: USER, password: PASS, readyTimeout: 60000, keepaliveInterval: 5000 });
    console.log('[1/4] Connected');
    await ssh.putFile(SQL_LOCAL, SQL_REMOTE);
    console.log('[2/4] Migration uploaded');
    const r = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -f ${SQL_REMOTE}`);
    if (r.stdout) console.log('STDOUT:', r.stdout);
    if (r.stderr) console.log('STDERR:', r.stderr);
    // Verify backfill
    const v = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT source_type, count(*) FROM tenant_app.case_clue GROUP BY source_type ORDER BY source_type"`);
    console.log('[3/4] Clue distribution:', v.stdout.trim());
    const v2 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT count(*) FROM tenant_app.case_assets WHERE source_clue_id IS NOT NULL"`);
    console.log('[4/4] Assets with clue link:', v2.stdout.trim());
    ssh.dispose();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
