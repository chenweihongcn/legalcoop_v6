/**
 * SSH 远程诊断脚本
 * 查看线上 PM2 日志及状态
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

const ssh = new NodeSSH();

async function run() {
  console.log('🔗 连接服务器...');
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('✅ 连接成功\n');

  const cmds = [
    ['PM2 进程状态',       'pm2 list'],
    ['最近 50 行错误日志', 'pm2 logs 0 --lines 50 --nostream --err'],
    ['nginx 状态',         'systemctl is-active nginx'],
    ['首页 curl 测试',     'curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/'],
  ];

  for (const [label, cmd] of cmds) {
    console.log(`\n${'─'.repeat(60)}`);
    console.log(`📋 ${label}`);
    console.log('─'.repeat(60));
    const r = await ssh.execCommand(cmd);
    if (r.stdout) console.log(r.stdout.trim());
    if (r.stderr) console.error('[stderr]', r.stderr.trim().substring(0, 500));
  }

  ssh.dispose();
  console.log('\n✅ 诊断完成');
}

run().catch(e => { console.error('连接失败:', e.message); process.exit(1); });
