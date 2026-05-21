#!/usr/bin/env node
// Cleanup all Playwright test subjects and edges from CASE-6K77SRLS
import { request } from 'playwright';

const BASE = 'https://legalcoop.cn';

(async () => {
  const api = await request.newContext({ baseURL: BASE, ignoreHTTPSErrors: true, extraHTTPHeaders: { 'Content-Type': 'application/json' } });
  const lr = await api.post('/api/auth/login', { data: { username: 'admin.liangjian', password: 'admin123', tenantSlug: 'liangjian' } });
  const lj = await lr.json();
  const token = lj?.accessToken || lj?.data?.accessToken;
  const authed = await request.newContext({ baseURL: BASE, ignoreHTTPSErrors: true, extraHTTPHeaders: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });

  const CASE_ID = 'CASE-6K77SRLS';

  // 1. Delete all Playwright test edges
  const gr = await authed.get(`/api/tenant/cases/${CASE_ID}/graph`);
  const gj = await gr.json();
  const edges = gj?.data?.edges || gj?.edges || [];
  let edgeDel = 0;
  for (const e of edges) {
    if (String(e.dataSource || '').includes('PWG-')) {
      const dr = await authed.delete(`/api/tenant/cases/${CASE_ID}/graph/edges/${e.id}`);
      console.log(`  edge ${e.id} del: ${dr.status()}`);
      edgeDel++;
    }
  }
  console.log(`Deleted ${edgeDel} test edges`);

  // 2. Delete all Playwright test subjects (name starts with PWG-)
  const sr = await authed.get(`/api/cases/${CASE_ID}/subjects`);
  const sj = await sr.json();
  const subjects = sj?.data?.items || sj?.data || sj?.items || [];
  let subDel = 0;
  for (const s of subjects) {
    const name = s.name || s.subjectName || '';
    const relId = s.relationId || s.id || '';
    if (name.startsWith('PWG-')) {
      const dr = await authed.delete(`/api/cases/${CASE_ID}/subjects/${relId}`);
      console.log(`  subject "${name}" (rel=${relId}) del: ${dr.status()}`);
      subDel++;
    }
  }
  console.log(`Deleted ${subDel} test subjects`);

  // Verify
  const vr = await authed.get(`/api/tenant/cases/${CASE_ID}/graph`);
  const vj = await vr.json();
  const remaining = (vj?.data?.nodes || []).filter(n => (n.label || '').startsWith('PWG-'));
  console.log(`Remaining PWG nodes: ${remaining.length}`);

  await api.dispose();
  await authed.dispose();
})();
