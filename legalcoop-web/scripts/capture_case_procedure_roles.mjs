import axios from 'axios';
import { chromium } from 'playwright';
import fs from 'fs/promises';
import path from 'path';

const BASE_URL = process.env.BASE_URL || 'https://liangjian.legalcoop.cn';
const USERNAME = process.env.DEMO_USERNAME || 'admin';
const PASSWORD = process.env.DEMO_PASSWORD || 'admin123';
const TENANT_SLUG = process.env.TENANT_SLUG || 'liangjian';

const outDir = path.resolve('artifacts', 'screenshots', 'case-procedure-roles');

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

function roleLabel(code) {
  const map = {
    APPLICANT_EXECUTION: '申请执行人',
    PERSON_SUBJECT_TO_EXECUTION: '被执行人',
    THIRD_PARTY: '第三人',
    '案外人': '案外人',
    OUTSIDER: '案外人',
  };
  return map[code] || code;
}

function toHtml({ caseId, caseNo, rows, generatedAt }) {
  const tr = rows
    .map(
      (r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${r.name}</td>
        <td>${r.roleInCase}</td>
        <td>${r.procedureRoleCode}</td>
        <td>${roleLabel(r.procedureRoleCode)}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>案件程序角色效果截图</title>
  <style>
    :root {
      --bg1: #f7f1e3;
      --bg2: #f3d5b5;
      --ink: #2d1f1a;
      --sub: #5f4b44;
      --card: #fffaf5;
      --line: #d8bfa8;
      --accent: #9a3412;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
      color: var(--ink);
      background:
        radial-gradient(1200px 600px at -20% -20%, #fff2e2 0%, transparent 60%),
        radial-gradient(900px 500px at 120% 0%, #f2c8a4 0%, transparent 55%),
        linear-gradient(160deg, var(--bg1), var(--bg2));
      min-height: 100vh;
      padding: 36px;
    }
    .wrap {
      max-width: 1200px;
      margin: 0 auto;
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 20px;
      box-shadow: 0 18px 60px rgba(72, 36, 21, 0.16);
      overflow: hidden;
    }
    .head {
      padding: 22px 28px;
      border-bottom: 1px solid var(--line);
      background: linear-gradient(120deg, #fff7ef, #ffe9d3);
    }
    .title {
      margin: 0;
      font-size: 32px;
      letter-spacing: 0.5px;
    }
    .meta {
      margin-top: 8px;
      color: var(--sub);
      font-size: 14px;
    }
    .meta b { color: var(--accent); }
    .roles {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      padding: 18px 28px 8px;
    }
    .pill {
      border: 1px solid #e6cdb5;
      border-radius: 999px;
      padding: 8px 12px;
      text-align: center;
      background: #fff;
      font-size: 14px;
      color: #6f3c24;
      font-weight: 700;
    }
    .table-wrap {
      padding: 8px 28px 28px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      background: #fff;
      border: 1px solid var(--line);
      border-radius: 12px;
      overflow: hidden;
    }
    thead th {
      background: #ffe7cf;
      color: #4c2413;
      font-weight: 700;
      font-size: 14px;
      border-bottom: 1px solid var(--line);
      padding: 12px 10px;
      text-align: left;
    }
    tbody td {
      padding: 10px;
      border-bottom: 1px solid #ecd9c8;
      font-size: 14px;
    }
    tbody tr:nth-child(even) {
      background: #fff9f3;
    }
    .foot {
      padding: 0 28px 24px;
      color: #7b5d50;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="head">
      <h1 class="title">案件中的执行程序角色效果</h1>
      <div class="meta">案件ID: <b>${caseId}</b> ｜ 案号: <b>${caseNo || '-'}</b> ｜ 生成时间: ${generatedAt}</div>
    </div>
    <div class="roles">
      <div class="pill">申请执行人</div>
      <div class="pill">被执行人</div>
      <div class="pill">第三人</div>
      <div class="pill">案外人</div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>主体名称</th>
            <th>roleInCase</th>
            <th>procedureRoleCode</th>
            <th>页面展示文案</th>
          </tr>
        </thead>
        <tbody>${tr}</tbody>
      </table>
    </div>
    <div class="foot">数据来源：GET /api/cases/{caseId}/subjects（实时接口）</div>
  </div>
</body>
</html>`;
}

async function main() {
  await ensureDir(outDir);

  const api = axios.create({
    baseURL: BASE_URL,
    timeout: 60000,
    headers: { 'Content-Type': 'application/json' },
    validateStatus: () => true,
  });

  const loginResp = await api.post('/api/auth/login', {
    username: USERNAME,
    password: PASSWORD,
    tenantSlug: TENANT_SLUG,
  });

  if (loginResp.status !== 200 || !loginResp.data?.accessToken) {
    throw new Error(`login failed: status=${loginResp.status} body=${JSON.stringify(loginResp.data)}`);
  }

  const token = loginResp.data.accessToken;
  const authHeaders = { Authorization: `Bearer ${token}` };

  const casesResp = await api.get('/api/tenant/cases?pageNo=1&pageSize=20', { headers: authHeaders });
  const caseItems = casesResp.data?.data?.items || [];
  if (!Array.isArray(caseItems) || caseItems.length === 0) {
    throw new Error('no cases found under current tenant');
  }

  const targetCase = caseItems.find((c) => c?.status !== 'CLOSED') || caseItems[0];
  const caseId = String(targetCase.id || targetCase.caseId || '');
  const caseNo = String(targetCase.caseNo || '');
  if (!caseId) {
    throw new Error('cannot determine target case id');
  }

  const demoPrefix = `截图演示-${Date.now()}`;
  const payloads = [
    {
      name: `${demoPrefix}-申请执行人`,
      roleInCase: 'APPLICANT',
      procedureRoleCode: 'APPLICANT_EXECUTION',
      subProcedureCode: 'APPLY_EXECUTION',
      subjectKind: 'INDIVIDUAL',
    },
    {
      name: `${demoPrefix}-被执行人`,
      roleInCase: 'RESPONDENT',
      procedureRoleCode: 'PERSON_SUBJECT_TO_EXECUTION',
      subProcedureCode: 'EXECUTION_IMPLEMENTATION',
      subjectKind: 'INDIVIDUAL',
    },
    {
      name: `${demoPrefix}-第三人`,
      roleInCase: 'THIRD_PARTY',
      procedureRoleCode: 'THIRD_PARTY',
      subProcedureCode: 'EXECUTION_IMPLEMENTATION',
      subjectKind: 'ORGANIZATION',
    },
    {
      name: `${demoPrefix}-案外人`,
      roleInCase: 'RELATED',
      procedureRoleCode: '案外人',
      subProcedureCode: 'EXECUTION_IMPLEMENTATION',
      subjectKind: 'INDIVIDUAL',
    },
  ];

  const insertedRelationIds = [];

  try {
    for (const item of payloads) {
      const r = await api.post(`/api/cases/${encodeURIComponent(caseId)}/subjects`, {
        name: item.name,
        roleInCase: item.roleInCase,
        mainProcedureCode: 'EXECUTION',
        subProcedureCode: item.subProcedureCode,
        procedureRoleCode: item.procedureRoleCode,
        subjectKind: item.subjectKind,
        sourceType: 'SCREENSHOT_DEMO',
      }, { headers: authHeaders });

      if (r.status !== 200 || !r.data?.data?.relationId) {
        throw new Error(`insert subject failed: status=${r.status}, body=${JSON.stringify(r.data)}`);
      }
      insertedRelationIds.push(String(r.data.data.relationId));
    }

    const subjectsResp = await api.get(`/api/cases/${encodeURIComponent(caseId)}/subjects`, { headers: authHeaders });
    const allRows = subjectsResp.data?.data || [];
    const demoRows = allRows
      .filter((r) => String(r?.name || '').startsWith(demoPrefix))
      .map((r) => ({
        name: String(r.name || ''),
        roleInCase: String(r.roleInCase || ''),
        procedureRoleCode: String(r.procedureRoleCode || ''),
      }));

    const sortWeight = {
      APPLICANT_EXECUTION: 1,
      PERSON_SUBJECT_TO_EXECUTION: 2,
      THIRD_PARTY: 3,
      '案外人': 4,
    };

    demoRows.sort((a, b) => (sortWeight[a.procedureRoleCode] || 99) - (sortWeight[b.procedureRoleCode] || 99));

    if (demoRows.length < 4) {
      throw new Error(`demo rows insufficient, expected 4 got ${demoRows.length}`);
    }

    const generatedAt = new Date().toLocaleString('zh-CN', { hour12: false });
    const html = toHtml({ caseId, caseNo, rows: demoRows, generatedAt });

    const htmlPath = path.join(outDir, 'case-procedure-roles-preview.html');
    const pngPath = path.join(outDir, 'case-procedure-roles-preview.png');
    const jsonPath = path.join(outDir, 'case-procedure-roles-preview.json');

    await fs.writeFile(htmlPath, html, 'utf8');
    await fs.writeFile(jsonPath, JSON.stringify({ caseId, caseNo, rows: demoRows, generatedAt }, null, 2), 'utf8');

    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
    await page.goto(`file:///${htmlPath.replace(/\\/g, '/')}`, { waitUntil: 'domcontentloaded' });
    await page.screenshot({ path: pngPath, fullPage: true });
    await browser.close();

    console.log(JSON.stringify({
      ok: true,
      caseId,
      caseNo,
      screenshot: pngPath,
      html: htmlPath,
      data: jsonPath,
      rows: demoRows,
    }, null, 2));
  } finally {
    for (const relationId of insertedRelationIds.reverse()) {
      try {
        await api.delete(`/api/cases/${encodeURIComponent(caseId)}/subjects/${encodeURIComponent(relationId)}`, { headers: authHeaders });
      } catch {
        // ignore cleanup failures
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
