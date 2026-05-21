const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));

(async () => {
  const ssh = new NodeSSH();
  try {
    await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810', readyTimeout: 60000, keepaliveInterval: 5000 });

    const j = await ssh.execCommand("pm2 jlist");
    let app = null;
    try {
      const apps = JSON.parse(j.stdout || '[]');
      app = apps.find(a => a.name === 'legalcoop-api') || null;
    } catch {}

    console.log('PM2_APP_SCRIPT:', app?.pm2_env?.pm_exec_path || 'N/A');
    console.log('PM2_CWD:', app?.pm2_env?.pm_cwd || 'N/A');

    const grep = await ssh.execCommand("grep -n '/api/platform/config/workflows\\|/api/platform/config/rates\\|/api/platform/config/releases\\|/api/platform/config/audits' /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs | head -20");
    console.log('REMOTE_ROUTE_GREP:\n' + (grep.stdout || '(empty)'));
    if (grep.stderr) console.log('REMOTE_ROUTE_GREP_ERR:', grep.stderr);

    const localApi = await ssh.execCommand("for p in /api/platform/config/workflows /api/platform/config/rates /api/platform/config/releases /api/platform/config/audits; do code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000$p); echo \"$p => $code\"; done");
    console.log('LOCALHOST_CODES:\n' + (localApi.stdout || '(empty)'));

    const nginxApi = await ssh.execCommand("for p in /api/platform/config/workflows /api/platform/config/rates /api/platform/config/releases /api/platform/config/audits; do code=$(curl -s -o /dev/null -w '%{http_code}' https://legalcoop.cn$p); echo \"$p => $code\"; done");
    console.log('PUBLIC_CODES:\n' + (nginxApi.stdout || '(empty)'));

    ssh.dispose();
  } catch (e) {
    console.error('DIAG_ERROR:', e.message);
    process.exit(1);
  }
})();
