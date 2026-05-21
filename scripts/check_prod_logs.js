const { Client } = require('ssh2');
const conn = new Client();

function exec(cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('data', d => { out += d; process.stdout.write(d); });
      stream.stderr.on('data', d => { out += d; });
      stream.on('close', (code) => resolve({ code, out }));
    });
  });
}

conn.on('ready', async () => {
  console.log('=== PM2 日志 (最后30行) ===');
  await exec('pm2 logs legalcoop-api --lines 30 --nostream');

  console.log('\n=== PM2 状态 ===');
  await exec('pm2 list');

  console.log('\n=== 重试 API 调用 ===');
  const r = await exec('curl -s -w "\\nHTTP_CODE:%{http_code}" http://localhost:3000/api/tenant/cases 2>&1');
  console.log('\nResult:', r.out.trim());

  console.log('\n=== Node.js 环境文件 ===');
  await exec('cat /etc/legalcoop/legalcoop-node.env 2>/dev/null || echo "不存在"');

  console.log('\n=== PM2 ecosystem ===');
  await exec('cat /opt/legalcoop/legalcoop-api-node/ecosystem.config.* 2>/dev/null; cat /opt/legalcoop/ecosystem.config.* 2>/dev/null; ls /opt/legalcoop/legalcoop-api-node/*.config.* 2>/dev/null || echo "无 ecosystem"');

  conn.end();
});

conn.connect({ host: process.env.PROD_SSH_HOST, port: 22, username: process.env.PROD_SSH_USER, password: process.env.PROD_SSH_PASSWORD });
