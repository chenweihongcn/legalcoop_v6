const loginResp = await fetch('https://test.legalcoop.cn/api/platform/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'admin', password: 'platform123' })
});
const loginData = await loginResp.json();
const token = loginData.accessToken || loginData.data?.accessToken || loginData.token || loginData.data?.token;
if (!token) throw new Error('no platform token');
const tenantResp = await fetch('https://test.legalcoop.cn/api/platform/tenants?pageNo=1&pageSize=100', { headers: { Authorization: `Bearer ${token}` } });
const tenantData = await tenantResp.json();
const tenant = (tenantData.data?.items || tenantData.items || []).find((item) => item.slug === 'test');
if (!tenant) throw new Error('test tenant not found');
const tenantId = tenant.tenantId || tenant.id;
const usersResp = await fetch(`https://test.legalcoop.cn/api/platform/tenants/${tenantId}/users?pageNo=1&pageSize=100`, { headers: { Authorization: `Bearer ${token}` } });
const usersData = await usersResp.json();
const users = usersData.data?.items || usersData.items || [];
const targets = ['admin','panxueliang','scopefullview','zhangchunxi','zhaozhangjun','luxiaoman'];
const rows = users.filter((u) => targets.includes(String(u.loginName || '').trim())).map((u) => ({
  loginName: u.loginName,
  displayName: u.displayName,
  roleCode: u.roleCode,
  plainPassword: u.plainPassword,
  status: u.status,
  userId: u.userId,
  tenantId: u.tenantId
}));
console.log(JSON.stringify({ tenantId, rows }, null, 2));
