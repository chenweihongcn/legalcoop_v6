import fs from 'node:fs';
import path from 'node:path';
import { NodeSSH } from 'node-ssh';

function reqEnv(name) {
  const v = process.env[name];
  if (!v || !String(v).trim()) {
    throw new Error(`Missing required env: ${name}`);
  }
  return String(v).trim();
}

const sshHost = reqEnv('SSH_HOST');
const sshUser = reqEnv('SSH_USER');
const sshPassword = reqEnv('SSH_PASSWORD');

const dbContainer = process.env.DB_CONTAINER || 'legalcoop-postgres';
const dbUser = process.env.DB_USER || 'legalcoop';
const dbName = process.env.DB_NAME || 'legalcoop';

const wl1 = reqEnv('WL1');
const wl2 = reqEnv('WL2');
const wl3 = reqEnv('WL3');
const wl4 = reqEnv('WL4');

const expectStdTypeCount = process.env.EXPECT_STD_TYPE_COUNT || '-1';
const expectRuleCount = process.env.EXPECT_RULE_COUNT || '-1';
const expectTenantExtCount = process.env.EXPECT_TENANT_EXT_COUNT || '-1';

const sqlFile = process.env.SQL_FILE || 'scripts/pr6b_readonly_verify.sql';
const outputFile = process.env.OUTPUT_FILE || 'artifacts/pr6b_prod_readonly_verify.txt';

const sqlAbs = path.resolve(sqlFile);
if (!fs.existsSync(sqlAbs)) {
  throw new Error(`SQL file not found: ${sqlAbs}`);
}

const sqlRaw = fs.readFileSync(sqlAbs, 'utf8');

const forbidden = ['UPDATE', 'INSERT', 'DELETE', 'ALTER', 'DROP', 'TRUNCATE', 'CREATE', 'GRANT', 'REVOKE'];
const upperSql = sqlRaw.toUpperCase();
for (const kw of forbidden) {
  const re = new RegExp(`\\b${kw}\\b`, 'i');
  if (re.test(upperSql)) {
    throw new Error(`Readonly guard failed, found keyword: ${kw}`);
  }
}

const remoteVarBlock = [
  `\\set WL1 '${wl1}'`,
  `\\set WL2 '${wl2}'`,
  `\\set WL3 '${wl3}'`,
  `\\set WL4 '${wl4}'`,
  `\\set EXPECT_STD_TYPE_COUNT '${expectStdTypeCount}'`,
  `\\set EXPECT_RULE_COUNT '${expectRuleCount}'`,
  `\\set EXPECT_TENANT_EXT_COUNT '${expectTenantExtCount}'`
].join('\n');

const fullSql = `${remoteVarBlock}\n${sqlRaw}`;

const remoteCmd = [
  `cat <<'SQL_EOF' | docker exec -i ${dbContainer} psql -X -v ON_ERROR_STOP=1 -U ${dbUser} -d ${dbName}`,
  fullSql,
  'SQL_EOF'
].join('\n');

const ssh = new NodeSSH();

async function main() {
  await ssh.connect({ host: sshHost, username: sshUser, password: sshPassword, readyTimeout: 30000 });
  const result = await ssh.execCommand(remoteCmd, { cwd: '/root' });

  fs.mkdirSync(path.dirname(path.resolve(outputFile)), { recursive: true });
  fs.writeFileSync(path.resolve(outputFile), `${result.stdout || ''}\n${result.stderr || ''}`, 'utf8');

  if (result.code !== 0) {
    throw new Error(`Remote readonly verify failed: code=${result.code}\n${result.stderr || ''}`);
  }

  console.log(`[READONLY] Remote verification done. Output: ${outputFile}`);
}

main()
  .catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  })
  .finally(() => {
    ssh.dispose();
  });
