import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');
const ssh = new NodeSSH();

async function main() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  
  // Test the trial apply API
  let r = await ssh.execCommand(`curl -s -X POST http://localhost:3000/api/public/trial-apply -H "Content-Type: application/json" -d '{"tenantName":"诊断团队","slug":"diagtest001","contactName":"测试员","phone":"13800000000"}'`);
  console.log('=== TRIAL APPLY TEST ===');
  console.log(r.stdout || r.stderr);
  
  // Clean up if success
  if (r.stdout && r.stdout.includes('"OK"')) {
    try {
      const data = JSON.parse(r.stdout);
      const tid = data.data?.tenantId;
      if (tid) {
        r = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "SET app.platform_bypass='true'; DELETE FROM tenant_app.tenant_users WHERE tenant_id='${tid}'; DELETE FROM tenant_app.tenants WHERE tenant_id='${tid}'; DELETE FROM platform_app.tenants WHERE id='${tid}';"`);
        console.log('=== CLEANUP ===');
        console.log(r.stdout || r.stderr);
      }
    } catch(e) { console.log('cleanup error:', e.message); }
  }
  
  ssh.dispose();
}
main().catch(e => { console.error(e); process.exit(1); });
