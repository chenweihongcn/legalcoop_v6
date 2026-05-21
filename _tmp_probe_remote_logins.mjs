const base = 'https://test.legalcoop.cn';
const accounts = ['admin','panxueliang','scopefullview','zhangchunxi','zhaozhangjun','luxiaoman'];
for (const username of accounts) {
  const resp = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, identifier: username, password: 'admin123', tenantSlug: 'test' })
  });
  const text = await resp.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch {}
  const token = parsed?.data?.token || parsed?.token || null;
  console.log(JSON.stringify({ username, status: resp.status, ok: resp.ok, code: parsed?.code || '', hasToken: !!token, body: text.slice(0, 120) }));
}
