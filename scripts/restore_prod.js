const { Client } = require('ssh2');
const conn = new Client();

function exec(cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('data', d => { out += d; process.stdout.write(d); });
      stream.stderr.on('data', d => { out += d; process.stderr.write(d); });
      stream.on('close', (code) => resolve({ code, out }));
    });
  });
}

conn.on('ready', async () => {
  console.log('✅ SSH 连接成功\n');

  // 1: 恢复备份
  console.log('── 恢复旧 bundle ──');
  await exec('ls -la /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs.bak.* /opt/legalcoop/legalcoop-api-node/server.mjs.bak.* 2>/dev/null');
  
  // 找最旧的备份（原始的生产版本）
  const r = await exec('ls -t /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs.bak.* 2>/dev/null | tail -1');
  const oldBackup = r.out.trim();
  console.log('恢复自:', oldBackup);
  
  if (oldBackup) {
    await exec(`cp "${oldBackup}" /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs`);
    console.log('✅ bundle 已恢复');
  }

  const r2 = await exec('ls -t /opt/legalcoop/legalcoop-api-node/server.mjs.bak.* 2>/dev/null | tail -1');
  const oldServer = r2.out.trim();
  if (oldServer) {
    await exec(`cp "${oldServer}" /opt/legalcoop/legalcoop-api-node/server.mjs`);
    console.log('✅ server.mjs 已恢复');
  }

  // 2: 重启
  console.log('\n── 重启 PM2 ──');
  await exec('pm2 restart legalcoop-api');

  await new Promise(r => setTimeout(r, 5000));

  // 3: 验证
  console.log('\n── 验证 ──');
  await exec('pm2 list');
  const h = await exec('curl -s -w "\\nHTTP:%{http_code}" http://localhost:3000/api/tenant/cases 2>&1');
  console.log('\nHealth:', h.out.trim().split('\n').pop());

  // 4: 看旧 bundle 的前 20 行
  console.log('\n── 旧 bundle 前20行 ──');
  await exec('head -20 /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs');

  conn.end();
});

conn.connect({ host: process.env.PROD_SSH_HOST, port: 22, username: process.env.PROD_SSH_USER, password: process.env.PROD_SSH_PASSWORD });
