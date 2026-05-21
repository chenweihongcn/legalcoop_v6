const { Client } = require('ssh2');
const c = new Client();
c.on('ready', () => {
  const cmd = "curl -s 'http://localhost:3000/api/platform/interest-rate-index/entries?indexCode=LPR_5Y'";
  c.exec(cmd, (e, s) => {
    let b = '';
    s.on('data', d => b += d);
    s.on('close', () => {
      const j = JSON.parse(b);
      const items = j.data || j;
      console.log('Total:', items.length);
      items.slice(0, 5).forEach(x => console.log(x.effectiveDate, x.rateValue));
      // check for ISO timestamps
      const hasISO = items.some(x => String(x.effectiveDate).includes('T'));
      console.log('Has ISO timestamps:', hasISO);
      // check unique rate values
      const rates = [...new Set(items.map(x => x.rateValue))];
      console.log('Unique rates:', rates.length, rates);
      c.end();
    });
  });
});
c.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
