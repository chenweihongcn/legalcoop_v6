const { NodeSSH } = require('node-ssh');
(async () => {
  const ssh = new NodeSSH();
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  
  // Flush old logs and check fresh
  let r = await ssh.execCommand('pm2 flush legalcoop-api 2>&1');
  console.log('flushed logs:', r.stdout?.slice(0, 100));
  
  // Reload PM2 to ensure latest code
  r = await ssh.execCommand('pm2 reload legalcoop-api 2>&1');
  console.log('reloaded:', r.stdout?.includes('✓'));
  
  // Wait for startup
  r = await ssh.execCommand('sleep 3 && pm2 status 2>&1 | grep legalcoop-api');
  console.log('status:', r.stdout);
  
  // Hit a few endpoints to generate traffic
  r = await ssh.execCommand(`curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/api/health`);
  console.log('health:', r.stdout);
  
  // Now check for fresh errors
  r = await ssh.execCommand('pm2 logs legalcoop-api --lines 20 --nostream 2>&1 | grep -i "error\\|ERR\\|500\\|fail" | head -10');
  console.log('\n=== Fresh errors after reload ===');
  console.log(r.stdout || '(no errors)');
  
  ssh.dispose();
})();
