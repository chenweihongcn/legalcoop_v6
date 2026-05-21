const { Client } = require('ssh2');
const c = new Client();
c.on('ready', () => {
  // Check if 1Y data has abnormally high rates, and if data may be swapped
  const cmd = `psql -U legalcoop -d legalcoop -t -A -F'|' -c "
    SELECT index_code, effective_date, rate_value,
           rate_value * 100 as pct
    FROM platform_app.interest_rate_index_entries
    WHERE index_code IN ('LPR_1Y','LPR_5Y')
    ORDER BY index_code, effective_date
  "`;
  c.exec('docker exec legalcoop-postgres ' + cmd, (e, s) => {
    let b = '';
    s.on('data', d => b += d);
    s.stderr.on('data', d => process.stderr.write(d));
    s.on('close', () => {
      const lines = b.trim().split('\n').filter(l => l.trim());
      const data1Y = [];
      const data5Y = [];
      for (const line of lines) {
        const [code, date, rate, pct] = line.split('|');
        const entry = { date, rate: parseFloat(rate), pct: parseFloat(pct) };
        if (code === 'LPR_1Y') data1Y.push(entry);
        else data5Y.push(entry);
      }
      
      console.log('=== LPR_1Y all entries (oldest first) ===');
      data1Y.forEach(x => console.log(x.date, `${x.pct.toFixed(2)}%`));
      console.log('\n=== LPR_5Y all entries (oldest first) ===');
      data5Y.forEach(x => console.log(x.date, `${x.pct.toFixed(2)}%`));
      
      // Find dates where 1Y > 5Y (abnormal)
      console.log('\n=== Dates where 1Y rate > 5Y rate (ABNORMAL) ===');
      for (const e1 of data1Y) {
        // Find matching 5Y entry at same date
        const e5 = data5Y.find(x => x.date === e1.date);
        if (e5 && e1.rate > e5.rate) {
          console.log(e1.date, `1Y=${e1.pct.toFixed(2)}%`, `5Y=${e5.pct.toFixed(2)}%`);
        }
      }

      // Check real LPR reference: 1Y LPR started at 4.25% (2019-08-20), 5Y at 4.85%
      console.log('\n=== 1Y entries > 4.35% (suspicious) ===');
      data1Y.filter(x => x.pct > 4.35).forEach(x => console.log(x.date, `${x.pct.toFixed(2)}%`));
      
      c.end();
    });
  });
});
c.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
