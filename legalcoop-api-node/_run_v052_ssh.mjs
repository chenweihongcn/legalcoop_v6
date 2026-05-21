import { NodeSSH } from 'node-ssh';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ssh = new NodeSSH();

const host = process.env.SSH_HOST || 'legalcoop.cn';
const username = process.env.SSH_USER || 'root';
const password = process.env.SSH_PASSWORD || 'Ckp800810';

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
    const stdout = String(r.stdout || '').trim();
    const stderr = String(r.stderr || '').trim();
    if (stdout) console.log(stdout);
    if (stderr) console.error(stderr);
    if (r.code === 0) return;
    lastErr = stderr || stdout || `exit=${r.code}`;
  }

  throw new Error(`Failed to apply ${fileName}: ${lastErr}`);
}

async function verifyColumns() {
  const query = "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='files' AND column_name IN ('case_id','deleted_by','delete_reason') ORDER BY column_name;";
  const attempts = [
    `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -At <<'SQL'\n${query}\nSQL`,
    `sudo -u postgres psql -d legalcoop -At <<'SQL'\n${query}\nSQL`,
    `PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop -At <<'SQL'\n${query}\nSQL`,
  ];

  for (const cmd of attempts) {
    const r = await ssh.execCommand(cmd);
    if (Number(r.code) === 0) {
      const out = String(r.stdout || '').trim();
      console.log('[V052] verify columns:');
      console.log(out || '(none)');
      return;
    }
    const stderr = String(r.stderr || '').trim();
    const stdout = String(r.stdout || '').trim();
    if (stderr || stdout) {
      console.warn('[V052] verify attempt failed:', stderr || stdout);
    }
  }

  console.warn('[V052] verify failed on all channels');
}

async function main() {
  await ssh.connect({ host, username, password });

  const migration = 'V052__files_extend_for_6_3_2.sql';
  const localSql = path.join(__dirname, 'migrations', migration);

  console.log(`[V052] applying ${migration} to ${host}`);
  await runMigrationWithFallback(localSql);
  await verifyColumns();
  console.log('[V052] migration completed');

  ssh.dispose();
}

main().catch((err) => {
  console.error(err);
  ssh.dispose();
  process.exit(1);
});
