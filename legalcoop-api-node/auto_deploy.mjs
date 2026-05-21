import { NodeSSH } from 'node-ssh';
import { readdir, readFile } from 'fs/promises';
import { createHash } from 'crypto';
import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ssh = new NodeSSH();

const host = process.env.DEPLOY_HOST || 'legalcoop.cn';
const username = process.env.DEPLOY_USER || 'root';
const password = process.env.SSH_PASSWORD || '';
if (!password) {
  throw new Error('Missing SSH_PASSWORD. Set SSH_PASSWORD in environment before deployment.');
}
const MIGRATION_RE = /^V(\d+)__.*\.sql$/i;
const SAFE_DELETE_TABLES = new Set([
  'tenant_app.case_number_seq',
  'tenant_app.case_stage_transition_rule',
  'tenant_app.matter_dict',
  'tenant_app.role_permissions',
  'tenant_app.stage_dict',
  'tenant_app.stage_experience_items',
  'platform_app.matter_dict',
  'platform_app.role_permissions',
  'platform_app.stage_dict'
]);

function ensureFrontendBuild() {
  if (process.env.SKIP_FRONTEND_BUILD === '1') {
    console.log('⏭️  跳过前端构建（SKIP_FRONTEND_BUILD=1）');
    return;
  }

  const webDir = path.join(__dirname, '..', 'legalcoop-web');
  console.log('🧱 构建前端产物...');
  try {
    execSync('npm run build', { cwd: webDir, stdio: 'inherit', shell: true });
  } catch (e) {
    if (process.platform === 'win32') {
      // 某些Windows环境下直接spawn npm.cmd会报EINVAL，回退到cmd执行。
      execSync('cmd /c npm run build', { cwd: webDir, stdio: 'inherit' });
    } else {
      throw e;
    }
  }
  console.log('✅ 前端构建完成');
}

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

function stripSqlComments(sqlText) {
  return String(sqlText || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, ' ');
}

function normalizeSqlIdentifier(identifier) {
  return String(identifier || '')
    .replace(/"/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function summarizeSqlStatement(statement) {
  return statement.replace(/\s+/g, ' ').trim().slice(0, 160);
}

function findDestructiveSqlStatements(sqlText) {
  const statements = stripSqlComments(sqlText)
    .split(/;\s*(?:\r?\n|$)/)
    .map((item) => item.trim())
    .filter(Boolean);
  const findings = [];

  for (const statement of statements) {
    const singleLine = summarizeSqlStatement(statement);
    const upper = singleLine.toUpperCase();

    if (/\bDROP\s+SCHEMA\b/.test(upper)) {
      findings.push({ kind: 'DROP SCHEMA', statement: singleLine });
      continue;
    }
    if (/\bDROP\s+TABLE\b/.test(upper)) {
      findings.push({ kind: 'DROP TABLE', statement: singleLine });
      continue;
    }
    if (/\bTRUNCATE(?:\s+TABLE)?\b/.test(upper)) {
      findings.push({ kind: 'TRUNCATE', statement: singleLine });
      continue;
    }
    if (/\bALTER\s+TABLE\b[\s\S]*\bDROP\s+COLUMN\b/i.test(statement)) {
      findings.push({ kind: 'ALTER TABLE DROP COLUMN', statement: singleLine });
      continue;
    }

    const deleteMatch = singleLine.match(/\bDELETE\s+FROM\s+((?:"?[\w]+"?\.)?"?[\w]+"?)/i);
    if (deleteMatch) {
      const tableName = normalizeSqlIdentifier(deleteMatch[1]);
      if (!SAFE_DELETE_TABLES.has(tableName)) {
        findings.push({ kind: `DELETE FROM ${tableName}`, statement: singleLine });
      }
    }
  }

  return findings;
}

async function assertPendingMigrationIsSafe(migration) {
  const sqlText = await readFile(migration.filePath, 'utf8');
  const findings = findDestructiveSqlStatements(sqlText);
  if (!findings.length) return;

  const details = findings
    .map((item) => `${item.kind}: ${item.statement}`)
    .join(' | ');

  throw new Error(
    `Refusing production deploy: pending migration ${migration.fileName} contains destructive SQL. ` +
    `${details}. Create a forward-only safe migration instead of clearing existing data.`
  );
}

async function runSqlTextWithFallback(ssh, sqlText, options = {}) {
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
    lastErr = stderr || stdout || `exit=${r.code}`;
  }
  throw new Error(`sql execution failed: ${lastErr}`);
}

