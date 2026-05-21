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

  const DB = "docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop";

  // Check 5Y rate values with full precision
  const r5y = await run(`${DB} -c "SELECT effective_date, rate_value, rate_value::text as rate_text, id FROM platform_app.interest_rate_index_entries WHERE index_code='LPR_5Y' ORDER BY effective_date DESC LIMIT 20"`);
  console.log('=== LPR_5Y (last 20) ===');
  console.log(r5y);

  // Check 1Y for comparison
  const r1y = await run(`${DB} -c "SELECT effective_date, rate_value, rate_value::text as rate_text, id FROM platform_app.interest_rate_index_entries WHERE index_code='LPR_1Y' ORDER BY effective_date DESC LIMIT 20"`);
  console.log('=== LPR_1Y (last 20) ===');
  console.log(r1y);

  // Check how API returns the data (effective_date type)
  const colType = await run(`${DB} -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='platform_app' AND table_name='interest_rate_index_entries' AND column_name IN ('effective_date','rate_value')"`);
  console.log('=== Column types ===');
  console.log(colType);

  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: process.env.SSH_PASSWORD });
