#!/usr/bin/env node
import { request } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const USERNAME = process.env.LOGIN_USERNAME || 'admin';
const PASSWORD = process.env.LOGIN_PASSWORD || 'admin123';
const TENANT_SLUG = process.env.TENANT_SLUG || 'liangjian';

function nowStamp() {
  return new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
}

function normalizeToken(loginPayload) {
  return (
    loginPayload?.data?.accessToken ||
    loginPayload?.data?.token ||
    loginPayload?.accessToken ||
    loginPayload?.token ||
    ''
  );
}

function pickArray(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.items)) return payload.data.items;
  return [];
}

function pickCaseId(casesPayload) {
  const list = pickArray(casesPayload?.data ?? casesPayload);
  const first = list[0] || {};
  return String(
    first.caseId || first.id || first.case_id || ''
  ).trim();
}

function ok(msg) {
  console.log(`PASS: ${msg}`);
}

function fail(msg) {
  console.error(`FAIL: ${msg}`);
}

async function readJsonSafely(resp) {
  const text = await resp.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { raw: text };
  }
}

(async () => {
  const report = {
    baseUrl: BASE_URL,
    startedAt: new Date().toISOString(),
    steps: [],
    success: false,
    context: {}
  };

  const api = await request.newContext({
    baseURL: BASE_URL,
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: {
      'Content-Type': 'application/json'
    }
  });

  const pushStep = (name, status, detail) => {
    report.steps.push({ name, status, detail, at: new Date().toISOString() });
    if (status === 'PASS') ok(`${name} | ${detail}`);
    else fail(`${name} | ${detail}`);
  };

  let token = '';
  let caseId = '';
  let relationId = '';
  let subjectId = '';
  let authed = null;
  let deleteAttempted = false;

  try {
    // 1) 登录
    const loginResp = await api.post('/api/auth/login', {
      data: {
        username: USERNAME,
        password: PASSWORD,
        tenantSlug: TENANT_SLUG
      }
    });
    const loginJson = await readJsonSafely(loginResp);
    token = normalizeToken(loginJson);
    if (!loginResp.ok() || !token) {
      pushStep('登录获取令牌', 'FAIL', `status=${loginResp.status()} body=${JSON.stringify(loginJson).slice(0, 240)}`);
      throw new Error('login failed');
    }
    pushStep('登录获取令牌', 'PASS', `status=${loginResp.status()}`);

    authed = await request.newContext({
      baseURL: BASE_URL,
      ignoreHTTPSErrors: true,
      extraHTTPHeaders: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      }
    });

    // 2) 取一个案件 ID
    const casesResp = await authed.get('/api/tenant/cases?page=1&pageSize=5');
    const casesJson = await readJsonSafely(casesResp);
    caseId = pickCaseId(casesJson);
    if (!casesResp.ok() || !caseId) {
      pushStep('获取回归案件', 'FAIL', `status=${casesResp.status()} body=${JSON.stringify(casesJson).slice(0, 240)}`);
      throw new Error('no case id');
    }
    report.context.caseId = caseId;
    pushStep('获取回归案件', 'PASS', `caseId=${caseId}`);

    const unique = `PW回归主体${nowStamp()}`;

    // 3) 新增主体关系
    const addResp = await authed.post(`/api/cases/${encodeURIComponent(caseId)}/subjects`, {
      data: {
        name: unique,
        type: 'related_entity',
        subjectKind: 'ORGANIZATION',
        baseCategoryCode: 'RELATED_PARTY',
        mainProcedureCode: 'EXECUTION',
        subProcedureCode: 'EXECUTION_MAIN',
        procedureRoleCode: 'RELATED_PERSON',
        relationTags: ['SHAREHOLDER']
      }
    });
    const addJson = await readJsonSafely(addResp);
    const addData = addJson?.data || {};
    relationId = String(addData.relationId || addData.id || '').trim();
    subjectId = String(addData.subjectId || addData.subject_id || '').trim();
    if (!addResp.ok() || !relationId || !subjectId) {
      pushStep('新增主体关系', 'FAIL', `status=${addResp.status()} body=${JSON.stringify(addJson).slice(0, 300)}`);
      throw new Error('add subject relation failed');
    }
    report.context.relationId = relationId;
    report.context.subjectId = subjectId;
    pushStep('新增主体关系', 'PASS', `relationId=${relationId} subjectId=${subjectId}`);

    // 4) 更新 relationTags
    const patchResp = await authed.patch(`/api/cases/${encodeURIComponent(caseId)}/subjects/${encodeURIComponent(relationId)}`, {
      data: {
        relationTags: ['SHAREHOLDER', 'ACTUAL_CONTROLLER']
      }
    });
    const patchJson = await readJsonSafely(patchResp);
    if (!patchResp.ok()) {
      pushStep('更新 relationTags', 'FAIL', `status=${patchResp.status()} body=${JSON.stringify(patchJson).slice(0, 300)}`);
      throw new Error('patch relation tags failed');
    }
    pushStep('更新 relationTags', 'PASS', `status=${patchResp.status()}`);

    // 5) 主体主档查看
    const profileResp = await authed.get(`/api/subjects/${encodeURIComponent(subjectId)}`);
    const profileJson = await readJsonSafely(profileResp);
    if (!profileResp.ok()) {
      pushStep('主体主档查看', 'FAIL', `status=${profileResp.status()} body=${JSON.stringify(profileJson).slice(0, 300)}`);
      throw new Error('get profile failed');
    }

    const relResp = await authed.get(`/api/subjects/${encodeURIComponent(subjectId)}/cases`);
    const relJson = await readJsonSafely(relResp);
    const relItems = pickArray(relJson?.data ?? relJson);
    const found = relItems.find((x) => String(x.relationId || '').trim() === relationId);
    if (!relResp.ok() || !found) {
      pushStep('主体主档查看', 'FAIL', `status=${relResp.status()} relationFound=${Boolean(found)} body=${JSON.stringify(relJson).slice(0, 300)}`);
      throw new Error('subject cases relation not found');
    }
    const tags = Array.isArray(found.relationTags) ? found.relationTags : [];
    const hasTag = tags.includes('ACTUAL_CONTROLLER');
    pushStep('主体主档查看', hasTag ? 'PASS' : 'FAIL', `relationFound=true tags=${JSON.stringify(tags)}`);
    if (!hasTag) {
      throw new Error('updated relation tag not reflected');
    }

    // 6) 删除关系
    const delResp = await authed.delete(`/api/cases/${encodeURIComponent(caseId)}/subjects/${encodeURIComponent(relationId)}`);
    const delJson = await readJsonSafely(delResp);
    deleteAttempted = true;
    if (!delResp.ok()) {
      pushStep('删除主体关系', 'FAIL', `status=${delResp.status()} body=${JSON.stringify(delJson).slice(0, 240)}`);
      throw new Error('delete relation failed');
    }
    pushStep('删除主体关系', 'PASS', `status=${delResp.status()}`);

    // 7) 删除后确认
    const listResp = await authed.get(`/api/cases/${encodeURIComponent(caseId)}/subjects`);
    const listJson = await readJsonSafely(listResp);
    const listItems = pickArray(listJson?.data ?? listJson);
    const stillThere = listItems.some((x) => String(x.relationId || '').trim() === relationId);
    if (!listResp.ok() || stillThere) {
      pushStep('删除后校验', 'FAIL', `status=${listResp.status()} stillThere=${stillThere}`);
      throw new Error('relation still exists after delete');
    }
    pushStep('删除后校验', 'PASS', `status=${listResp.status()} stillThere=false`);

    report.success = true;
    report.finishedAt = new Date().toISOString();
    console.log('\nSUMMARY: PASS');
    console.log(JSON.stringify(report, null, 2));
    await authed.dispose();
    await api.dispose();
    process.exit(0);
  } catch (err) {
    if (!deleteAttempted && authed && caseId && relationId) {
      try {
        const delResp = await authed.delete(`/api/cases/${encodeURIComponent(caseId)}/subjects/${encodeURIComponent(relationId)}`);
        const delJson = await readJsonSafely(delResp);
        pushStep('删除主体关系', delResp.ok() ? 'PASS' : 'FAIL', delResp.ok() ? `status=${delResp.status()}` : `status=${delResp.status()} body=${JSON.stringify(delJson).slice(0, 240)}`);

        const listResp = await authed.get(`/api/cases/${encodeURIComponent(caseId)}/subjects`);
        const listJson = await readJsonSafely(listResp);
        const listItems = pickArray(listJson?.data ?? listJson);
        const stillThere = listItems.some((x) => String(x.relationId || '').trim() === relationId);
        pushStep('删除后校验', listResp.ok() && !stillThere ? 'PASS' : 'FAIL', `status=${listResp.status()} stillThere=${stillThere}`);
      } catch (cleanupErr) {
        pushStep('删除主体关系', 'FAIL', `cleanupError=${cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)}`);
      }
    }

    report.success = false;
    report.finishedAt = new Date().toISOString();
    report.error = err instanceof Error ? err.message : String(err);
    console.log('\nSUMMARY: FAIL');
    console.log(JSON.stringify(report, null, 2));
    if (authed) await authed.dispose();
    await api.dispose();
    process.exit(1);
  }
})();