async function ensureDeployHistoryTable(ssh) {
  const ddl = [
    'CREATE TABLE IF NOT EXISTS public.deploy_sql_history (',
    '  filename text PRIMARY KEY,',
    '  version integer NOT NULL,',
    '  checksum text NOT NULL,',
    '  applied_at timestamptz DEFAULT now()',
    ');'
  ].join('\n');
  await runSqlTextWithFallback(ssh, ddl, { quiet: true });
}

async function deployIdempotentMigrations(ssh, migrationsDir) {
  const migrations = await discoverMigrations(migrationsDir);
  await ensureDeployHistoryTable(ssh);

  for (const migration of migrations) {
    const query =
      "SELECT version || '|' || checksum FROM public.deploy_sql_history WHERE filename = " +
      sqlLiteral(migration.fileName) +
      ' LIMIT 1;';
    const raw = await runSqlTextWithFallback(ssh, query, { noAlign: true, quiet: true });
    const history = parseHistoryRow(raw);

    if (!history) {
      await assertPendingMigrationIsSafe(migration);
      console.log(`   [apply] ${migration.fileName}`);
      await runMigrationWithFallback(ssh, migration.filePath);
      const insert =
        'INSERT INTO public.deploy_sql_history (filename, version, checksum) VALUES (' +
        `${sqlLiteral(migration.fileName)}, ${migration.version}, ${sqlLiteral(migration.checksum)}` +
        ');';
      await runSqlTextWithFallback(ssh, insert, { quiet: true });
      continue;
    }

    if (history.checksum === migration.checksum) {
      console.log(`   [skip] ${migration.fileName}`);
      continue;
    }

    throw new Error(
      `Refusing production deploy: previously applied migration ${migration.fileName} was modified ` +
      `(history checksum ${history.checksum}, local checksum ${migration.checksum}). ` +
      `Production deploy never re-runs historical migrations. Revert the file or add a new Vxxx migration.`
    );
  }
}

async function runMigrationWithFallback(ssh, localSqlPath) {
  const fileName = path.basename(localSqlPath);
  const remoteSql = `/tmp/${fileName}`;
  await ssh.putFile(localSqlPath, remoteSql);

  const attempts = [
    `docker exec -i legalcoop-postgres psql -U postgres -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}`,
    `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop < ${remoteSql}`,
    `bash -lc "sudo -u postgres psql -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}"`,
    `bash -lc "PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop -v ON_ERROR_STOP=1 -f ${remoteSql}"`
  ];

  let lastErr = '';
  for (const cmd of attempts) {
    const r = await ssh.execCommand(cmd);
    const stderr = String(r.stderr || '').trim();
    const stdout = String(r.stdout || '').trim();
    if (r.code === 0) {
      if (stdout) console.log(stdout);
      return;
    }
    lastErr = stderr || stdout || `exit=${r.code}`;
  }
  throw new Error(`迁移失败: ${fileName} -> ${lastErr}`);
}

function formatReleaseStamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate())
  ].join('') + '-' + [
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds())
  ].join('');
}

function normalizeRelativePath(baseDir, targetPath) {
  const relativePath = path.relative(baseDir, targetPath).replace(/\\/g, '/');
  return relativePath || '.';
}

