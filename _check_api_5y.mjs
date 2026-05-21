import { Client } from 'ssh2';
const c = new Client();
c.on('ready', () => {
  c.exec("curl -s 'http://localhost:3000/api/platform/interest-rate-index/entries?indexCode=LPR_5Y'", (e, s) => {
    let buf = '';
    s.on('data', d => buf += d);
    s.on('close', () => {
      const j = JSON.parse(buf);
      const items = j.data || j;
      console.log('Total:', items.length);
      items.slice(0, 5).forEach(x => console.log(x.effectiveDate, x.rateValue));
      c.end();
    });
  });
});
c.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
