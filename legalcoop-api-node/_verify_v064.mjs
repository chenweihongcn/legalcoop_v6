import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

// Check PM2
const r1 = await ssh.execCommand('pm2 list --no-color');
console.log('=== PM2 ===');
console.log(r1.stdout.substring(0, 600));

// Check V064 columns
const sql = `SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_interest_calc_runs' AND column_name IN ('mode','has_estimates','delay_interest_total','penalty_total','fund_txn_id','input_snapshot_json','timeline_events_json');`;
const r2 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "${sql}"`);
console.log('=== V064 columns (case_interest_calc_runs) ===');
console.log(r2.stdout || r2.stderr);

// Check calc_run_id on case_fund_transactions
const sql2 = `SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_fund_transactions' AND column_name='calc_run_id';`;
const r3 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "${sql2}"`);
console.log('=== V064 calc_run_id on fund_transactions ===');
console.log(r3.stdout || r3.stderr);

// Quick API test
const r4 = await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/health');
console.log('=== API Health ===', r4.stdout);

ssh.dispose();
