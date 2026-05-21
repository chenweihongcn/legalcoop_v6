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

  const DB = "docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -t";

  // Count by source
  const bySource = await run(`${DB} -c "SELECT source_label, COUNT(*) FROM platform_app.interest_rate_index_entries GROUP BY source_label ORDER BY count DESC"`);
  console.log('=== Records by source ===');
  console.log(bySource.trim());

  // Count by index_code
  const byCode = await run(`${DB} -c "SELECT index_code, COUNT(*) FROM platform_app.interest_rate_index_entries GROUP BY index_code ORDER BY index_code"`);
  console.log('\n=== Records by index_code ===');
  console.log(byCode.trim());

  // Check if any Tushare records remain
  const tushare = await run(`${DB} -c "SELECT id, index_code, effective_date, rate_value, source_label FROM platform_app.interest_rate_index_entries WHERE source_label ILIKE '%tushare%' OR id LIKE 'TS-%' LIMIT 10"`);
  console.log('\n=== Tushare records ===');
  console.log(tushare.trim() || '(none)');

  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: process.env.SSH_PASSWORD });
