import { NodeSSH } from 'node-ssh';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

  const localSql = path.join(__dirname, 'sql', 'hotfix_subject_relation_tag_applicable_types_20260412.sql');
  const remoteSql = '/tmp/hotfix_subject_relation_tag_applicable_types_20260412.sql';
  await ssh.putFile(localSql, remoteSql);

  const attempts = [
    `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}`,
    `bash -lc "sudo -u postgres psql -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}"`,
    `bash -lc "PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}"`,
  ];

  for (const cmd of attempts) {
    const r = await ssh.execCommand(cmd);
    console.log(`attempt: ${cmd}`);
    console.log(`code: ${r.code}`);
    if (r.stdout) console.log(r.stdout);
    if (r.stderr) console.error(r.stderr);
    if (r.code === 0) {
      console.log(r.stdout || 'subject relation tag applicable types hotfix applied');
      ssh.dispose();
      return;
    }
  }

  console.error('Failed to apply relation-tag applicable-type SQL via all attempts.');
  ssh.dispose();
  process.exit(1);
}

run().catch((err) => {
  console.error(err.message || err);
  ssh.dispose();
  process.exit(1);
});
