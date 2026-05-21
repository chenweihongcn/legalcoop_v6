import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';

const conn = new Client();
conn.on('ready', async () => {
  function run(cmd) {
    return new Promise((resolve, reject) => {
      conn.exec(cmd, (err, stream) => {
        if (err) return reject(err);
        let out = '';
        stream.on('data', d => out += d);
        stream.stderr.on('data', d => {});
        stream.on('close', () => resolve(out));
      });
    });
  }

  // Get token from DB
  const DB = "docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -t -A";
  const token = (await run(`${DB} -c "SELECT config_value FROM platform_app.system_config WHERE config_key='TUSHARE_TOKEN'"`)).trim();
  console.log('Token:', token.slice(0,8) + '...');

  // Call Tushare API from server
  const curlCmd = `curl -s -X POST https://api.tushare.pro -H 'Content-Type: application/json' -d '{"api_name":"shibor_lpr","token":"${token}","params":{},"fields":"date,lpr_1y,lpr_5y"}' | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('code:', d.get('code'))
print('msg:', d.get('msg'))
fields = d.get('data',{}).get('fields',[])
items = d.get('data',{}).get('items',[])
print('fields:', fields)
print('total items:', len(items))
if items:
    print('first 5:', items[:5])
    print('last 5:', items[-5:])
    # Check for None values
    nones_1y = sum(1 for r in items if r[fields.index('lpr_1y')] is None)
    nones_5y = sum(1 for r in items if r[fields.index('lpr_5y')] is None)
    print(f'lpr_1y None count: {nones_1y}/{len(items)}')
    print(f'lpr_5y None count: {nones_5y}/{len(items)}')
"`;
  const result = await run(curlCmd);
  console.log(result);

  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: process.env.SSH_PASSWORD });
