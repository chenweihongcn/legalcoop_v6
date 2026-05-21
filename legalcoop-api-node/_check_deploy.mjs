import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

// Check if new JS chunks exist
const r1 = await ssh.execCommand('ls -la /opt/legalcoop/frontend/dist/assets/InterestCalcView* 2>&1 | head -5');
console.log('=== InterestCalcView chunks ===');
console.log(r1.stdout || r1.stderr);

const r2 = await ssh.execCommand('ls -la /opt/legalcoop/frontend/dist/assets/FundTabView* 2>&1 | head -5');
console.log('=== FundTabView chunks (should not exist as separate chunk) ===');
console.log(r2.stdout || r2.stderr);

// Check CaseDetailView hash (contains FundTabView)
const r3 = await ssh.execCommand('ls -la /opt/legalcoop/frontend/dist/assets/CaseDetailView* 2>&1');
console.log('=== CaseDetailView chunk ===');
console.log(r3.stdout || r3.stderr);

// grep for 打开利息计算引擎 in deployed JS
const r4 = await ssh.execCommand('grep -l "打开利息计算引擎" /opt/legalcoop/frontend/dist/assets/*.js 2>&1');
console.log('=== Files containing 打开利息计算引擎 ===');
console.log(r4.stdout || r4.stderr);

// grep for goToInterestCalcEngine
const r5 = await ssh.execCommand('grep -l "goToInterestCalcEngine\\|interest-calc-unified" /opt/legalcoop/frontend/dist/assets/*.js 2>&1');
console.log('=== Files containing new unified endpoint ===');
console.log(r5.stdout || r5.stderr);

// Check nginx cache headers and PM2 uptime
const r6 = await ssh.execCommand('curl -sI https://legalcoop.cn/ 2>&1 | grep -iE "cache|etag|last-mod"');
console.log('=== Cache headers ===');
console.log(r6.stdout || '(none)');

const r7 = await ssh.execCommand('pm2 list --no-color 2>&1 | head -8');
console.log('=== PM2 ===');
console.log(r7.stdout);

ssh.dispose();
