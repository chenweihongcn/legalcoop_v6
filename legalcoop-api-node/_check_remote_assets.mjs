import { NodeSSH } from 'node-ssh';

const ssh = new NodeSSH();

async function main() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

  const assets = await ssh.execCommand("ls -la /opt/legalcoop/legalcoop-web/dist/assets | grep -E 'DictManage|dictionary|index-|LprManage|WorkflowManage' || true");
  console.log('--- assets ---');
  console.log(assets.stdout || assets.stderr || '(empty)');

  const index = await ssh.execCommand('cat /opt/legalcoop/legalcoop-web/dist/index.html');
  console.log('--- index.html ---');
  console.log(index.stdout || index.stderr || '(empty)');

  const tail = await ssh.execCommand("pm2 logs legalcoop-api --lines 80 --nostream | tail -n 120");
  console.log('--- pm2 logs tail ---');
  console.log(tail.stdout || tail.stderr || '(empty)');

  ssh.dispose();
}

main().catch((e) => {
  console.error(e);
  ssh.dispose();
  process.exit(1);
});
