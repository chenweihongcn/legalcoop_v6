/**
 * 深度诊断脚本
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('✅ 已连接\n');

  const cmds = [
    ['nginx 配置',              'cat /etc/nginx/sites-enabled/default 2>/dev/null || cat /etc/nginx/conf.d/default.conf 2>/dev/null || nginx -T 2>/dev/null | head -80'],
    ['前端静态文件',             'ls -la /opt/legalcoop/legalcoop-web/dist/ 2>/dev/null | head -20'],
    ['后端文件大小',             'wc -l /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs'],
    ['后端文件末尾50行',         'tail -50 /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs'],
    ['node语法检查',             'node --input-type=module < /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs 2>&1 | head -10 || echo "check via file:"; node --check /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs 2>&1 | head -20'],
    ['curl localhost:3000 详情', 'curl -v http://localhost:3000/ 2>&1 | head -30'],
    ['curl localhost:3000/api',  'curl -s -o /dev/null -w "status=%{http_code}" http://localhost:3000/api/tenant/cases'],
    ['pm2 启动日志',             'pm2 logs 0 --lines 20 --nostream --out 2>&1 | head -30'],
  ];

  for (const [label, cmd] of cmds) {
    console.log(`\n${'─'.repeat(60)}`);
    console.log(`📋 ${label}`);
    console.log('─'.repeat(60));
    const r = await ssh.execCommand(cmd, { execOptions: { timeout: 15000 } });
    if (r.stdout) console.log(r.stdout.trim());
    if (r.stderr) console.error('[stderr]', r.stderr.trim().substring(0, 300));
  }

  ssh.dispose();
}

run().catch(e => console.error('失败:', e.message));
