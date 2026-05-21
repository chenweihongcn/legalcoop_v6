import { request } from '@playwright/test';

function ts() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function main() {
  const baseURL = process.env.LC_BASE_URL || 'https://liangjian.legalcoop.cn';
  const username = process.env.LC_USERNAME || 'admin';
  const password = process.env.LC_PASSWORD || 'admin123';
  const tenantSlug = process.env.LC_TENANT_SLUG || 'liangjian';

  const api = await request.newContext({ baseURL, ignoreHTTPSErrors: true });

  try {
    const loginRes = await api.post('/api/auth/login', {
      headers: { 'Content-Type': 'application/json' },
      data: { username, password, tenantSlug }
    });

    const loginStatus = loginRes.status();
    const loginBody = await loginRes.json().catch(async () => ({ raw: await loginRes.text() }));
    const accessToken = loginBody?.accessToken || loginBody?.data?.accessToken || '';
    if (!accessToken) {
      console.log(JSON.stringify({ ok: false, step: 'login', status: loginStatus, response: loginBody }, null, 2));
      process.exit(1);
    }

    const unique = ts();
    const caseName = `Playwright新建-终本续管中-${unique}`;

    const payload = {
      caseType: 'FULL_PROCESS',
      intakeMode: 'STANDARD',
      baseInfo: {
        caseName,
        amount: 130000,
        causeCode: 'OTHER',
        causeRemark: 'Playwright自动新建'
      },
      clientInfo: {
        clientName: 'Playwright委托人'
      },
      roleAssignments: {
        principalId: 'U-T-QEQFXC-001'
      },
      fullProcessProfile: {
        entryStage: 'POST_TERMINATION_THIS_TIME_MANAGING'
      },
      subjects: [
        { type: 'client', name: 'Playwright委托人' },
        { type: 'respondent', name: 'Playwright被执行人' }
      ],
      processEntryStage: 'POST_TERMINATION_THIS_TIME_MANAGING',
      stageCode: 'POST_TERMINATION_THIS_TIME_MANAGING',
      status: 'ACTIVE',
      clientName: 'Playwright委托人',
      caseName
    };

    const createRes = await api.post('/api/tenant/cases', {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`
      },
      data: payload
    });

    const createStatus = createRes.status();
    const createBody = await createRes.json().catch(async () => ({ raw: await createRes.text() }));
    const caseId = createBody?.data?.caseId || '';
    if (!caseId) {
      console.log(JSON.stringify({ ok: false, step: 'create', status: createStatus, response: createBody }, null, 2));
      process.exit(1);
    }

    const detailRes = await api.get(`/api/tenant/cases/${caseId}`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const currentRes = await api.get(`/api/tenant/cases/${caseId}/current-status`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    const detailBody = await detailRes.json().catch(async () => ({ raw: await detailRes.text() }));
    const currentBody = await currentRes.json().catch(async () => ({ raw: await currentRes.text() }));

    const result = {
      ok: true,
      baseURL,
      case: {
        caseId,
        caseNo: detailBody?.data?.caseNo || null,
        stageCode: detailBody?.data?.stageCode || null,
        processStage: detailBody?.data?.processStage || null,
        detailMainStatusCode: detailBody?.data?.mainStatusCode || null,
        currentMainStatusCode: currentBody?.data?.mainStatusCode || null,
        detailLawyerEntryStageCode: detailBody?.data?.lawyerEntryStageCode || null,
        currentLawyerEntryStageCode: currentBody?.data?.lawyerEntryStageCode || null
      }
    };

    console.log(JSON.stringify(result, null, 2));
  } finally {
    await api.dispose();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
