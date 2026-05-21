// _run_migration_v092.js — V092 系统自动事件日志表迁移
const path = require('path');
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

(async () => {
  const localFile = path.join(__dirname, 'legalcoop-api-node', 'migrations', 'V092__case_auto_events.sql');
  const remoteFile = '/tmp/V092__case_auto_events.sql';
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
