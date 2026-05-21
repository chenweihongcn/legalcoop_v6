const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
(async () => {
  const s = new NodeSSH();
  await s.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810', readyTimeout: 30000 });
  const r = await s.execCommand("sudo -u postgres psql -d legalcoop -c \"SELECT level, code, parent_code, name FROM platform_app.asset_dicts ORDER BY level, parent_code, code\"");
  console.log(r.stdout);
  if (r.stderr) console.log('STDERR:', r.stderr);
  s.dispose();
})();
