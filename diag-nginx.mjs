import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('✅ 已连接\n');

  const cmds = [
    ['nginx 站点配置列表',   'ls -la /etc/nginx/sites-enabled/ && ls -la /etc/nginx/conf.d/'],
    ['legalcoop nginx配置',  'cat /etc/nginx/sites-enabled/legalcoop 2>/dev/null || cat /etc/nginx/sites-enabled/default 2>/dev/null || cat /etc/nginx/conf.d/legalcoop.conf 2>/dev/null'],
    ['前端目录存在检查',      'ls -la /opt/legalcoop/ && ls -la /opt/legalcoop/legalcoop-web/ 2>/dev/null || echo "前端目录不存在"'],
    ['前端dist详情',         'ls -la /opt/legalcoop/legalcoop-web/dist/ 2>/dev/null || echo "dist目录不存在"'],
    ['nginx error日志末尾',  'tail -20 /var/log/nginx/error.log 2>/dev/null'],
  ];

  for (const [label, cmd] of cmds) {
    console.log(`\n${'─'.repeat(60)}`);
    console.log(`📋 ${label}`);
    console.log('─'.repeat(60));
    const r = await ssh.execCommand(cmd, { execOptions: { timeout: 15000 } });
    if (r.stdout) console.log(r.stdout.trim());
    if (r.stderr) console.error('[stderr]', r.stderr.trim().substring(0, 200));
  }

  ssh.dispose();
}

run().catch(e => console.error('失败:', e.message));