function shouldSyncBackendPath(baseDir, localPath) {
  const relativePath = normalizeRelativePath(baseDir, localPath);
  if (relativePath === '.') return true;

  const segments = relativePath.split('/');
  const ignoredNames = new Set([
    '.git',
    '.github',
    '.vscode',
    'node_modules',
  ]);

  if (segments.some((segment) => ignoredNames.has(segment))) return false;

  const leaf = segments[segments.length - 1];
  if (/^\.env(?:\..+)?$/i.test(leaf)) return false;
  if (/\.log$/i.test(leaf)) return false;
  if (leaf === 'deploy_status.log') return false;

  return true;
}

async function runRemoteCommandStrict(ssh, command, label) {
  const result = await ssh.execCommand(command);
  const stdout = String(result.stdout || '').trim();
  const stderr = String(result.stderr || '').trim();
  if (stdout) console.log(stdout);
  if (stderr) console.error(stderr);
  if (result.code !== 0) {
    throw new Error(`${label} 失败: ${stderr || stdout || `exit=${result.code}`}`);
  }
  return stdout;
}

async function backupDatabaseWithFallback(ssh, dbBackupPath) {
  const attempts = [
    `bash -lc 'docker exec legalcoop-postgres pg_dump -U postgres -d legalcoop -Fc > ${dbBackupPath}'`,
    `bash -lc 'docker exec legalcoop-postgres pg_dump -U legalcoop -d legalcoop -Fc > ${dbBackupPath}'`,
    `bash -lc 'sudo -u postgres pg_dump -d legalcoop -Fc > ${dbBackupPath}'`,
    `bash -lc 'PGPASSWORD=legalcoop pg_dump -h 127.0.0.1 -U legalcoop -d legalcoop -Fc > ${dbBackupPath}'`
  ];

  let lastErr = '';
  for (const command of attempts) {
    const result = await ssh.execCommand(command);
    const stdout = String(result.stdout || '').trim();
    const stderr = String(result.stderr || '').trim();
    if (result.code === 0) {
      await runRemoteCommandStrict(ssh, `bash -lc 'test -s ${dbBackupPath}'`, '数据库备份文件校验');
      return;
    }
    lastErr = stderr || stdout || `exit=${result.code}`;
  }

  throw new Error(`数据库备份失败: ${lastErr}`);
}

async function createReleaseBackup(ssh) {
  const stamp = formatReleaseStamp();
  const backupRoot = `/opt/legalcoop/backups/release-${stamp}`;
  const apiBackupDir = `${backupRoot}/api`;
  const webBackupDir = `${backupRoot}/web`;
  const dbBackupPath = `${backupRoot}/legalcoop.dump`;

  console.log('🛟  0. 创建生产回滚备份...');
  await runRemoteCommandStrict(ssh, `bash -lc 'mkdir -p ${apiBackupDir} ${webBackupDir}'`, '创建回滚目录');
  await backupDatabaseWithFallback(ssh, dbBackupPath);
  const backupCommand = process.env.FULL_BACKEND_SYNC === '1'
    ? [
        'bash -lc',
        `'if [ -d /opt/legalcoop/legalcoop-api-node ]; then mkdir -p ${apiBackupDir}/full-backend && cd /opt/legalcoop/legalcoop-api-node && tar --exclude=node_modules --exclude=.git --exclude=.github --exclude=.vscode -cf - . | tar -xf - -C ${apiBackupDir}/full-backend; fi;`,
        ` if [ -d /opt/legalcoop/legalcoop-web/dist ]; then cp -a /opt/legalcoop/legalcoop-web/dist ${webBackupDir}/; fi'`
      ].join(' ')
    : [
        'bash -lc',
        `'if [ -f /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs ]; then cp -a /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs ${apiBackupDir}/; fi;`,
        ` if [ -f /opt/legalcoop/legalcoop-api-node/case-bulk-import.mjs ]; then cp -a /opt/legalcoop/legalcoop-api-node/case-bulk-import.mjs ${apiBackupDir}/; fi;`,
        ` if [ -f /opt/legalcoop/legalcoop-api-node/case-amount-ledger.mjs ]; then cp -a /opt/legalcoop/legalcoop-api-node/case-amount-ledger.mjs ${apiBackupDir}/; fi;`,
        ` if [ -f /opt/legalcoop/legalcoop-api-node/server.mjs ]; then cp -a /opt/legalcoop/legalcoop-api-node/server.mjs ${apiBackupDir}/; fi;`,
        ` if [ -f /opt/legalcoop/legalcoop-api-node/stage-workflow-baseline.mjs ]; then cp -a /opt/legalcoop/legalcoop-api-node/stage-workflow-baseline.mjs ${apiBackupDir}/; fi;`,
        ` if [ -f /opt/legalcoop/legalcoop-api-node/ecosystem.config.cjs ]; then cp -a /opt/legalcoop/legalcoop-api-node/ecosystem.config.cjs ${apiBackupDir}/; fi;`,
        ` if [ -f /opt/legalcoop/legalcoop-api-node/package.json ]; then cp -a /opt/legalcoop/legalcoop-api-node/package.json ${apiBackupDir}/; fi;`,
        ` if [ -d /opt/legalcoop/legalcoop-web/dist ]; then cp -a /opt/legalcoop/legalcoop-web/dist ${webBackupDir}/; fi'`
      ].join(' ');
  await runRemoteCommandStrict(ssh, backupCommand, '备份现网前后端文件');
  console.log(`✅ 回滚备份完成：${backupRoot}`);
  return { stamp, backupRoot, dbBackupPath, apiBackupDir, webBackupDir };
}

