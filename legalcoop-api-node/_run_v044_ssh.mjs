import { NodeSSH } from 'node-ssh';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ssh = new NodeSSH();

const host = 'legalcoop.cn';
const username = 'root';
const password = 'Ckp800810';

async function runMigrationWithFallback(localSqlPath) {
  const fileName = path.basename(localSqlPath);
  const remoteSql = `/tmp/${fileName}`;
  await ssh.putFile(localSqlPath, remoteSql);

  const attempts = [
    `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}`,
    `sudo -u postgres psql -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}`,
    `PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}`,
  ];

  let lastErr = '';
  for (const cmd of attempts) {
    console.log(`attempt: ${cmd}`);
    const r = await ssh.execCommand(cmd);
    const stderr = String(r.stderr || '').trim();
    const stdout = String(r.stdout || '').trim();
    if (stdout) console.log(stdout);
    if (stderr) console.log(stderr);
    if (r.code === 0) return;
    lastErr = stderr || stdout || `exit=${r.code}`;
  }

  throw new Error(`迁移失败: ${fileName} -> ${lastErr}`);
}

async function main() {
  await ssh.connect({ host, username, password });
  const migration = 'V044__case_assets_source_clue_unique.sql';
  const localSql = path.join(__dirname, 'migrations', migration);
  console.log(`applying ${migration}`);
  await runMigrationWithFallback(localSql);
  console.log('V044 migration completed');
  ssh.dispose();
}

main().catch((err) => {
  console.error(err);
  ssh.dispose();
  process.exit(1);
});
