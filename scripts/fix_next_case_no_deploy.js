const { Client } = require('ssh2');
const fs = require('fs');
const conn = new Client();

const sql = fs.readFileSync(require('path').join(__dirname, 'fix_next_case_no.sql'), 'utf8');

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

  // 上传修复 SQL
  await new Promise((res, rej) => {
    conn.sftp((err, sftp) => {
      if (err) return rej(err);
      sftp.writeFile('/tmp/fix_next_case_no.sql', sql, err => {
        if (err) return rej(err);
        console.log('✅ SQL 已上传\n');
        res();
      });
    });
  });

  // 执行
  console.log('── 修复 next_case_no 函数 ──');
  const r = await exec('docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -v ON_ERROR_STOP=1 < /tmp/fix_next_case_no.sql');
  console.log('\nexit code:', r.code);

  // 验证
  console.log('\n── 验证 ──');
  await exec("docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \"SELECT pg_get_functiondef(oid) FROM pg_proc WHERE proname='next_case_no'\"");

  // 重启
  console.log('\n── 重启 PM2 ──');
  await exec('pm2 restart legalcoop-api');

  conn.end();
});

conn.connect({ host: process.env.PROD_SSH_HOST, port: 22, username: process.env.PROD_SSH_USER, password: process.env.PROD_SSH_PASSWORD });
