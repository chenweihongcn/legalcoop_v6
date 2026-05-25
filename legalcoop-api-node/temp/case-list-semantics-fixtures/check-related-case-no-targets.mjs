import fs from 'node:fs';

const BASE_URL = 'https://test.legalcoop.cn';
const OUTPUT_FILE = new URL('./related-case-no-target-check.json', import.meta.url);
const TARGET_CASE_IDS = ['CASE-XAZYUYQ5', 'CASE-3JEQ6DH9'];

async function login() {
  const attempts = [
    { username: 'zhangchunxi', identifier: 'zhangchunxi', password: 'Legalcoop123', tenantSlug: 'test' },
    { username: 'zhangchunxi', password: 'Legalcoop123', tenantSlug: 'test' }
  ];
  for (const body of attempts) {
    const response = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const payload = await response.json().catch(() => null);
    const tokenPayload = payload?.data?.accessToken ? payload.data : payload;
    if (response.ok && tokenPayload?.accessToken) return tokenPayload.accessToken;
  }
  throw new Error('login failed');
}

async function fetchJson(url, token) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const payload = await response.json().catch(() => null);
  return { status: response.status, payload };
}

async function main() {
  const token = await login();
  const listUrl = new URL(`${BASE_URL}/api/tenant/cases/my`);
  listUrl.searchParams.set('pageNo', '1');
  listUrl.searchParams.set('pageSize', '50');
  listUrl.searchParams.set('view', 'execution');
  listUrl.searchParams.set('scope', 'mine');
  const listResponse = await fetchJson(listUrl, token);
  const listItems = (listResponse.payload?.data?.items || [])
    .filter((item) => TARGET_CASE_IDS.includes(item.id))
    .map((item) => ({
      caseId: item.id,
      caseNo: item.caseNo,
      relatedCaseNo: item.relatedCaseNo || null,
      mainStatusCode: item.mainStatusCode || null
    }));

  const detailItems = [];
  for (const caseId of TARGET_CASE_IDS) {
    const detailResponse = await fetchJson(`${BASE_URL}/api/tenant/cases/${caseId}`, token);
    detailItems.push({
      caseId,
      status: detailResponse.status,
      relatedCaseNo: detailResponse.payload?.data?.relatedCaseNo ?? null,
      caseNo: detailResponse.payload?.data?.caseNo ?? null
    });
  }

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify({
    generatedAt: new Date().toISOString(),
    listItems,
    detailItems
  }, null, 2));
}

main().catch((error) => {
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify({
    generatedAt: new Date().toISOString(),
    error: error.stack || error.message || String(error)
  }, null, 2));
  console.error(error.stack || error.message || String(error));
  process.exit(1);
});