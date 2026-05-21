const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
const path = require('path');
const ssh = new NodeSSH();

(async () => {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('SSH connected');

  // 1. Upload frontend dist
  console.log('Uploading frontend dist...');
  const failed = [];
  const successful = [];
  await ssh.putDirectory(
    path.join(__dirname, 'legalcoop-web', 'dist'),
    '/opt/legalcoop/legalcoop-web/dist',
    {
      recursive: true,
      concurrency: 10,
      tick: (local, remote, err) => { if (err) failed.push(local); else successful.push(local); }
    }
  );
  console.log('Frontend: ' + successful.length + ' files uploaded, ' + failed.length + ' failed');
  if (failed.length) console.log('Failed:', failed.slice(0, 5));

  // 2. Upload backend bundle
  console.log('Uploading backend bundle...');
  await ssh.putFile(
    path.join(__dirname, 'legalcoop-api-node', 'vite-config-bundle.mjs'),
    '/opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs'
  );
  console.log('Backend bundle uploaded');

  // 3. PM2 restart
  console.log('Restarting PM2...');
  const r = await ssh.execCommand('cd /opt/legalcoop/legalcoop-api-node && pm2 restart legalcoop-api');
  console.log(r.stdout);
  if (r.stderr) console.log('stderr:', r.stderr);

  // 4. Wait and health check
  await new Promise(resolve => setTimeout(resolve, 3000));
  const hc = await ssh.execCommand('pm2 jlist');
  try {
    const apps = JSON.parse(hc.stdout);
    const app = apps.find(a => a.name === 'legalcoop-api');
    if (app) {
      console.log('PM2 status:', app.pm2_env.status, '| restarts:', app.pm2_env.restart_time, '| uptime:', Math.round((Date.now() - app.pm2_env.pm_uptime) / 1000) + 's');
    }
  } catch (e) {
    console.log('PM2 raw:', hc.stdout.slice(0, 200));
  }

  const curl = await ssh.execCommand("curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/api/health");
  console.log('Health check HTTP:', curl.stdout);

  ssh.dispose();
  console.log('Deploy complete!');
})().catch(e => { console.error(e); process.exit(1); });