async function deployBackendArtifacts(ssh) {
  const remoteBackendRoot = '/opt/legalcoop/legalcoop-api-node';

  if (process.env.FULL_BACKEND_SYNC === '1') {
    console.log('   全量覆盖上传后端目录（FULL_BACKEND_SYNC=1）...');
    await ssh.putDirectory(__dirname, remoteBackendRoot, {
      recursive: true,
      concurrency: 8,
      validate: (localPath) => shouldSyncBackendPath(__dirname, localPath)
    });
    return;
  }

  const localBundle = path.join(__dirname, 'vite-config-bundle.mjs');
  const remoteBundle = '/opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs';
  await ssh.putFile(localBundle, remoteBundle);
  // 案件 Excel 批量导入运行时与 bundle 解耦，必须随正式部署一并上传。
  const localCaseBulkImport = path.join(__dirname, 'case-bulk-import.mjs');
  const remoteCaseBulkImport = '/opt/legalcoop/legalcoop-api-node/case-bulk-import.mjs';
  await ssh.putFile(localCaseBulkImport, remoteCaseBulkImport);
  const localCaseAmountLedger = path.join(__dirname, 'case-amount-ledger.mjs');
  const remoteCaseAmountLedger = '/opt/legalcoop/legalcoop-api-node/case-amount-ledger.mjs';
  await ssh.putFile(localCaseAmountLedger, remoteCaseAmountLedger);
  const localServer = path.join(__dirname, 'server.mjs');
  const remoteServer = '/opt/legalcoop/legalcoop-api-node/server.mjs';
  await ssh.putFile(localServer, remoteServer);
  const localStageWorkflowBaseline = path.join(__dirname, 'stage-workflow-baseline.mjs');
  const remoteStageWorkflowBaseline = '/opt/legalcoop/legalcoop-api-node/stage-workflow-baseline.mjs';
  await ssh.putFile(localStageWorkflowBaseline, remoteStageWorkflowBaseline);
  const localEcosystem = path.join(__dirname, 'ecosystem.config.cjs');
  const remoteEcosystem = '/opt/legalcoop/legalcoop-api-node/ecosystem.config.cjs';
  await ssh.putFile(localEcosystem, remoteEcosystem);
  const localPackage = path.join(__dirname, 'package.json');
  const remotePackage = '/opt/legalcoop/legalcoop-api-node/package.json';
  await ssh.putFile(localPackage, remotePackage);
  const localRoleGate = path.join(__dirname, 'scripts', 'role-model-compat-gate.cjs');
  const remoteRoleGate = '/opt/legalcoop/legalcoop-api-node/scripts/role-model-compat-gate.cjs';
  await ssh.putFile(localRoleGate, remoteRoleGate);
  const localRoleProbe = path.join(__dirname, 'scripts', 'probe-role-model-api.mjs');
  const remoteRoleProbe = '/opt/legalcoop/legalcoop-api-node/scripts/probe-role-model-api.mjs';
  await ssh.putFile(localRoleProbe, remoteRoleProbe);
  const localSingleTeamSmoke = path.join(__dirname, 'scripts', 'smoke-single-team-production.mjs');
  const remoteSingleTeamSmoke = '/opt/legalcoop/legalcoop-api-node/scripts/smoke-single-team-production.mjs';
  await ssh.putFile(localSingleTeamSmoke, remoteSingleTeamSmoke);
}

