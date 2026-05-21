import { NodeSSH } from 'node-ssh';
import { readdir, readFile } from 'fs/promises';
import { createHash } from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ssh = new NodeSSH();

const host = 'legalcoop.cn';
const username = 'root';
const password = 'Ckp800810';
const MIGRATION_RE = /^V(\d+)__.*\.sql$/i;

function sqlLiteral(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

function parseHistoryRow(raw) {
  const line = String(raw || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .find(Boolean);
  if (!line) return null;
  const idx = line.indexOf('|');
  if (idx < 0) throw new Error(`invalid deploy_sql_history row: ${line}`);
  const version = Number(line.slice(0, idx));
  const checksum = line.slice(idx + 1);
  if (!Number.isInteger(version) || !checksum) {
    throw new Error(`invalid deploy_sql_history row: ${line}`);
  }
  return { version, checksum };
}

async function discoverMigrations(migrationsDir) {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const items = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const m = entry.name.match(MIGRATION_RE);
    if (!m) continue;
    const version = Number(m[1]);
    const filePath = path.join(migrationsDir, entry.name);
    const content = await readFile(filePath);
    const checksum = createHash('sha256').update(content).digest('hex');
    items.push({ fileName: entry.name, filePath, version, checksum });
  }
  items.sort((a, b) => a.version - b.version || a.fileName.localeCompare(b.fileName));
  return items;
}

async function runSqlTextWithFallback(sqlText, options = {}) {
  const noAlign = Boolean(options.noAlign);
  const quiet = Boolean(options.quiet);
  const base64Sql = Buffer.from(String(sqlText), 'utf8').toString('base64');
  const flags = `${noAlign ? '-tA ' : ''}-v ON_ERROR_STOP=1`;
  const attempts = [
    `bash -lc 'echo "${base64Sql}" | base64 -d | docker exec -i legalcoop-postgres psql -U postgres -d legalcoop ${flags}'`,
    `bash -lc 'echo "${base64Sql}" | base64 -d | docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop ${flags}'`,
    `bash -lc 'echo "${base64Sql}" | base64 -d | sudo -u postgres psql -d legalcoop ${flags}'`,
    `bash -lc 'echo "${base64Sql}" | base64 -d | PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop ${flags}'`
  ];

  let lastErr = '';
  for (const cmd of attempts) {
    const r = await ssh.execCommand(cmd);
    const stderr = String(r.stderr || '').trim();
    const stdout = String(r.stdout || '').trim();
    if (r.code === 0) {
      if (!quiet && stdout) console.log(stdout);
      return stdout;
    }
    if (!quiet && stderr) console.log(stderr);
    if (!quiet && stdout) console.log(stdout);
    lastErr = stderr || stdout || `exit=${r.code}`;
  }
  throw new Error(`sql execution failed: ${lastErr}`);
}

async function ensureDeployHistoryTable() {
  const ddl = [
    'CREATE TABLE IF NOT EXISTS public.deploy_sql_history (',
    '  filename text PRIMARY KEY,',
    '  version integer NOT NULL,',
    '  checksum text NOT NULL,',
    '  applied_at timestamptz DEFAULT now()',
    ');'
  ].join('\n');
  await runSqlTextWithFallback(ddl, { quiet: true });
}

async function runMigrationWithFallback(localSqlPath) {
  const fileName = path.basename(localSqlPath);
  const remoteSql = `/tmp/${fileName}`;
  await ssh.putFile(localSqlPath, remoteSql);

  const attempts = [
    `docker exec -i legalcoop-postgres psql -U postgres -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}`,
    `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop < ${remoteSql}`,
    `sudo -u postgres psql -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}`,
    `PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}`,
  ];

  let lastErr = '';
  for (const cmd of attempts) {
    console.log(`attempt: ${cmd}`);
    const r = await ssh.execCommand(cmd);
    const stderr = String(r.stderr || '').trim();
    const stdout = String(r.stdout || '').trim();
    if (r.code === 0) {
      if (stdout) console.log(stdout);
      return;
    }
    if (stderr) console.log(stderr);
    if (stdout) console.log(stdout);
    lastErr = stderr || stdout || `exit=${r.code}`;
  }

  throw new Error(`迁移失败: ${fileName} -> ${lastErr}`);
}

async function main() {
  await ssh.connect({ host, username, password });
  const migrationsDir = path.join(__dirname, 'migrations');
  const migrations = await discoverMigrations(migrationsDir);
  await ensureDeployHistoryTable();

  for (const migration of migrations) {
    const query =
      "SELECT version || '|' || checksum FROM public.deploy_sql_history WHERE filename = " +
      sqlLiteral(migration.fileName) +
      ' LIMIT 1;';
    const raw = await runSqlTextWithFallback(query, { noAlign: true, quiet: true });
    const history = parseHistoryRow(raw);

    if (!history) {
      console.log(`[apply] ${migration.fileName}`);
      await runMigrationWithFallback(migration.filePath);
      const insert =
        'INSERT INTO public.deploy_sql_history (filename, version, checksum) VALUES (' +
        `${sqlLiteral(migration.fileName)}, ${migration.version}, ${sqlLiteral(migration.checksum)}` +
        ');';
      await runSqlTextWithFallback(insert, { quiet: true });
      continue;
    }

    if (history.checksum === migration.checksum) {
      console.log(`[skip] ${migration.fileName}`);
      continue;
    }

    throw new Error(
      `[error] checksum mismatch for ${migration.fileName}: history=${history.checksum} local=${migration.checksum}`
    );
  }

  ssh.dispose();
  console.log('predeploy migrations completed');
}

main().catch(err => {
  console.error(err);
  ssh.dispose();
  process.exit(1);
});
