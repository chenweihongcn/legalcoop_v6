const { NodeSSH } = require(require('path').join(__dirname, 'legalcoop-api-node', 'node_modules', 'node-ssh'));
(async () => {
  const s = new NodeSSH();
  await s.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

  const r1 = await s.execCommand("curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/api/platform/interest-rate-index/LPR_1Y");
  console.log('LPR_1Y API status:', r1.stdout);

  const r2 = await s.execCommand("curl -s http://localhost:3000/api/platform/interest-rate-index/PBOC_LOAN_1Y 2>/dev/null | python3 -c \"import sys,json;d=json.load(sys.stdin);print('count:',len(d.get('data',[])))\" 2>/dev/null || echo 'parse failed'");
  console.log('PBOC_LOAN_1Y:', r2.stdout);

  const r3 = await s.execCommand("pm2 jlist 2>/dev/null | python3 -c \"import sys,json;apps=json.load(sys.stdin);a=[x for x in apps if x['name']=='legalcoop-api'][0];print('status:',a['pm2_env']['status'],'restarts:',a['pm2_env']['restart_time'])\"");
  console.log('PM2:', r3.stdout);

  s.dispose();
})().catch(e => { console.error(e); process.exit(1); });
