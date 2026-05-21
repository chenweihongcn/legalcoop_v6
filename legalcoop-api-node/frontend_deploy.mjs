import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();

async function run() {
  try {
    console.log('=== Connecting to legalcoop.cn ===');
    await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
    console.log('Connected!');

    // ── Step 1: Frontend Deployment ──
    console.log('\n=== Step 1: Frontend Deployment ===');
    
    // Keep old assets for cache compatibility; only overwrite changed files
    console.log('Keeping existing dist for chunk backward compatibility...');
    await ssh.execCommand('mkdir -p /opt/legalcoop/legalcoop-web/dist /opt/legalcoop/legalcoop-web/dist/assets');
    
    // Upload entire dist directory recursively
    console.log('Uploading dist directory...');
    await ssh.putDirectory('I:/LegalCoop_v6/legalcoop-web/dist', '/opt/legalcoop/legalcoop-web/dist', {
      recursive: true,
      concurrency: 5,
      tick: (localPath, remotePath, error) => {
        if (error) console.error('  FAIL:', localPath, error.message);
      }
    });

    console.log('\n=== Step 2: Nginx Verification ===');
    const nginxTest = await ssh.execCommand('nginx -t 2>&1');
    console.log('Nginx config test:', nginxTest.stdout, nginxTest.stderr);
    
    // Test if the site responds
    const curlTest = await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" http://localhost/ 2>&1');
    console.log('HTTP status code for localhost:', curlTest.stdout);

    console.log('\n=== FRONTEND DEPLOYMENT COMPLETE ===');
  } catch (err) {
    console.error('DEPLOYMENT FAILED:', err);
  } finally {
    ssh.dispose();
  }
}

run();
