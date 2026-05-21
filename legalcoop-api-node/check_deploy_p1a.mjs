import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
// Check PM2 status
const pm2 = await ssh.execCommand('pm2 ls');
console.log('=== PM2 Status ===');
console.log(pm2.stdout);
// Check if V072 table exists
const db = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='tenant_app' AND table_name='case_execution_measures';"`);
console.log('=== V072 table check ===');
console.log(db.stdout);
// Quick health check
const health = await ssh.execCommand('curl -s http://localhost:3000/api/health 2>&1 | head -5');
console.log('=== Health ===');
console.log(health.stdout);
ssh.dispose();
