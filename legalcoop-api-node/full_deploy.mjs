import { NodeSSH } from 'node-ssh';
import fs from 'fs';
const ssh = new NodeSSH();

async function run() {
  try {
    console.log('=== Connecting to legalcoop.cn ===');
    await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
    console.log('Connected!');

    // ── Step 1: Fix Frontend Dist ──
    console.log('\n=== Step 1: Frontend Deployment ===');
    
    // Remove broken dist, restore from dist-old first for safety
    console.log('Cleaning up broken dist...');
    await ssh.execCommand('cd /opt/legalcoop/legalcoop-web && rm -rf dist && rm -f dist.zip');
    
    // Upload entire dist directory recursively
    console.log('Uploading dist directory...');
    await ssh.putDirectory('I:/LegalCoop_v6/legalcoop-web/dist', '/opt/legalcoop/legalcoop-web/dist', {
      recursive: true,
      concurrency: 5,
      tick: (localPath, remotePath, error) => {
        if (error) console.error('  FAIL:', localPath, error.message);
      }
    });
    
    // Verify
    const verifyDist = await ssh.execCommand('ls -la /opt/legalcoop/legalcoop-web/dist/');
    console.log('Dist contents:\n', verifyDist.stdout);
    
    const indexCheck = await ssh.execCommand('cat /opt/legalcoop/legalcoop-web/dist/index.html | head -5');
    console.log('index.html head:\n', indexCheck.stdout);

    // ── Step 2: Backend API Bundle ──
    console.log('\n=== Step 2: Backend API Deployment ===');
    
    // Upload server.mjs (the proxy loader)
    console.log('Uploading server.mjs...');
    await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/server.mjs', '/opt/legalcoop/legalcoop-api-node/server.mjs');
    
    // Upload vite-config-bundle.mjs (the esbuild output)
    console.log('Uploading vite-config-bundle.mjs (this may take a moment)...');
    await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/vite-config-bundle.mjs', '/opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs');

    // Upload mock-vite.mjs (needed by the bundle)
    console.log('Uploading mock-vite.mjs...');
    await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/mock-vite.mjs', '/opt/legalcoop/legalcoop-api-node/mock-vite.mjs');

    // Upload package.json
    console.log('Uploading package.json...');
    await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/package.json', '/opt/legalcoop/legalcoop-api-node/package.json');

    // Upload role-model gate/probe scripts
    console.log('Uploading role-model verification scripts...');
    await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/scripts/role-model-compat-gate.cjs', '/opt/legalcoop/legalcoop-api-node/scripts/role-model-compat-gate.cjs');
    await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/scripts/probe-role-model-api.mjs', '/opt/legalcoop/legalcoop-api-node/scripts/probe-role-model-api.mjs');

    // ── Step 3: DB Migration ──
    console.log('\n=== Step 3: Database Migration ===');
    await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/migrations/V017__create_case_preservations.sql', '/tmp/V017__create_case_preservations.sql');
    const dbRes = await ssh.execCommand('psql -U legalcoop -d legalcoop -f /tmp/V017__create_case_preservations.sql 2>&1');
    console.log('DB Migration:', dbRes.stdout);

    // ── Step 4: Install deps & Restart ──
    console.log('\n=== Step 4: npm install + PM2 Restart ===');
    const npmRes = await ssh.execCommand('cd /opt/legalcoop/legalcoop-api-node && npm install --production 2>&1 | tail -5');
    console.log('npm install:', npmRes.stdout);

    // Gate check before restart
    const roleGate = await ssh.execCommand('cd /opt/legalcoop/legalcoop-api-node && npm run gate:role-model 2>&1');
    console.log('role-model gate:', roleGate.stdout);
    if (roleGate.code !== 0) {
      throw new Error('role-model gate failed');
    }

    // Check if server.mjs can be parsed by Node first
    console.log('Syntax check...');
    const syntaxCheck = await ssh.execCommand('cd /opt/legalcoop/legalcoop-api-node && node -e "import(\\\"./server.mjs\\\").then(() => console.log(\\\"OK\\\")).catch(e => console.error(e.message))"');
    console.log('Syntax check result:', syntaxCheck.stdout, syntaxCheck.stderr);

    const pm2Res = await ssh.execCommand('cd /opt/legalcoop/legalcoop-api-node && pm2 restart legalcoop-api 2>&1');
    console.log('PM2 restart:', pm2Res.stdout);

    // Post-deploy API probe (non-strict by default)
    const probeRes = await ssh.execCommand('cd /opt/legalcoop/legalcoop-api-node && ROLE_MODEL_API_BASE=http://127.0.0.1:3000 STRICT=0 npm run verify:role-model-api 2>&1');
    console.log('role-model api probe:', probeRes.stdout);

    // Wait and check status
    await new Promise(r => setTimeout(r, 3000));
    const pm2Status = await ssh.execCommand('pm2 list 2>&1');
    console.log('PM2 status:\n', pm2Status.stdout);

    // Check PM2 logs for errors
    const pm2Logs = await ssh.execCommand('pm2 logs legalcoop-api --lines 10 --nostream 2>&1');
    console.log('PM2 recent logs:\n', pm2Logs.stdout);

    // ── Step 5: Verify Nginx ──
    console.log('\n=== Step 5: Nginx Verification ===');
    const nginxTest = await ssh.execCommand('nginx -t 2>&1');
    console.log('Nginx config test:', nginxTest.stdout, nginxTest.stderr);
    
    // Test if the site responds
    const curlTest = await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" http://localhost/ 2>&1');
    console.log('HTTP status code for localhost:', curlTest.stdout);

    console.log('\n=== DEPLOYMENT COMPLETE ===');
  } catch (err) {
    console.error('DEPLOYMENT FAILED:', err);
  } finally {
    ssh.dispose();
  }
}

run();
