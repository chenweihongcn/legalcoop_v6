// _run_migration_v091.js — V091 关联案件表迁移
const path = require('path');
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

(async () => {
  const localFile = path.join(__dirname, 'legalcoop-api-node', 'migrations', 'V091__case_relations_table.sql');
  const remoteFile = '/tmp/V091__case_relations_table.sql';
  try {
    const ssh = new NodeSSH();
    await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810', readyTimeout: 30000 });
    console.log('[SSH] Connected');

    await ssh.putFile(localFile, remoteFile);
    console.log('[UPLOAD] OK ->', remoteFile);

    const r = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -f ${remoteFile}`);
    console.log('[stdout]', r.stdout);
    if (r.stderr) console.log('[stderr]', r.stderr);

    await ssh.execCommand(`rm -f ${remoteFile}`);
    console.log('[DONE]');
    ssh.dispose();
  } catch (e) {
    console.error('[ERROR]', e.message);
    process.exit(1);
  }
})();
