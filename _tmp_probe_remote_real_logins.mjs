const accounts = [
  ['scopefullview', 'scopefullview123'],
  ['panxueliang', 'Legalcoop123'],
  ['zhangchunxi', 'Legalcoop123'],
  ['luxiaoman', 'Legalcoop123']
];
for (const [username, password] of accounts) {
  const resp = await fetch('https://test.legalcoop.cn/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, identifier: username, password, tenantSlug: 'test' })
  });
  const data = await resp.json().catch(() => ({}));
  const token = data.accessToken || data.data?.accessToken || data.token || data.data?.token;
  console.log(JSON.stringify({ username, status: resp.status, ok: resp.ok, hasToken: !!token, keys: Object.keys(data || {}) }));
}
