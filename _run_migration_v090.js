// _run_migration_v090.js — V090 来源追溯迁移
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

(async () => {
  try {
    const ssh = new NodeSSH();
    await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810', readyTimeout: 30000 });
    console.log('[SSH] Connected');

    const cmd = `sudo -u postgres psql -d legalcoop -c "ALTER TABLE tenant_app.case_claim_items ADD COLUMN IF NOT EXISTS source_reference JSONB DEFAULT '{}'::jsonb"`;
    const r = await ssh.execCommand(cmd);
    console.log('[stdout]', r.stdout);
    if (r.stderr) console.log('[stderr]', r.stderr);
    console.log('[DONE]');
    ssh.dispose();
  } catch (e) {
    console.error('[ERROR]', e.message);
    process.exit(1);
  }
})();
