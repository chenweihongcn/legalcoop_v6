const { Client } = require('ssh2');
const c = new Client();
c.on('ready', () => {
  const cmd = `psql -U legalcoop -d legalcoop -t -A -F'|' -c "
    SELECT index_code, effective_date, rate_value
    FROM platform_app.interest_rate_index_entries
    WHERE index_code IN ('LPR_1Y','LPR_5Y')
    ORDER BY index_code, effective_date
  "`;
  c.exec('docker exec legalcoop-postgres ' + cmd, (e, s) => {
    let b = '';
    s.on('data', d => b += d);
    s.on('close', () => {
      const lines = b.trim().split('\n').filter(l => l.trim());
      const data1Y = [], data5Y = [];
      for (const line of lines) {
        const [code, date, rate] = line.split('|');
        const entry = { effectiveDate: date, rateValue: parseFloat(rate) };
        if (code === 'LPR_1Y') data1Y.push(entry);
        else data5Y.push(entry);
      }

      // Simulate frontend calculation for both tenors
      function simulate(rawEntries, label, startStr, endStr) {
        // Sort ascending
        rawEntries.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
        // Dedup
        const rateEntries = [];
        for (const r of rawEntries) {
          if (rateEntries.length === 0 || r.rateValue !== rateEntries[rateEntries.length - 1].rateValue) {
            rateEntries.push(r);
          }
        }
        console.log(`\n=== ${label} ===`);
        console.log(`Raw entries: ${rawEntries.length}, Deduped: ${rateEntries.length}`);
        console.log(`Rate entries (deduped):`);
        rateEntries.forEach(r => console.log(`  ${r.effectiveDate}  ${(r.rateValue*100).toFixed(2)}%`));

        function findRateAt(dateStr) {
          let result = 0;
          for (const r of rateEntries) {
            if (r.effectiveDate <= dateStr) result = r.rateValue;
            else break;
          }
          return result;
        }

        // Cut points: start, end, + rate change dates
        const cutPoints = new Set([startStr, endStr]);
        for (const r of rateEntries) {
          if (r.effectiveDate > startStr && r.effectiveDate < endStr) cutPoints.add(r.effectiveDate);
        }
        const sortedPoints = Array.from(cutPoints).sort();
        
        const base = 100000; // 10万本金
        const lprMultiple = 1;
        let total = 0;
        console.log(`\nSegments (base=${base}, period: ${startStr} ~ ${endStr}):`);
        for (let i = 0; i < sortedPoints.length - 1; i++) {
          const from = sortedPoints[i];
          const to = sortedPoints[i + 1];
          const days = Math.round((new Date(to + 'T12:00:00').getTime() - new Date(from + 'T12:00:00').getTime()) / 86400000);
          if (days <= 0) continue;
          const annualRate = findRateAt(from) * lprMultiple;
          const dailyRate = annualRate / 365;
          const interest = Math.round(base * dailyRate * days * 100) / 100;
          total += interest;
          console.log(`  ${from} ~ ${to}: ${days}天, 年利率${(annualRate*100).toFixed(2)}%, 利息${interest.toFixed(2)}`);
        }
        console.log(`TOTAL interest: ${total.toFixed(2)}`);
        return total;
      }

      // Test with a sample case period
      const start = '2023-01-01';
      const end = '2026-03-20';
      console.log(`\n======= Test Period: ${start} ~ ${end} =======`);
      const t1 = simulate([...data1Y], 'LPR_1Y', start, end);
      const t5 = simulate([...data5Y], 'LPR_5Y', start, end);
      console.log(`\n======= RESULT =======`);
      console.log(`1Y total: ¥${t1.toFixed(2)}`);
      console.log(`5Y total: ¥${t5.toFixed(2)}`);
      console.log(`1Y > 5Y?`, t1 > t5, `(diff: ¥${(t1 - t5).toFixed(2)})`);

      c.end();
    });
  });
});
c.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
