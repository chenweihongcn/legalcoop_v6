// _diag_pm2_restart_v091.js — 查看 PM2 重启原因与最新日志
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

(async () => {
  try {
    const ssh = new NodeSSH();
    await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810', readyTimeout: 30000 });
    console.log('[SSH] Connected');

    const commands = [
      ['pm2-jlist', 'pm2 jlist'],
      ['pm2-describe', 'pm2 describe legalcoop-api 2>&1 | tail -80'],
      ['error-tail', 'tail -120 /root/.pm2/logs/legalcoop-api-error.log 2>&1'],
      ['out-tail', 'tail -80 /root/.pm2/logs/legalcoop-api-out.log 2>&1'],
      ['port-3000', 'ss -lntp | grep 3000 || true'],
    ];

    for (const [label, cmd] of commands) {
      console.log(`\n[${label}]`);
      const r = await ssh.execCommand(cmd, { execOptions: { timeout: 20000 } });
      if (r.stdout) console.log(r.stdout);
      if (r.stderr) console.log('[stderr]', r.stderr);
    }

    ssh.dispose();
  } catch (e) {
    console.error('[ERROR]', e.message);
    process.exit(1);
  }
})();
