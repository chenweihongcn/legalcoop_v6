import { chromium } from '@playwright/test';

const BASE_URL = process.env.PW_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:4173';
const CREATE_PATH = '/app/cases/create';

const PREVIEW_IDENTITY = {
  userId: 'U-DEMO-ADMIN',
  tenantId: 'T-DEMO-001',
  tenantSlug: 'teamtest',
  displayName: '示例管理员',
  tenantName: 'TeamTest 示例团队',
  roleCode: 'team_lead',
};

function assert(condition, message, extra) {
  if (condition) return;
  if (extra !== undefined) {
    throw new Error(`${message}: ${JSON.stringify(extra)}`);
  }
  throw new Error(message);
}

function encodeBase64UrlJson(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function issuePreviewAccessToken(identity) {
  const nowSec = Math.floor(Date.now() / 1000);
  return [
    encodeBase64UrlJson({ alg: 'none', typ: 'JWT' }),
    encodeBase64UrlJson({
      sub: identity.userId,
      user_id: identity.userId,
      tenant_id: identity.tenantId,
      tenant_slug: identity.tenantSlug,
      role_code: identity.roleCode,
      display_name: identity.displayName,
      tenant_name: identity.tenantName,
      entry_type: 'TENANT',
      login_type: 'PASSWORD',
      must_reset_password: false,
      iat: nowSec,
      exp: nowSec + 86400,
    }),
    'preview',
  ].join('.');
}

function buildLocalStorageEntries(accessToken) {
  return [
    { name: 'lc_token', value: accessToken },
    { name: 'lc_must_reset_password', value: '0' },
    { name: 'lc_last_tenant', value: PREVIEW_IDENTITY.tenantSlug },
    { name: 'lc_tenant_id', value: PREVIEW_IDENTITY.tenantId },
    { name: 'lc_tenant_slug', value: PREVIEW_IDENTITY.tenantSlug },
    { name: 'lc_user_id', value: PREVIEW_IDENTITY.userId },
    { name: 'lc_user_name', value: PREVIEW_IDENTITY.displayName },
    { name: 'lc_role_code', value: PREVIEW_IDENTITY.roleCode },
  ];
}

async function populateAndSubmitPreviewCase(page) {
  return page.evaluate(async () => {
    function findCaseCreateInstance() {
      for (const element of Array.from(document.querySelectorAll('*'))) {
        const instance = element.__vueParentComponent;
        if (instance?.type?.__name === 'CaseCreateEngineView') {
          return instance;
        }
      }
      return null;
    }

    const instance = findCaseCreateInstance();
    if (!instance?.setupState) {
      return { ok: false, reason: 'case-create-instance-missing' };
    }

    const setup = instance.setupState;
    const alerts = [];
    const originalAlert = window.alert;
    window.alert = (message) => {
      alerts.push(String(message));
    };

    try {
      setup.store.config.caseType = 'FULL_PROCESS';
      setup.store.config.baseStatus = 'HAS_ENFORCEMENT_BASIS';
      setup.store.config.intakeMode = 'STANDARD';
      setup.store.phase = 'WORKSPACE';
      setup.store.configLocked = true;
      setup.currentStep = 3;

      setup.basicForm.caseName = '本地预览执行案件';
      setup.basicForm.caseCategory = 'EXECUTION';
      setup.basicForm.causeCode = 'LOAN_CONTRACT_DISPUTE';
      setup.basicForm.causeRemark = '';
      setup.basicForm.intakeDate = '2026-05-03';
      setup.basicForm.sourceLawyerId = 'U-DEMO-ADMIN';
      setup.basicForm.targetAmount = '128000';
      setup.basicForm.targetAmountType = 'PRINCIPAL_ONLY';

      setup.legalBasis.docType = 'JUDGMENT';
      setup.legalBasis.docNo = '(2026)京0105执123号';
      setup.legalBasis.makingCourt = '北京市朝阳区人民法院';
      setup.legalBasis.makingDate = '2026-05-01';
      setup.legalBasis.effectiveDate = '2026-05-01';
      setup.legalBasis.performanceDueDate = '2026-05-10';
      setup.legalBasis.judgmentText = '责令被执行人支付借款本金及利息。';

      setup.partiesList[0].name = '张三';
      setup.partiesList[0].idNumber = '110101199001011234';
      setup.partiesList[0].phone = '13800138000';
      setup.partiesList[0].address = '北京市朝阳区示例路1号';

      setup.partiesList[1].name = '李四';
      setup.partiesList[1].idNumber = '110101199202023456';
      setup.partiesList[1].phone = '13900139000';
      setup.partiesList[1].address = '上海市浦东新区示例路2号';

      await setup.handleSubmit('GO_BATTLE_CENTER');

      return {
        ok: true,
        alerts,
        phase: setup.store.phase,
        milestoneData: setup.store.milestoneData,
      };
    } catch (error) {
      return {
        ok: false,
        alerts,
        reason: String(error?.message || error),
        phase: setup.store?.phase || null,
      };
    } finally {
      window.alert = originalAlert;
    }
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const accessToken = issuePreviewAccessToken(PREVIEW_IDENTITY);
  const appOrigin = new URL(BASE_URL).origin;
  const localStorageEntries = buildLocalStorageEntries(accessToken);
  const context = await browser.newContext({
    baseURL: BASE_URL,
    viewport: { width: 1440, height: 960 },
    storageState: {
      cookies: [],
      origins: [{ origin: appOrigin, localStorage: localStorageEntries }],
    },
  });
  await context.addInitScript((entries) => {
    for (const entry of entries) {
      localStorage.setItem(entry.name, entry.value);
    }
  }, localStorageEntries);

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const requestFailures = [];
  const serverResponses = [];

  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });
  page.on('requestfailed', (request) => {
    requestFailures.push({
      url: request.url(),
      errorText: request.failure()?.errorText || 'unknown',
    });
  });
  page.on('response', (response) => {
    if (response.url().includes(':3000') && response.status() >= 400) {
      serverResponses.push({ url: response.url(), status: response.status() });
    }
  });

  try {
    console.log('[preview-offline-smoke] opening local preview create page');
    await page.goto(CREATE_PATH, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.getByRole('heading', { name: '新建案件' }).waitFor({ state: 'visible', timeout: 15000 });
    await page.getByText('确定建档通道').waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(800);

    const initialState = await page.evaluate(() => ({
      hasNetworkErrorText: document.body.innerText.includes('Network Error'),
      hasDictErrorNode: !!document.querySelector('.engine-page__dict-error'),
      currentPath: location.pathname,
    }));

    const initialRequestFailures = requestFailures.filter((item) => item.url.includes(':3000'));
    assert(initialState.currentPath === CREATE_PATH, 'preview create route not reached', initialState);
    assert(!initialState.hasNetworkErrorText, 'preview create page still shows Network Error', initialState);
    assert(!initialState.hasDictErrorNode, 'preview create page still renders dict error node', initialState);
    assert(initialRequestFailures.length === 0, 'preview create page still issues failing API requests on load', initialRequestFailures);
    assert(serverResponses.length === 0, 'preview create page still received failing API responses on load', serverResponses);
    assert(consoleErrors.filter((item) => item.includes('ERR_CONNECTION_REFUSED')).length === 0, 'preview create page still logs connection-refused console errors', consoleErrors);
    assert(pageErrors.length === 0, 'preview create page raised page errors on load', pageErrors);

    const submitResult = await populateAndSubmitPreviewCase(page);
    assert(submitResult?.ok, 'preview offline submit failed', submitResult);
    assert(Array.isArray(submitResult.alerts) && submitResult.alerts.length === 0, 'preview offline submit triggered alerts', submitResult.alerts);
    assert(submitResult.phase === 'SUCCESS', 'preview offline submit did not enter success phase', submitResult);
    assert(String(submitResult.milestoneData?.caseId || '').startsWith('CASE-PREVIEW-'), 'preview offline submit did not return preview caseId', submitResult.milestoneData);

    await page.getByRole('heading', { name: '案件已立项' }).waitFor({ state: 'visible', timeout: 10000 });
    await page.getByText('作战中心已就绪').waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(300);

    const finalRequestFailures = requestFailures.filter((item) => item.url.includes(':3000'));
    assert(finalRequestFailures.length === 0, 'preview offline flow issued failing API requests after submit', finalRequestFailures);
    assert(serverResponses.length === 0, 'preview offline flow received failing API responses after submit', serverResponses);
    assert(consoleErrors.filter((item) => item.includes('ERR_CONNECTION_REFUSED')).length === 0, 'preview offline flow logged connection-refused console errors after submit', consoleErrors);
    assert(pageErrors.length === 0, 'preview offline flow raised page errors after submit', pageErrors);

    console.log(JSON.stringify({
      ok: true,
      baseUrl: BASE_URL,
      phase: submitResult.phase,
      milestoneData: submitResult.milestoneData,
    }, null, 2));
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((error) => {
  console.error('[preview-offline-smoke] failed');
  console.error(error?.stack || error?.message || String(error));
  process.exitCode = 1;
});