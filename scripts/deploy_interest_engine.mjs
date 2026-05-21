import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const HOST = '120.26.150.161';
const USERNAME = 'root';
const PASSWORD = process.env.SSH_PASSWORD;
if (!PASSWORD) {
  console.error('FATAL: missing SSH_PASSWORD');
  process.exit(1);
}

const REMOTE_API_DIR = '/opt/legalcoop/legalcoop-api-node';
const REMOTE_WEB_DIR = '/opt/legalcoop/legalcoop-web';
const DB_EXEC = 'docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop';

function ssh(client, cmd) {
  return new Promise((resolve, reject) => {
    client.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      let errOut = '';
      stream.on('data', (d) => { out += d; });
      stream.stderr.on('data', (d) => { errOut += d; });
      stream.on('close', (code) => resolve({ code, out, errOut }));
    });
  });
}

function getSftp(client) {
  return new Promise((resolve, reject) => {
    client.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
}

function sftpPut(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(localPath, remotePath, (err) => err ? reject(err) : resolve());
  });
}

async function runMigration(client, fileName) {
  const local = join(ROOT, 'legalcoop-api-node', 'migrations', fileName);
  if (!existsSync(local)) throw new Error(`Missing migration: ${local}`);
  const sql = readFileSync(local, 'utf8');
  const cmd = `${DB_EXEC} <<'EOSQL'\n${sql}\nEOSQL`;
  const r = await ssh(client, cmd);
  if (r.code !== 0) {
    throw new Error(`Migration failed ${fileName}: ${r.errOut || r.out}`);
  }
  console.log(`  [OK] ${fileName}`);
}

async function main() {
  const conn = new Client();
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: USERNAME, password: PASSWORD });
  });

  console.log('Connected to server');

  // backup backend files
  await ssh(conn, `cp ${REMOTE_API_DIR}/vite-config-bundle.mjs ${REMOTE_API_DIR}/vite-config-bundle.mjs.bak.$(date +%Y%m%d%H%M%S) 2>/dev/null || true`);
  await ssh(conn, `cp ${REMOTE_API_DIR}/server.mjs ${REMOTE_API_DIR}/server.mjs.bak.$(date +%Y%m%d%H%M%S) 2>/dev/null || true`);

  const sftp = await getSftp(conn);

  // upload backend
  await sftpPut(sftp, join(ROOT, 'legalcoop-api-node', 'vite-config-bundle.mjs'), `${REMOTE_API_DIR}/vite-config-bundle.mjs`);
  await sftpPut(sftp, join(ROOT, 'legalcoop-api-node', 'server.mjs'), `${REMOTE_API_DIR}/server.mjs`);
  console.log('Uploaded backend bundle');

  // migrations
  const migrations = [
    'V023__create_delay_interest_module.sql',
    'V024__delay_interest_hardening.sql',
    'V025__subject_profile_model_v17.sql',
    'V026__stage_gate_dictionary.sql',
    'V027__interest_engine_unification.sql',
    'V028__settlement_agreement_and_fx.sql',
    'V029__platform_system_config.sql',
    'V030__interest_engine_lpr_float.sql',
    'V031__gate_case_type_filter.sql',
    'V032__stage_experience_items.sql',
    'V033__ensure_case_tasks_table.sql',
    'V034__retrospectives_extra_columns.sql',
    'V035__dedup_experience_items.sql'
  ];
  console.log('Applying migrations...');
  for (const m of migrations) {
    await runMigration(conn, m);
  }

  // restart backend
  const restart = await ssh(conn, 'pm2 restart legalcoop-api 2>&1 || systemctl restart legalcoop-api 2>&1');
  console.log(restart.out.trim() || restart.errOut.trim());

  // package and upload frontend dist
  const webDir = join(ROOT, 'legalcoop-web');
  execSync('tar.exe -czf dist.tar.gz dist', { cwd: webDir, stdio: 'inherit' });
  await sftpPut(sftp, join(webDir, 'dist.tar.gz'), `${REMOTE_WEB_DIR}/dist.tar.gz`);
  await ssh(conn, `cd ${REMOTE_WEB_DIR} && tar -xzf dist.tar.gz && rm -f dist.tar.gz`);
  console.log('Uploaded frontend dist');

  sftp.end();

  // health check
  const health = await ssh(conn, 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/auth/login');
  const fx = await ssh(conn, 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/platform/fx-rates');
  const sysconf = await ssh(conn, 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/platform/system-config/TUSHARE_TOKEN');
  console.log(`Health /api/auth/login -> ${health.out.trim()}`);
  console.log(`Health /api/platform/fx-rates -> ${fx.out.trim()}`);
  console.log(`Health /api/platform/system-config -> ${sysconf.out.trim()}`);

  conn.end();
}

main().catch((e) => {
  console.error('DEPLOY FAILED:', e.message || e);
  process.exit(1);
});
