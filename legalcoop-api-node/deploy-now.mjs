import { Client } from 'ssh2';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

const HOST = '120.26.150.161';
const USER = 'root';
const PASS = 'Ckp800810';
const REMOTE_BASE = '/opt/legalcoop/legalcoop-api-node';
const REMOTE_WEB_DIST = '/opt/legalcoop/legalcoop-web/dist';

async function deploy() {
  const conn = new Client();
  
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: USER, password: PASS });
  });
  console.log('SSH connected');

  // SFTP upload
  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });

  async function upload(localPath, remotePath) {
    const data = readFileSync(localPath);
    await new Promise((resolve, reject) => {
      sftp.writeFile(remotePath, data, (err) => err ? reject(err) : resolve());
    });
    console.log(`  uploaded: ${remotePath} (${data.length} bytes)`);
  }

  // 1. Upload vite-config-bundle.mjs
  console.log('\n--- Uploading backend bundle ---');
  await upload(
    join(process.cwd(), 'vite-config-bundle.mjs'),
    `${REMOTE_BASE}/vite-config-bundle.mjs`
  );

  // 2. Upload dist files
  console.log('\n--- Uploading frontend dist ---');
  const distDir = join(process.cwd(), '..', 'legalcoop-web', 'dist');

  const exec = (cmd) => new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('data', (d) => out += d);
      stream.stderr.on('data', (d) => out += d);
      stream.on('close', () => resolve(out.trim()));
    });
  });

  async function syncDist(targetDistDir) {
    await exec(`mkdir -p ${targetDistDir}/assets`);
    await upload(join(distDir, 'index.html'), `${targetDistDir}/index.html`);
    await exec(`rm -rf ${targetDistDir}/assets/*`);

    const assetsDir = join(distDir, 'assets');
    const files = readdirSync(assetsDir);
    for (const f of files) {
      await upload(join(assetsDir, f), `${targetDistDir}/assets/${f}`);
    }
    return files.length;
  }

  const apiNodeAssetCount = await syncDist(`${REMOTE_BASE}/dist`);
  console.log(`  synced ${apiNodeAssetCount} assets -> ${REMOTE_BASE}/dist`);

  const webAssetCount = await syncDist(REMOTE_WEB_DIST);
  console.log(`  synced ${webAssetCount} assets -> ${REMOTE_WEB_DIST}`);

  // 3. Restart PM2
  console.log('\n--- Restarting PM2 ---');
  const restartOut = await exec(`cd ${REMOTE_BASE} && pm2 restart ecosystem.config.cjs`);
  console.log(restartOut);

  // 4. Health check
  console.log('\n--- Health check ---');
  const health = await exec('sleep 2 && curl -s http://localhost:3000/api/health');
  console.log(health);

  sftp.end();
  conn.end();
  console.log('\nDeploy complete!');
}

deploy().catch(err => { console.error('Deploy failed:', err); process.exit(1); });
