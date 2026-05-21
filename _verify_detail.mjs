// Verification script: test platform list + detail API
import http from 'node:http';

function req(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const opts = { hostname: '127.0.0.1', port: 3000, path, method, headers: { 'Content-Type': 'application/json' } };
    if (token) opts.headers['Authorization'] = `Bearer ${token}`;
    const r = http.request(opts, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(d) }); } catch { resolve({ status: res.statusCode, body: d }); } });
    });
    r.on('error', reject);
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
}

async function main() {
  console.log('=== Step 1: Platform Login ===');
  const login = await req('POST', '/api/platform/auth/login', { username: 'admin', password: 'admin123' });
  console.log('Login status:', login.status, 'code:', login.body?.code);
  if (login.status !== 200 || !login.body?.data?.token) {
    console.log('Login failed, body:', JSON.stringify(login.body));
    // Try to check if we have platform users
    console.log('\n=== Checking platform_users... ===');
    return;
  }
  const token = login.body.data.token;
  console.log('Token obtained.');

  console.log('\n=== Step 2: Platform Tenant List ===');
  const list = await req('GET', '/api/platform/tenants', null, token);
  console.log('List status:', list.status);
  const items = list.body?.data?.items || [];
  console.log('Items count:', items.length);
  items.forEach(t => console.log(`  ${t.tenantId} | ${t.tenantName} | ${t.status}`));

  if (!items.length) {
    console.log('No tenants to test detail with');
    return;
  }

  const testId = items[0].tenantId;
  console.log(`\n=== Step 3: Platform Tenant Detail (${testId}) ===`);
  const detail = await req('GET', `/api/platform/tenants/${testId}`, null, token);
  console.log('Detail status:', detail.status);
  console.log('Detail body:', JSON.stringify(detail.body, null, 2));

  console.log('\n=== Step 4: Platform Tenant Status ===');
  const status = await req('GET', `/api/platform/tenants/${testId}/status`, null, token);
  console.log('Status status:', status.status, JSON.stringify(status.body));

  console.log('\n=== Step 5: Platform Tenant Profile ===');
  const profile = await req('GET', `/api/platform/tenants/${testId}/profile`, null, token);
  console.log('Profile status:', profile.status, JSON.stringify(profile.body));

  console.log('\n=== Step 6: Non-platform path should NOT access detail ===');
  // Without token (should get 401)
  const noAuth = await req('GET', `/api/platform/tenants/${testId}`, null, null);
  console.log('No-auth detail status:', noAuth.status, '(expected 401)');

  console.log('\n=== RESULT SUMMARY ===');
  console.log('List      :', list.status === 200 ? 'PASS' : 'FAIL', `(${list.status})`);
  console.log('Detail    :', detail.status === 200 ? 'PASS' : 'FAIL', `(${detail.status})`);
  console.log('Status    :', status.status === 200 ? 'PASS' : 'FAIL', `(${status.status})`);
  console.log('Profile   :', profile.status === 200 ? 'PASS' : 'FAIL', `(${profile.status})`);
  console.log('No-auth   :', noAuth.status === 401 ? 'PASS' : 'FAIL', `(${noAuth.status})`);
}

main().catch(console.error);
