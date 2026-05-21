import { NodeSSH } from 'node-ssh';
import fs from 'node:fs';

const ssh = new NodeSSH();

function parseArgs(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (item === '--key') result.key = argv[i + 1];
    if (item === '--key-file') result.keyFile = argv[i + 1];
    if (item === '--model') result.model = argv[i + 1];
    if (item === '--base-url') result.baseUrl = argv[i + 1];
  }
  return result;
}

function shellEscape(value) {
  return String(value || '').replace(/'/g, `'"'"'`);
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  const keyFromFile = args.keyFile ? String(fs.readFileSync(args.keyFile, 'utf8') || '').trim() : '';
  const key = String(args.key || keyFromFile || process.env.OPENAI_API_KEY || '').trim();
  const model = String(args.model || process.env.OPENAI_MODEL || 'gpt-4.1-mini').trim() || 'gpt-4.1-mini';
  const baseUrl = String(args.baseUrl || process.env.OPENAI_BASE_URL || '').trim();

  if (!key) {
    console.error('缺少 OpenAI Key。用法: node set_openai_env.mjs --key <sk-...> [--model gpt-4.1-mini]');
    process.exit(1);
  }

  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  try {
    const envFile = '/etc/legalcoop/legalcoop-node.env';
    const escapedKey = shellEscape(key);
    const escapedModel = shellEscape(model);
    const escapedBaseUrl = shellEscape(baseUrl);
    const command = [
      `mkdir -p /etc/legalcoop`,
      `touch ${envFile}`,
      `chmod 600 ${envFile}`,
      `grep -v '^OPENAI_API_KEY=' ${envFile} | grep -v '^OPENAI_MODEL=' | grep -v '^OPENAI_BASE_URL=' > ${envFile}.tmp || true`,
      `printf '\nOPENAI_API_KEY=${escapedKey}\nOPENAI_MODEL=${escapedModel}\n' >> ${envFile}.tmp`,
      baseUrl ? `printf 'OPENAI_BASE_URL=${escapedBaseUrl}\n' >> ${envFile}.tmp` : `true`,
      `mv ${envFile}.tmp ${envFile}`,
      `cd /opt/legalcoop/legalcoop-api-node && pm2 startOrReload ecosystem.config.cjs --only legalcoop-api --update-env`
    ].join(' && ');

    const res = await ssh.execCommand(command);
    if (res.stdout) console.log(res.stdout);
    if (res.stderr) console.error(res.stderr);
    console.log('OpenAI 环境变量已写入并重载 PM2。');
  } finally {
    ssh.dispose();
  }
}

run().catch(err => {
  console.error('设置 OpenAI 环境变量失败:', err?.message || err);
  process.exit(1);
});