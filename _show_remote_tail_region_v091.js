const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

(async () => {
  try {
    const ssh = new NodeSSH();
    await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810', readyTimeout: 30000 });
    const r = await ssh.execCommand("nl -ba /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs | sed -n '22123,22210p'");
    if (r.stdout) console.log(r.stdout);
    if (r.stderr) console.log('[stderr]', r.stderr);
    ssh.dispose();
  } catch (e) {
    console.error('[ERROR]', e.message);
    process.exit(1);
  }
})();
