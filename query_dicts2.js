const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
(async () => {
  const s = new NodeSSH();
  await s.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810', readyTimeout: 30000 });
  const r = await s.execCommand("sudo -u postgres psql -d legalcoop -t -c \"SELECT level, code, parent_code, name FROM platform_app.asset_dicts WHERE level IN (1,2) ORDER BY level, parent_code, code\"");
  console.log(r.stdout);
  s.dispose();
})();
