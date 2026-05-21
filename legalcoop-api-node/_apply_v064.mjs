import { NodeSSH } from 'node-ssh';
import { readFileSync } from 'fs';

const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

// Upload V064 SQL
const sql = readFileSync('migrations/V064__interest_calc_unified_columns.sql', 'utf8');
await ssh.execCommand(`cat > /tmp/v064.sql << 'EOSQL'\n${sql}\nEOSQL`);

// Execute migration
const r = await ssh.execCommand('sudo -u postgres psql -d legalcoop -f /tmp/v064.sql');
console.log('=== V064 Migration ===');
console.log(r.stdout);
if (r.stderr) console.log('STDERR:', r.stderr);

// Verify columns
const verify = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_interest_calc_runs' AND column_name IN ('mode','has_estimates','delay_interest_total','penalty_total','fund_txn_id') ORDER BY 1;"`);
console.log('=== Verify columns ===');
console.log(verify.stdout);

// Reload PM2
const pm = await ssh.execCommand('pm2 reload legalcoop-api --update-env');
console.log('=== PM2 reload ===', pm.stdout.substring(0, 200));

ssh.dispose();
