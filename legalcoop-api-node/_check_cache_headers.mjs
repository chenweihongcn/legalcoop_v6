import { NodeSSH } from 'node-ssh';

const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

  const cmds = [
    { name: 'dict-manage', cmd: "curl -I -sS https://legalcoop.cn/app/dict-manage | head -n 20" },
    { name: 'root', cmd: "curl -I -sS https://legalcoop.cn/ | head -n 20" },
    { name: 'index-js', cmd: "curl -I -sS https://legalcoop.cn/assets/index-C4BIVGPX.js | head -n 20" },
  ];

  for (const item of cmds) {
    const r = await ssh.execCommand(item.cmd);
    console.log(`--- ${item.name} ---`);
    console.log(r.stdout || r.stderr || '(empty)');
  }

  ssh.dispose();
}

run().catch((e) => {
  console.error(e);
  ssh.dispose();
  process.exit(1);
});
