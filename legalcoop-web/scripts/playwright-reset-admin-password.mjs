import { request } from '@playwright/test';

(async () => {
  const baseURL = 'https://legalcoop.cn';
  const api = await request.newContext({ baseURL, ignoreHTTPSErrors: true });

  const headers = {
    'Content-Type': 'application/json',
    'x-platform-role': 'SUPER_ADMIN'
  };

  try {
    // 1. 获取租户列表，找 liangjian
    const listResp = await api.get('/api/platform/tenants', { headers });
    const listJson = await listResp.json();
    const items = listJson?.data?.items ?? [];
    const tenant = items.find(t => t.slug === 'liangjian');

    if (!tenant) {
      console.log(JSON.stringify({
        ok: false,
        message: 'liangjian 租户不存在，当前租户列表:',
        items
      }, null, 2));
      process.exit(1);
    }

    const tid = tenant.tenantId;
    console.log(`找到租户: ${tenant.tenantName} (${tid})`);

    // 2. 获取用户列表，找 admin
    const usersResp = await api.get(`/api/platform/tenants/${encodeURIComponent(tid)}/users`, { headers });
    const usersJson = await usersResp.json();
    const users = usersJson?.data?.items ?? usersJson?.data ?? [];
    const adminUser = users.find(u => u.loginName === 'admin' || u.username === 'admin');

    if (!adminUser) {
      console.log(JSON.stringify({
        ok: false,
        message: 'admin 账号未找到，当前用户列表:',
        users
      }, null, 2));
      process.exit(1);
    }

    const uid = adminUser.userId || adminUser.id;
    console.log(`找到用户: ${adminUser.displayName || adminUser.loginName} (${uid})`);

    // 3. 重置密码为 admin123
    const resetResp = await api.post(
      `/api/platform/tenants/${encodeURIComponent(tid)}/users/${encodeURIComponent(uid)}/reset-password`,
      {
        headers,
        data: {
          newPassword: 'admin123',
          mustResetAfterChange: false
        }
      }
    );

    const resetJson = await resetResp.json();

    const result = {
      ok: resetResp.ok(),
      status: resetResp.status(),
      tenantId: tid,
      userId: uid,
      loginName: adminUser.loginName || adminUser.username,
      response: resetJson
    };

    console.log(JSON.stringify(result, null, 2));

    if (!resetResp.ok()) process.exit(1);
  } finally {
    await api.dispose();
  }
})();
