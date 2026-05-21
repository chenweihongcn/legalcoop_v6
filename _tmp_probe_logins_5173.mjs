const base = 'http://127.0.0.1:5173';
const accounts = ['admin','panxueliang','scopefullview','zhangchunxi','zhaozhangjun','luxiaoman'];
for (const username of accounts) {
  const resp = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, identifier: username, password: 'admin123', tenantSlug: 'test' })
  });
  const text = await resp.text();
  let code = '';
  try { const parsed = JSON.parse(text); code = parsed?.code || parsed?.data?.code || ''; } catch {}
  console.log(JSON.stringify({ username, status: resp.status, ok: resp.ok, code, body: text.slice(0, 160) }));
}
