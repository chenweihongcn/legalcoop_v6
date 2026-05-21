#!/usr/bin/env node
import { chromium, request } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'https://legalcoop.cn';
const USERNAME = process.env.LOGIN_USERNAME || 'admin.liangjian';
const PASSWORD = process.env.LOGIN_PASSWORD || 'admin123';
const TENANT_SLUG = process.env.TENANT_SLUG || 'liangjian';

function stamp() {
  return new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
}

async function readJson(resp) {
  const t = await resp.text();
  try { return t ? JSON.parse(t) : {}; } catch { return { raw: t }; }
}

function pickToken(payload) {
  return payload?.data?.accessToken || payload?.data?.token || payload?.accessToken || payload?.token || '';
}

function pickCases(payload) {
  if (Array.isArray(payload?.data?.items)) return payload.data.items;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload)) return payload;
  return [];
}

async function waitToast(page, expected) {
  const toast = page.locator('.graph-toast');
  await toast.waitFor({ timeout: 10000 });
  const text = (await toast.textContent()) || '';
  if (!text.includes(expected)) {
    throw new Error(`toast mismatch expected=${expected} actual=${text}`);
  }
}

(async () => {
  const tag = `PWB-${stamp()}`;
  let api;
  let authed;
  let browser;
  let context;
  let page;
  const relationIds = [];
  let caseId = '';

  try {
    api = await request.newContext({ baseURL: BASE_URL, ignoreHTTPSErrors: true, extraHTTPHeaders: { 'Content-Type': 'application/json' } });
    const loginResp = await api.post('/api/auth/login', { data: { username: USERNAME, password: PASSWORD, tenantSlug: TENANT_SLUG } });
    const loginJson = await readJson(loginResp);
    const token = pickToken(loginJson);
    if (!loginResp.ok() || !token) throw new Error('login failed');

    authed = await request.newContext({
      baseURL: BASE_URL,
      ignoreHTTPSErrors: true,
      extraHTTPHeaders: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });

    const caseResp = await authed.get('/api/tenant/cases?page=1&size=20');
    const caseJson = await readJson(caseResp);
    const cases = pickCases(caseJson);
    caseId = String(cases?.[0]?.id || '').trim();
    if (!caseId) throw new Error('no case id');

    const subjectIds = [];
    for (let i = 1; i <= 3; i++) {
      const r = await authed.post(`/api/cases/${encodeURIComponent(caseId)}/subjects`, {
        data: {
          name: `${tag}-S${i}`,
          type: 'related_entity',
          subjectKind: 'ORGANIZATION',
          baseCategoryCode: 'RELATED_PARTY',
          mainProcedureCode: 'EXECUTION',
          subProcedureCode: 'EXECUTION_MAIN',
          procedureRoleCode: 'RELATED_PERSON',
          relationTags: ['SHAREHOLDER'],
        },
      });
      const j = await readJson(r);
      if (!r.ok()) throw new Error(`create subject failed: ${r.status()}`);
      subjectIds.push(String(j?.data?.subjectId || j?.data?.subject_id || ''));
      relationIds.push(String(j?.data?.relationId || j?.data?.id || ''));
    }

    const mk = async (s, t) => {
      const r = await authed.post(`/api/tenant/cases/${encodeURIComponent(caseId)}/graph/edges`, {
        data: {
          sourceId: subjectIds[s],
          targetId: subjectIds[t],
          relationType: 'REL_CONTROLS',
          sharePercentage: null,
          dataSource: tag,
          strength: 'E1',
          isVerified: false,
          directionType: 'DIRECTED',
        },
      });
      if (!r.ok()) {
        const b = await readJson(r);
        throw new Error(`create edge failed: ${r.status()} ${JSON.stringify(b).slice(0, 120)}`);
      }
    };

    await mk(0, 1);
    await mk(0, 2);

    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1500, height: 900 } });
    page = await context.newPage();
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.evaluate((tk) => {
      localStorage.setItem('lc_token', tk);
      localStorage.setItem('lc_must_reset_password', '0');
    }, token);

    await page.goto(`${BASE_URL}/app/cases/${encodeURIComponent(caseId)}/detail?tab=graph`, { waitUntil: 'networkidle', timeout: 45000 });
    await page.locator('.graph-tab').waitFor({ timeout: 12000 });
    await page.locator('.rp-input').fill(tag);
    await page.waitForTimeout(500);

    const rowChecks = page.locator('.rp-table tbody tr td.rp-col-check input[type="checkbox"]');
    await rowChecks.nth(0).check();
    await rowChecks.nth(1).check();
    await page.click('.rp-batch-bar .gt-btn:has-text("批量核实")');
    await waitToast(page, '已核实 2 条关系');
    console.log('PASS: batch verify');

    await rowChecks.nth(0).check();
    await rowChecks.nth(1).check();
    page.once('dialog', async d => { await d.accept(); });
    await page.click('.rp-batch-bar .gt-btn:has-text("批量删除")');
    await waitToast(page, '已删除 2 条关系');
    console.log('PASS: batch delete');

    console.log('SUMMARY: PASS batch smoke');
    process.exit(0);
  } catch (e) {
    console.error('SUMMARY: FAIL batch smoke');
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  } finally {
    try {
      if (authed && caseId) {
        const g = await authed.get(`/api/tenant/cases/${encodeURIComponent(caseId)}/graph`);
        const j = await readJson(g);
        const edges = Array.isArray(j?.data?.edges) ? j.data.edges : [];
        for (const ed of edges.filter(x => String(x?.dataSource || '').includes(tag))) {
          await authed.delete(`/api/tenant/cases/${encodeURIComponent(caseId)}/graph/edges/${encodeURIComponent(String(ed.id))}`);
        }
      }
    } catch {}

    try {
      if (authed && caseId) {
        for (const rid of relationIds) {
          await authed.delete(`/api/cases/${encodeURIComponent(caseId)}/subjects/${encodeURIComponent(rid)}`);
        }
      }
    } catch {}

    if (page) await page.close().catch(() => {});
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    if (authed) await authed.dispose().catch(() => {});
    if (api) await api.dispose().catch(() => {});
  }
})();
