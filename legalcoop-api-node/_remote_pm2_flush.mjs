import { NodeSSH } from 'node-ssh';

const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  const res = await ssh.execCommand('pm2 flush legalcoop-api && pm2 logs legalcoop-api --lines 5 --nostream');
  console.log(res.stdout || '(no stdout)');
  if (res.stderr) console.error(res.stderr);
  ssh.dispose();
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
