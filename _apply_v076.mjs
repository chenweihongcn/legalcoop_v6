// Apply V076 settlement negotiation migration remotely
import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const sql = readFileSync(resolve('legalcoop-api-node/migrations/V076__settlement_negotiation.sql'), 'utf-8');

// Escape for shell
const escaped = sql.replace(/'/g, "'\\''");
const cmd = `ssh root@legalcoop.cn "sudo -u postgres psql -d legalcoop -c '${escaped}'"`;
try {
  const out = execSync(cmd, { encoding: 'utf-8', timeout: 30000, env: { ...process.env, SSHPASS: 'Ckp800810' } });
  console.log('Migration V076 applied:');
  console.log(out);
} catch (e) {
  // Try alternative: write SQL file and execute
  console.log('Direct approach failed, trying file-based approach...');
  const b64 = Buffer.from(sql).toString('base64');
  try {
    execSync(`ssh root@legalcoop.cn "echo '${b64}' | base64 -d > /tmp/v076.sql && sudo -u postgres psql -d legalcoop -f /tmp/v076.sql"`, { encoding: 'utf-8', timeout: 30000, stdio: 'inherit' });
  } catch (e2) {
    console.error('File-based approach also failed:', e2.message);
    process.exit(1);
  }
}
