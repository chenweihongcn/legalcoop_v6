const token = process.argv[2];
const view = process.argv[3] || 'all';
const scope = process.argv[4] || 'mine';
const keyword = process.argv[5] || '';
const pageNo = process.argv[6] || '1';
const pageSize = process.argv[7] || '20';
const url = new URL('https://test.legalcoop.cn/api/tenant/cases/my');
if (scope !== 'mine') {
  url.pathname = '/api/tenant/cases';
  url.searchParams.set('scope', scope);
}
url.searchParams.set('view', view);
url.searchParams.set('pageNo', pageNo);
url.searchParams.set('pageSize', pageSize);
if (keyword) url.searchParams.set('keyword', keyword);
(async () => {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const text = await res.text();
  console.log(JSON.stringify({ url: String(url), status: res.status, body: JSON.parse(text) }, null, 2));
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
