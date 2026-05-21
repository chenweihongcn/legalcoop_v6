import { NodeSSH } from 'node-ssh';

const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  const res = await ssh.execCommand("cd /opt/legalcoop/legalcoop-api-node && grep -R -n 'internal_no' . || true");
  console.log(res.stdout || '(no match)');
  if (res.stderr) console.error(res.stderr);
  ssh.dispose();
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
