const { Client } = require('ssh2');
const c = new Client();
c.on('ready', () => {
  const cmd1 = "curl -s 'http://localhost:3000/api/platform/interest-rate-index/entries?indexCode=LPR_1Y'";
  const cmd5 = "curl -s 'http://localhost:3000/api/platform/interest-rate-index/entries?indexCode=LPR_5Y'";
  c.exec(cmd1, (e, s) => {
    let b = '';
    s.on('data', d => b += d);
    s.on('close', () => {
      const items1 = (JSON.parse(b).data || JSON.parse(b));
      c.exec(cmd5, (e2, s2) => {
        let b2 = '';
        s2.on('data', d => b2 += d);
        s2.on('close', () => {
          const items5 = (JSON.parse(b2).data || JSON.parse(b2));
          
          // Latest rates
          const sorted1 = items1.sort((a,b) => b.effectiveDate.localeCompare(a.effectiveDate));
          const sorted5 = items5.sort((a,b) => b.effectiveDate.localeCompare(a.effectiveDate));
          
          console.log('=== LPR_1Y (latest 5) ===');
          sorted1.slice(0, 5).forEach(x => console.log(x.effectiveDate, x.rateValue, `${(x.rateValue*100).toFixed(2)}%`));
          console.log('Total 1Y:', items1.length);
          
          console.log('\n=== LPR_5Y (latest 5) ===');
          sorted5.slice(0, 5).forEach(x => console.log(x.effectiveDate, x.rateValue, `${(x.rateValue*100).toFixed(2)}%`));
          console.log('Total 5Y:', items5.length);
          
          // Compare at same date
          console.log('\n=== Comparison at latest date ===');
          console.log('1Y latest:', sorted1[0]?.effectiveDate, `${(sorted1[0]?.rateValue*100).toFixed(2)}%`);
          console.log('5Y latest:', sorted5[0]?.effectiveDate, `${(sorted5[0]?.rateValue*100).toFixed(2)}%`);
          console.log('1Y > 5Y?', sorted1[0]?.rateValue > sorted5[0]?.rateValue);
          
          // Check if data might be swapped - look at historical ranges
          const rates1 = items1.map(x => x.rateValue);
          const rates5 = items5.map(x => x.rateValue);
          console.log('\n=== Rate ranges ===');
          console.log('1Y range:', Math.min(...rates1), '~', Math.max(...rates1), `(${(Math.min(...rates1)*100).toFixed(2)}% ~ ${(Math.max(...rates1)*100).toFixed(2)}%)`);
          console.log('5Y range:', Math.min(...rates5), '~', Math.max(...rates5), `(${(Math.min(...rates5)*100).toFixed(2)}% ~ ${(Math.max(...rates5)*100).toFixed(2)}%)`);
          
          c.end();
        });
      });
    });
  });
});
c.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
