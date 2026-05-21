const { Client } = require('ssh2');
const conn = new Client();

function exec(cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('data', d => out += d);
      stream.stderr.on('data', d => out += d);
      stream.on('close', () => resolve(out));
    });
  });
}

conn.on('ready', async () => {
  console.log('=== 查找 Node.js 进程 ===');
  console.log(await exec('ps aux | grep node | grep -v grep'));

  console.log('=== 查找 Java 进程 ===');
  console.log(await exec('ps aux | grep java | grep -v grep'));

  console.log('=== systemd 服务 ===');
  console.log(await exec('ls /etc/systemd/system/legalcoop* 2>/dev/null || echo "无 systemd 服务"'));

  console.log('=== PM2 ===');
  console.log(await exec('pm2 list 2>/dev/null || echo "无 PM2"'));

  console.log('=== Nginx 状态 ===');
  console.log(await exec('nginx -t 2>&1'));

  conn.end();
});

conn.connect({ host: process.env.PROD_SSH_HOST, port: 22, username: process.env.PROD_SSH_USER, password: process.env.PROD_SSH_PASSWORD });
