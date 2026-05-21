// _diag_pm2_error_v091.js — 抓取 PM2 error log 与 health 响应
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

(async () => {
  try {
    const ssh = new NodeSSH();
    await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810', readyTimeout: 30000 });
    console.log('[SSH] Connected');

    const commands = [
      ['health', "curl -sS http://localhost:3000/api/health || true"],
      ['pm2-err', 'pm2 logs legalcoop-api --lines 80 --nostream --err 2>&1 | tail -80'],
      ['pm2-out', 'pm2 logs legalcoop-api --lines 40 --nostream --out 2>&1 | tail -40'],
      ['error-log-file', 'tail -80 /root/.pm2/logs/legalcoop-api-error.log 2>&1 || true'],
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
