import { NodeSSH } from 'node-ssh';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

  const localSql = path.join(__dirname, 'sql', 'hotfix_seed_dict_system_20260405.sql');
  const remoteSql = '/tmp/hotfix_seed_dict_system_20260405.sql';
  await ssh.putFile(localSql, remoteSql);

  const attempts = [
    `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}`,
    `bash -lc "sudo -u postgres psql -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}"`,
    `bash -lc "PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}"`,
  ];

  let success = false;
  for (const cmd of attempts) {
    const r = await ssh.execCommand(cmd);
    if (r.code === 0) {
      console.log(r.stdout || 'seed applied');
      success = true;
      break;
    }
  }

  if (!success) {
    console.error('Failed to apply seed SQL via all attempts.');
    process.exitCode = 1;
  }

  ssh.dispose();
}

run().catch((err) => {
  console.error(err.message || err);
  ssh.dispose();
  process.exit(1);
});
