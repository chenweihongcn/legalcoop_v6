import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();

async function run() {
  try {
    console.log('Connecting to legalcoop.cn...');
    await ssh.connect({
      host: 'legalcoop.cn',
      username: 'root',
      password: 'Ckp800810'
    });
    console.log('Connected!');

    // 1. Upload Frontend Dist
    console.log('Uploading frontend dist.zip...');
    await ssh.putFile('I:/LegalCoop_v6/legalcoop-web/dist.zip', '/opt/legalcoop/legalcoop-web/dist.zip');
    console.log('Unzipping frontend...');
    await ssh.execCommand('cd /opt/legalcoop/legalcoop-web && rm -rf dist-old && mv dist dist-old || true && unzip dist.zip -d dist_tmp && mv dist_tmp/dist dist && rm -rf dist_tmp && rm dist.zip', { cwd: '/opt/legalcoop/legalcoop-web' });
    console.log('Frontend deployed.');

    // 2. Upload Backend Server
    console.log('Uploading server.mjs...');
    await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/server.mjs', '/opt/legalcoop/legalcoop-api-node/server.mjs');

    // 3. Upload DB Migration
    console.log('Uploading V017 migration...');
    await ssh.putFile('I:/LegalCoop_v6/legalcoop-api-node/migrations/V017__create_case_preservations.sql', '/tmp/V017__create_case_preservations.sql');
    
    // 4. Exec DB Migration
    console.log('Executing DB Migration...');
    const dbRes = await ssh.execCommand('psql -U legalcoop -d legalcoop -f /tmp/V017__create_case_preservations.sql');
    console.log('DB Migration Log:', dbRes.stdout, dbRes.stderr);

    // 5. Restart API
    console.log('Restarting PM2 API...');
    const pm2Res = await ssh.execCommand('pm2 restart legalcoop-api', { cwd: '/opt/legalcoop/legalcoop-api-node' });
    console.log('PM2:', pm2Res.stdout);

    console.log('DEPLOYMENT COMPLETE!');
  } catch (err) {
    console.error('Deployment Failed:', err);
  } finally {
    ssh.dispose();
  }
}

run();
