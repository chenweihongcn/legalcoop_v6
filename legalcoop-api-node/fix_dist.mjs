import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();

async function run() {
  try {
    await ssh.connect({
      host: 'legalcoop.cn',
      username: 'root',
      password: 'Ckp800810'
    });
    
    // Check dist directory
    const lsRes = await ssh.execCommand('ls -la /opt/legalcoop/legalcoop-web/dist_tmp || ls -la /opt/legalcoop/legalcoop-web/');
    console.log('LS Output:', lsRes.stdout, lsRes.stderr);

    // Fix it if dist_tmp still exists (meaning mv dist_tmp/dist dist failed)
    const fixRes = await ssh.execCommand('cd /opt/legalcoop/legalcoop-web && mv dist_tmp dist || echo "no dist_tmp"', { cwd: '/opt/legalcoop/legalcoop-web' });
    console.log('Fix Output:', fixRes.stdout, fixRes.stderr);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    ssh.dispose();
  }
}
run();
