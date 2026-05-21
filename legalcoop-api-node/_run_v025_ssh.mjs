import { NodeSSH } from 'node-ssh';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('SSH connected');

  const localSql = path.join(__dirname, 'migrations', 'V025__subject_profile_model_v17.sql');
  const remoteSql = '/tmp/V025__subject_profile_model_v17.sql';
  await ssh.putFile(localSql, remoteSql);
  console.log('SQL file uploaded');

  const result = await ssh.execCommand('docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop < /tmp/V025__subject_profile_model_v17.sql');
  console.log('stdout:', result.stdout);
  if (result.stderr) console.log('stderr:', result.stderr);

  // Verify
  const verify = await ssh.execCommand(`docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT count(*) FROM tenant_app.subject_profile"`);
  console.log('subject_profile rows:', verify.stdout);

  const verify2 = await ssh.execCommand(`docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT count(*) FROM tenant_app.case_subject_relation"`);
  console.log('case_subject_relation rows:', verify2.stdout);

  ssh.dispose();
  console.log('Done');
}

run().catch(e => { console.error(e); process.exit(1); });
