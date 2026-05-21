const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
const path = require('path');

const HOST = 'legalcoop.cn';
const USER = 'root';
const PASS = 'Ckp800810';

const MIGRATIONS = [
  {
    local: path.join(__dirname, 'legalcoop-api-node', 'migrations', 'V101__platform_workflow_config_center.sql'),
    remote: '/tmp/V101__platform_workflow_config_center.sql',
  },
  {
    local: path.join(__dirname, 'legalcoop-api-node', 'migrations', 'V102__platform_rate_config_center.sql'),
    remote: '/tmp/V102__platform_rate_config_center.sql',
  },
];

(async () => {
  const ssh = new NodeSSH();
  try {
    await ssh.connect({ host: HOST, username: USER, password: PASS, readyTimeout: 60000, keepaliveInterval: 5000 });
    console.log('[1/5] Connected');

    for (const m of MIGRATIONS) {
      console.log(`Uploading ${path.basename(m.local)} ...`);
      await ssh.putFile(m.local, m.remote);
      console.log(`Applying ${path.basename(m.local)} ...`);
      const r = await ssh.execCommand(`sudo -u postgres psql -v ON_ERROR_STOP=1 -d legalcoop -f ${m.remote}`);
      if (r.stdout) console.log('STDOUT:', r.stdout);
      if (r.stderr) console.log('STDERR:', r.stderr);
    }

    console.log('[4/5] Verifying tables ...');
    const v = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "
      SELECT table_schema || '.' || table_name
      FROM information_schema.tables
      WHERE table_schema='platform_app'
        AND table_name IN ('workflow_template_versions','workflow_template_release_jobs','rate_pattern_versions','rate_pattern_release_jobs')
      ORDER BY table_name;
    "`);
    console.log('TABLES:', v.stdout.trim());

    const v2 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "
      SELECT 'workflow_versions=' || count(*) FROM platform_app.workflow_template_versions
      UNION ALL
      SELECT 'rate_versions=' || count(*) FROM platform_app.rate_pattern_versions;
    "`);
    console.log('[5/5] Seed counts:', v2.stdout.trim());

    ssh.dispose();
    console.log('Platform config center migrations complete');
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
