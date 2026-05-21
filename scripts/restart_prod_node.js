const { Client } = require('ssh2');
const conn = new Client();

function exec(cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('data', d => out += d);
      stream.stderr.on('data', d => out += d);
      stream.on('close', (code) => resolve({ code, out }));
    });
  });
}

conn.on('ready', async () => {
  console.log('=== 重启 PM2 legalcoop-api ===');
  const r = await exec('pm2 restart legalcoop-api');
  console.log(r.out);

  // 等待启动
  await new Promise(res => setTimeout(res, 3000));

  console.log('=== 验证服务状态 ===');
  const s = await exec('pm2 list');
  console.log(s.out);

  console.log('=== 测试 API 可达 ===');
  const t = await exec('curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/tenant/cases 2>&1');
  console.log('HTTP status:', t.out);

  conn.end();
});

conn.connect({ host: process.env.PROD_SSH_HOST, port: 22, username: process.env.PROD_SSH_USER, password: process.env.PROD_SSH_PASSWORD });
