const candidates = [
  { username: 'admin', password: 'platform123' },
  { username: 'admin', password: 'admin123' },
  { username: 'platform', password: 'platform123' }
];
for (const c of candidates) {
  const resp = await fetch('https://test.legalcoop.cn/api/platform/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(c)
  });
  const text = await resp.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch {}
  console.log(JSON.stringify({ ...c, status: resp.status, ok: resp.ok, hasToken: !!(parsed?.data?.token || parsed?.token || parsed?.accessToken || parsed?.data?.accessToken), body: text.slice(0, 160) }));
}
