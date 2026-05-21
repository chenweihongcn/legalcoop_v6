import fs from 'node:fs/promises';
const tenantAccounts = [
  { key: 'scopefullview', tenantSlug: 'test', username: 'scopefullview', password: 'scopefullview123' },
  { key: 'businessLead', tenantSlug: 'test', username: 'panxueliang', password: 'Legalcoop123' },
  { key: 'leadLawyer', tenantSlug: 'test', username: 'zhangchunxi', password: 'Legalcoop123' },
  { key: 'nonMember', tenantSlug: 'test', username: 'luxiaoman', password: 'Legalcoop123' },
  { key: 'crossTenantAdmin', tenantSlug: 'liangjian', username: 'admin', password: 'admin123' }
];
const results = {};
for (const account of tenantAccounts) {
  const resp = await fetch('https://test.legalcoop.cn/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: account.username, identifier: account.username, password: account.password, tenantSlug: account.tenantSlug })
  });
  const data = await resp.json();
  const token = data.accessToken || data.data?.accessToken || data.token || data.data?.token;
  if (!token) throw new Error(`no token for ${account.key}: ${JSON.stringify(data).slice(0,200)}`);
  results[account.key] = { ...account, token };
}
await fs.writeFile('temp/export-smoke-tokens.json', JSON.stringify(results, null, 2), 'utf8');
console.log('wrote temp/export-smoke-tokens.json');
