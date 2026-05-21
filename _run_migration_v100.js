const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
const path = require('path');

const HOST = 'legalcoop.cn';
const USER = 'root';
const PASS = 'Ckp800810';
const SQL_LOCAL = path.join(__dirname, 'legalcoop-api-node', 'migrations', 'V100__graph_test_data.sql');
const SQL_REMOTE = '/tmp/V100__graph_test_data.sql';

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
    // Verify data
    const v = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT count(*) FROM tenant_app.subjects WHERE id LIKE 'TSUB-%'"`);
    console.log('[3/3] Test subjects count:', v.stdout.trim());
    const v2 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT count(*) FROM tenant_app.case_assets WHERE id LIKE 'TAST-%'"`);
    console.log('[3/3] Test assets count:', v2.stdout.trim());
    const v3 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT count(*) FROM tenant_app.subject_relations WHERE case_id='CASE-K32222MR'"`);
    console.log('[3/3] Subject relations count:', v3.stdout.trim());
    const v4 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT count(*) FROM tenant_app.asset_relations WHERE case_id='CASE-K32222MR'"`);
    console.log('[3/3] Asset relations count:', v4.stdout.trim());
    ssh.dispose();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
