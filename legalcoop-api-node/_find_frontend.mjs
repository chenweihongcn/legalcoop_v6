import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

// Find where frontend is served from
const r1 = await ssh.execCommand('grep -r "root\\|alias" /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ 2>/dev/null | head -20');
console.log('=== Nginx roots ===');
console.log(r1.stdout || r1.stderr);

// Find where dist assets actually live
const r2 = await ssh.execCommand('find / -name "CaseDetailView*.js" -type f 2>/dev/null | head -5');
console.log('=== CaseDetailView location ===');
console.log(r2.stdout || '(not found)');

const r3 = await ssh.execCommand('find / -name "InterestCalcView*.js" -type f 2>/dev/null | head -5');
console.log('=== InterestCalcView location ===');
console.log(r3.stdout || '(not found)');

// Check auto_deploy.mjs to see where it copies frontend
const r4 = await ssh.execCommand('cat /opt/legalcoop/api/auto_deploy.mjs 2>/dev/null | head -5 || echo "not found at /opt/legalcoop/api"');
console.log('=== Deploy script ===');
console.log(r4.stdout);

ssh.dispose();
