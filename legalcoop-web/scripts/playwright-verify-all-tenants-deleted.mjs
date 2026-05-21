import { request } from '@playwright/test';

(async () => {
  const baseURL = 'https://legalcoop.cn';
  const api = await request.newContext({ baseURL, ignoreHTTPSErrors: true });

  try {
    const headers = {
      'Content-Type': 'application/json',
      'x-platform-role': 'SUPER_ADMIN'
    };

    const listResp = await api.get('/api/platform/tenants', { headers });
    const listText = await listResp.text();
    if (!listResp.ok()) {
      console.log(JSON.stringify({ ok: false, status: listResp.status(), body: listText }, null, 2));
      process.exit(1);
    }

    const listJson = JSON.parse(listText);
    const items = Array.isArray(listJson?.data?.items) ? listJson.data.items : [];

    const result = {
      ok: items.length === 0,
      remainingCount: items.length,
      items,
      message: items.length === 0 ? '平台已彻底清空，无任何租户!' : `仍有 ${items.length} 个租户未删除`
    };

    console.log(JSON.stringify(result, null, 2));

    if (items.length > 0) process.exit(1);
  } finally {
    await api.dispose();
  }
})();
