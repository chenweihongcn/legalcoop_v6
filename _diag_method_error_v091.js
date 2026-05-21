const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

(async () => {
  try {
    const ssh = new NodeSSH();
    await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810', readyTimeout: 30000 });
    const r = await ssh.execCommand("grep -A 6 -B 1 'ReferenceError: method is not defined' /root/.pm2/logs/legalcoop-api-error.log | tail -40");
    if (r.stdout) console.log(r.stdout);
    if (r.stderr) console.log('[stderr]', r.stderr);
    ssh.dispose();
  } catch (e) {
    console.error('[ERROR]', e.message);
    process.exit(1);
  }
})();
