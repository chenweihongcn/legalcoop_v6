const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');

(async () => {
  try {
    const ssh = new NodeSSH();
    await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810', readyTimeout: 30000 });
    const commands = [
      ['root', "curl -s -o /tmp/root.out -w '%{http_code}' http://localhost:3000/; echo; cat /tmp/root.out | head -c 200; rm -f /tmp/root.out"],
      ['tenant-cases', "curl -s -o /tmp/cases.out -w '%{http_code}' http://localhost:3000/api/tenant/cases; echo; cat /tmp/cases.out | head -c 200; rm -f /tmp/cases.out"],
    ];
    for (const [label, cmd] of commands) {
      console.log(`\n[${label}]`);
      const r = await ssh.execCommand(cmd);
      if (r.stdout) console.log(r.stdout);
      if (r.stderr) console.log('[stderr]', r.stderr);
    }
    ssh.dispose();
  } catch (e) {
    console.error('[ERROR]', e.message);
    process.exit(1);
  }
})();
