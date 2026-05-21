import { request } from '@playwright/test';

function stamp() {
  const d = new Date();
  const y = d.getFullYear().toString().slice(-2);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${y}${m}${day}${hh}${mm}${ss}`;
}

(async () => {
  const baseURL = 'https://legalcoop.cn';
  const suffix = stamp();
  const slug = `team-${suffix}`;
  const tenantName = `Playwright新团队-${suffix}`;

  const api = await request.newContext({ baseURL, ignoreHTTPSErrors: true });
  try {
    const res = await api.post('/api/platform/tenants', {
      headers: {
        'Content-Type': 'application/json',
        'x-platform-role': 'SUPER_ADMIN'
      },
      data: {
        tenantName,
        slug,
        adminLoginName: 'admin',
        adminPassword: 'admin123',
        adminDisplayName: '管理员'
      }
    });

    const status = res.status();
    const bodyText = await res.text();
    let body;
    try {
      body = JSON.parse(bodyText);
    } catch {
      body = { raw: bodyText };
    }

    console.log(JSON.stringify({
      ok: status >= 200 && status < 300,
      status,
      request: { tenantName, slug },
      response: body
    }, null, 2));

    if (!(status >= 200 && status < 300)) process.exit(1);
  } finally {
    await api.dispose();
  }
})();