async function deploy() {
  console.log('🚀 开始全栈部署...');
  let backupInfo = null;
  
  try {
    ensureFrontendBuild();

    await ssh.connect({
      host: host,
      username: username,
      password: password
    });
    console.log('✅ SSH 连接成功');

    backupInfo = await createReleaseBackup(ssh);

    console.log('📦 1. 执行数据库迁移...');
    if (process.env.SKIP_MIGRATIONS === '1') {
      console.log('   跳过数据库迁移（SKIP_MIGRATIONS=1）');
    } else {
      const migrationsDir = path.join(__dirname, 'migrations');
      await deployIdempotentMigrations(ssh, migrationsDir);
      console.log('✅ 数据库迁移完成');
    }

    console.log('📦 2. 部署后端...');
  await deployBackendArtifacts(ssh);

    const installRes = await ssh.execCommand('cd /opt/legalcoop/legalcoop-api-node && npm install --omit=dev');
    if (installRes.stdout) console.log(installRes.stdout);
    if (installRes.stderr) console.error(installRes.stderr);

    console.log('   运行角色模型门禁...');
    const roleGate = await ssh.execCommand('cd /opt/legalcoop/legalcoop-api-node && npm run gate:role-model');
    if (roleGate.stdout) console.log(roleGate.stdout);
    if (roleGate.stderr) console.error(roleGate.stderr);
    if (roleGate.code !== 0) {
      throw new Error('角色模型门禁失败，已中止部署');
    }
    
    const result2 = await ssh.execCommand('cd /opt/legalcoop/legalcoop-api-node && pm2 startOrReload ecosystem.config.cjs --only legalcoop-api --update-env');
    console.log(result2.stdout);
    if (result2.stderr) console.error(result2.stderr);

    console.log('   运行发布后角色模型 API 探测...');
    const probeCmd = "cd /opt/legalcoop/legalcoop-api-node && ROLE_MODEL_API_BASE=http://127.0.0.1:3000 STRICT=0 npm run verify:role-model-api";
    const probeRes = await ssh.execCommand(probeCmd);
    if (probeRes.stdout) console.log(probeRes.stdout);
    if (probeRes.stderr) console.error(probeRes.stderr);
    console.log('✅ 后端部署重启完成');

    console.log('📦 3. 部署前端...');
    const localFrontendDist = path.join(__dirname, '..', 'legalcoop-web', 'dist');
    const remoteFrontendDist = '/opt/legalcoop/legalcoop-web/dist';
    await ssh.putDirectory(localFrontendDist, remoteFrontendDist, {
      recursive: true,
      concurrency: 10
    });
    console.log('✅ 前端部署完成');

    console.log('✅ 整体部署完成！请访问 legalcoop.cn 并按 Ctrl+Shift+R 强制刷新浏览器。');
    if (backupInfo) {
      console.log(`🧾 回滚备份位置：${backupInfo.backupRoot}`);
      console.log(`🧾 数据库备份文件：${backupInfo.dbBackupPath}`);
    }

  } catch (err) {
    console.error('部署失败:', err);
    if (backupInfo) {
      console.error(`回滚备份仍可用：${backupInfo.backupRoot}`);
      console.error(`数据库备份文件：${backupInfo.dbBackupPath}`);
    }
    process.exitCode = 1;
  } finally {
    ssh.dispose();
  }
}

deploy();
