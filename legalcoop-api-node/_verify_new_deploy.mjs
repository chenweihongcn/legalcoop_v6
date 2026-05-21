import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

// Check new hash files exist
const r1 = await ssh.execCommand('ls -la /opt/legalcoop/legalcoop-web/dist/assets/CaseDetailView-CCdYqE31.js 2>&1');
console.log('=== New CaseDetailView ===', r1.stdout || r1.stderr);

const r2 = await ssh.execCommand('ls -la /opt/legalcoop/legalcoop-web/dist/assets/InterestCalcView-NHU8NNrQ.js 2>&1');
console.log('=== New InterestCalcView ===', r2.stdout || r2.stderr);

// Check for the new text in deployed JS
const r3 = await ssh.execCommand('grep -c "打开利息计算引擎" /opt/legalcoop/legalcoop-web/dist/assets/CaseDetailView-CCdYqE31.js 2>&1');
console.log('=== "打开利息计算引擎" found ===', r3.stdout || r3.stderr);

const r4 = await ssh.execCommand('grep -c "interest-calc-unified" /opt/legalcoop/legalcoop-web/dist/assets/InterestCalcView-NHU8NNrQ.js 2>&1');
console.log('=== "interest-calc-unified" in InterestCalcView ===', r4.stdout || r4.stderr);

// Check index.html points to new hash
const r5 = await ssh.execCommand('grep -o "CaseDetailView-[^.]*\\.js" /opt/legalcoop/legalcoop-web/dist/index.html 2>&1');
console.log('=== index.html CaseDetailView ref ===', r5.stdout || '(not in index.html - lazy loaded)');

// Check which CaseDetailView files exist
const r6 = await ssh.execCommand('ls -lt /opt/legalcoop/legalcoop-web/dist/assets/CaseDetailView* 2>&1 | head -3');
console.log('=== Latest CaseDetailView files ===');
console.log(r6.stdout);

ssh.dispose();
