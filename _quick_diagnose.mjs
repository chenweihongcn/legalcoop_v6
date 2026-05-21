import { NodeSSH } from 'node-ssh';

const ssh = new NodeSSH();

async function diagnose() {
  console.log('🔍 诊断服务器状态...\n');
  
  try {
    await ssh.connect({
      host: 'legalcoop.cn',
      username: 'root',
      password: 'Ckp800810'
    });
    console.log('✅ SSH 连接成功\n');

    // 检查 PM2 状态
    console.log('--- PM2 进程状态 ---');
    const pm2Status = await ssh.execCommand('pm2 status');
    console.log(pm2Status.stdout);

    // 检查 API 日志最后 50 行
    console.log('\n--- API 错误日志 (最后 50 行) ---');
    const apiLogs = await ssh.execCommand('pm2 logs legalcoop-api --lines 50 --err');
    console.log(apiLogs.stdout);

    // 检查 Nginx 错误日志
    console.log('\n--- Nginx 错误日志 (最后 30 行) ---');
    const nginxLogs = await ssh.execCommand('tail -30 /var/log/nginx/error.log');
    console.log(nginxLogs.stdout);
    if (nginxLogs.stderr) {
      console.error('Nginx 日志读取失败:', nginxLogs.stderr);
    }

    // 检查 API 进程是否在监听 3000 端口
    console.log('\n--- 网络端口状态 ---');
    const ports = await ssh.execCommand('netstat -tlnp 2>/dev/null | grep -E ":(3000|80|443)"');
    console.log(ports.stdout);

    // 检查前端文件是否存在
    console.log('\n--- 前端文件检查 ---');
    const frontendCheck = await ssh.execCommand('ls -lh /opt/legalcoop/legalcoop-web/dist/index.html 2>&1');
    console.log(frontendCheck.stdout);

    await ssh.dispose();
    console.log('\n✅ 诊断完成');
    
  } catch (err) {
    console.error('❌ 诊断失败:', err.message);
    process.exit(1);
  }
}

diagnose();
