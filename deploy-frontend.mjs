/**
 * 前端部署脚本 - 上传 dist 到服务器
 */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ssh = new NodeSSH();
const LOCAL_DIST  = path.join(__dirname, 'legalcoop-web', 'dist');
const REMOTE_DIST = '/opt/legalcoop/legalcoop-web/dist';

async function deploy() {
  console.log('🔗 连接服务器...');
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('✅ 连接成功\n');

  // 创建远端目录
  console.log('📂 创建远端目录...');
  await ssh.execCommand(`mkdir -p ${REMOTE_DIST}`);

  // 上传 dist 目录
  console.log(`📦 上传前端文件: ${LOCAL_DIST}`);
  console.log(`   → ${REMOTE_DIST}`);
  let uploaded = 0;

  await ssh.putDirectory(LOCAL_DIST, REMOTE_DIST, {
    recursive: true,
    concurrency: 5,
    validate: (itemPath) => {
      const name = path.basename(itemPath);
      return !name.startsWith('.') && name !== 'node_modules';
    },
    tick: (localFile, remoteFile, error) => {
      if (error) {
        console.error(`  ❌ ${path.basename(localFile)}: ${error.message}`);
      } else {
        uploaded++;
        process.stdout.write(`\r  上传进度: ${uploaded} 个文件`);
      }
    }
  });
  console.log(`\n✅ 上传完成，共 ${uploaded} 个文件`);

  // 验证
  console.log('\n🔍 验证...');
  const r = await ssh.execCommand(`ls ${REMOTE_DIST}/ | wc -l && ls ${REMOTE_DIST}/assets/ 2>/dev/null | wc -l`);
  const [total, assets] = r.stdout.trim().split('\n');
  console.log(`  dist/ 文件数: ${total}`);
  console.log(`  assets/ 文件数: ${assets}`);

  // 测试访问
  const cr = await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" http://localhost 2>/dev/null || curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1');
  if (cr.stdout) console.log(`  本地 HTTP 状态: ${cr.stdout}`);

  ssh.dispose();
  console.log('\n🎉 前端已部署！正在从外部重新检测网站...');
}

deploy().catch(e => { console.error('部署失败:', e.message); process.exit(1); });
