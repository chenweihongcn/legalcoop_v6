import { Client } from 'ssh2';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const HOST = '120.26.150.161';
const USERNAME = 'root';
const PASSWORD = process.env.SSH_PASSWORD;
if (!PASSWORD) { console.error('FATAL: 必须设置环境变量 SSH_PASSWORD'); process.exit(1); }

function ssh(client, cmd) {
  return new Promise((resolve, reject) => {
    client.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '', errOut = '';
      stream.on('data', d => out += d);
      stream.stderr.on('data', d => errOut += d);
      stream.on('close', (code) => resolve({ code, out, errOut }));
    });
  });
}

function getSftp(client) {
  return new Promise((resolve, reject) => {
    client.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
}

function sftpPutDir(client, localDir, remoteDir) {
  return new Promise((resolve, reject) => {
    client.sftp((err, sftp) => {
      if (err) return reject(err);
      sftp.readdo && console.log("Can't simply putDir with raw sfpt... implementing wrapper");
      // Node-ssh handles putDirectory easily, but ssh2 requires manual recursion or tar.
      // So instead of sftp, we'll zip it, upload, and unzip!
    });
  });
}

async function main() {
  const conn = new Client();
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: USERNAME, password: PASSWORD });
  });
  console.log('✅ SSH 连接成功');

  // Zip the dist folder locally
  const { execSync } = await import('child_process');
  console.log('Zipping dist folder...');
  execSync('tar.exe -czf dist.tar.gz dist', { cwd: join(ROOT, 'legalcoop-web') });
  
  const sftp = await getSftp(conn);

  // Upload Frontend
  console.log('Uploading dist.tar.gz...');
  await new Promise((res, rej) => sftp.fastPut(join(ROOT, 'legalcoop-web', 'dist.tar.gz'), '/opt/legalcoop/legalcoop-web/dist.tar.gz', err => err ? rej(err) : res()));
  
  console.log('Extracting on remote...');
  await ssh(conn, 'cd /opt/legalcoop/legalcoop-web && tar -xzf dist.tar.gz && rm dist.tar.gz');
  console.log('✅ Frontend updated');

  // Upload Backend Bundle
  console.log('Uploading backend bundle...');
  await new Promise((res, rej) => sftp.fastPut(join(ROOT, 'legalcoop-api-node', 'vite-config-bundle.mjs'), '/opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs', err => err ? rej(err) : res()));
  await new Promise((res, rej) => sftp.fastPut(join(ROOT, 'legalcoop-api-node', 'server.mjs'), '/opt/legalcoop/legalcoop-api-node/server.mjs', err => err ? rej(err) : res()));
  console.log('✅ Backend bundle updated');
  sftp.end();

  // Run Migration V019
  console.log('Running V019 Migration...');
  const v019Sql = readFileSync(join(ROOT, 'legalcoop-api-node', 'migrations', 'V019__fix_bank_statement_schema.sql'), 'utf8');
  // Use Base64 encoding to pipe sql across ssh perfectly
  const b64Sql = Buffer.from(v019Sql).toString('base64');
  const result = await ssh(conn, `echo "${b64Sql}" | base64 -d | docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop`);
  console.log(result.out);
  if (result.errOut) console.log('PG Error/Warn:', result.errOut);
  console.log('✅ Migration applied');

  console.log('Restarting services...');
  await ssh(conn, 'pm2 restart legalcoop-api || systemctl restart legalcoop-api');
  console.log('✅ Services restarted');
  
  conn.end();
}

main().catch(console.error);
