import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

  const cmds = [
    ['error日志（documents相关）', "grep -Ei 'document|documents|DOC|文书|file center|status code 500|ERROR|CONFIG_ERROR' /root/.pm2/logs/legalcoop-api-error.log | tail -120"],
    ['out日志（documents相关）', "grep -Ei 'document|documents|DOC|文书|/api/tenant/cases/.*/documents' /root/.pm2/logs/legalcoop-api-out.log | tail -120"],
    ['数据库 documents 表结构', "docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -c \"\\d+ tenant_app.documents\""],
    ['数据库 document_versions 表结构', "docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -c \"\\d+ tenant_app.document_versions\""],
  ];

  for (const [title, cmd] of cmds) {
    console.log(`\n===== ${title} =====`);
    const r = await ssh.execCommand(cmd, { execOptions: { pty: true, timeout: 30000 } });
    if (r.stdout) console.log(r.stdout);
    if (r.stderr) console.log('[stderr]', r.stderr);
  }

  ssh.dispose();
}

run().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
