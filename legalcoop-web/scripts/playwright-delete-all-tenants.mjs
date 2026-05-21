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
      console.log(JSON.stringify({ ok: false, step: 'list-before', status: listResp.status(), body: listText }, null, 2));
      process.exit(1);
    }

    const listJson = JSON.parse(listText);
    const items = Array.isArray(listJson?.data?.items) ? listJson.data.items : [];

    const deleted = [];
    const failed = [];

    for (const t of items) {
      const tid = String(t.tenantId || '').trim();
      if (!tid) continue;
      const delResp = await api.delete(`/api/platform/tenants/${encodeURIComponent(tid)}?hard=true`, { headers });
      const delText = await delResp.text();
      let delJson = null;
      try { delJson = JSON.parse(delText); } catch {}

      if (delResp.ok()) {
        deleted.push({ tenantId: tid, status: delResp.status(), response: delJson || delText });
      } else {
        failed.push({ tenantId: tid, status: delResp.status(), response: delJson || delText });
      }
    }

    const listAfterResp = await api.get('/api/platform/tenants', { headers });
    const listAfterText = await listAfterResp.text();
    let listAfterJson = null;
    try { listAfterJson = JSON.parse(listAfterText); } catch {}

    const remaining = Array.isArray(listAfterJson?.data?.items) ? listAfterJson.data.items : [];

    const result = {
      ok: failed.length === 0,
      beforeCount: items.length,
      deletedCount: deleted.length,
      failedCount: failed.length,
      remainingCount: remaining.length,
      deleted,
      failed,
      remaining
    };

    console.log(JSON.stringify(result, null, 2));

    if (failed.length > 0) process.exit(2);
  } finally {
    await api.dispose();
  }
})();
