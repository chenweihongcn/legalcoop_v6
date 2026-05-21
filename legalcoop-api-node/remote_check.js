import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();

async function run() {
  try {
    await ssh.connect({
      host: 'legalcoop.cn',
      username: 'root',
      password: 'Ckp800810'
    });

    console.log('--- 1) PM2 Status ---');
    const res1 = await ssh.execCommand('pm2 list | grep legalcoop-api || pm2 list');
    console.log(res1.stdout);

    console.log('--- 2) Remote HTTPS Status (legalcoop.cn) ---');
    const res2 = await ssh.execCommand('curl -o /dev/null -s -w "%{http_code}" https://legalcoop.cn/');
    console.log('Status: ' + res2.stdout);

    console.log('--- 3) Remote Localhost:3000 Status ---');
    const res3 = await ssh.execCommand('curl -o /dev/null -k -s -w "%{http_code}" http://127.0.0.1:3000/');
    console.log('Status: ' + res3.stdout);

    console.log('--- 4) Grep Assets ---');
    const res4 = await ssh.execCommand('grep -rE "终审确认|案件已立项|完成填报，预览并创建案件|标准模式建档" /opt/legalcoop/legalcoop-web/dist/assets | head -n 5');
    console.log(res4.stdout || 'No match found');

    console.log('--- 5) List CaseCreateEngineView Bundles ---');
    const res5 = await ssh.execCommand('ls /opt/legalcoop/legalcoop-web/dist/assets | grep CaseCreateEngineView');
    console.log(res5.stdout);

    console.log('--- 6) PM2 Logs (Last 20) ---');
    const res6 = await ssh.execCommand('pm2 logs legalcoop-api --lines 20 --nostream');
    console.log(res6.stdout || res6.stderr);

    ssh.dispose();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

run();
