/**
 * 部署更新后的 API 代码到生产服务器
 * 1. 备份原有文件
 * 2. 上传新文件
 * 3. 重启 PM2
 * 4. 验证
 */
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');

const conn = new Client();
const REMOTE_DIR = '/opt/legalcoop/legalcoop-api-node';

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

function sftpUpload(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    const rs = fs.createReadStream(localPath);
    const ws = sftp.createWriteStream(remotePath);
    ws.on('close', () => {
      console.log(`  ✅ ${path.basename(localPath)} → ${remotePath}`);
      resolve();
    });
    ws.on('error', reject);
    rs.pipe(ws);
  });
}

conn.on('ready', async () => {
  console.log('✅ SSH 连接成功\n');

  // 备份
  console.log('── 备份原有文件 ──');
  await exec(`cp ${REMOTE_DIR}/vite-config-bundle.mjs ${REMOTE_DIR}/vite-config-bundle.mjs.bak.$(date +%Y%m%d%H%M)`);
  await exec(`cp ${REMOTE_DIR}/server.mjs ${REMOTE_DIR}/server.mjs.bak.$(date +%Y%m%d%H%M)`);
  console.log('✅ 备份完成\n');

  // 上传
  console.log('── 上传新文件 ──');
  const sftp = await new Promise((res, rej) => conn.sftp((e, s) => e ? rej(e) : res(s)));

  const bundlePath = path.join(__dirname, '..', 'legalcoop-api-node', 'vite-config-bundle.mjs');
  const serverPath = path.join(__dirname, '..', 'legalcoop-api-node', 'server.mjs');

  await sftpUpload(sftp, bundlePath, `${REMOTE_DIR}/vite-config-bundle.mjs`);
  await sftpUpload(sftp, serverPath, `${REMOTE_DIR}/server.mjs`);
  console.log('');

  // 重启
  console.log('── 重启 PM2 ──');
  await exec('pm2 restart legalcoop-api');
  console.log('');

  // 等待启动
  await new Promise(r => setTimeout(r, 4000));

  // 验证
  console.log('── 验证服务 ──');
  await exec('pm2 list');
  console.log('');

  const r = await exec('curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/tenant/cases 2>&1');
  console.log('\nAPI health check: HTTP', r.out.trim());

  console.log('\n✅ 部署完成');
  conn.end();
});

conn.connect({ host: process.env.PROD_SSH_HOST, port: 22, username: process.env.PROD_SSH_USER, password: process.env.PROD_SSH_PASSWORD });
