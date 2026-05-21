/**
 * Playwright E2E: 利息计算引擎 V1.1 — 判决书利率模式回归测试
 * 覆盖: PBOC 基准利率表查询、判决书模板 CRUD、V1.1 计算方案 (TABLE_FLOAT / SNAPSHOT_LOCK / SEGMENT_SWITCH)
 *
 * 用法: npx playwright test playwright-rate-engine-v11.mjs --headed
 * 或直接: node playwright-rate-engine-v11.mjs  (自执行)
 */
import http from 'node:http';
import https from 'node:https';

const BASE = process.env.API_BASE || 'http://localhost:3000';
const TOKEN = process.env.TOKEN || '';

function req(method, path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE);
    const proto = url.protocol === 'https:' ? https : http;
    const opts = { method, hostname: url.hostname, port: url.port || (url.protocol === 'https:' ? 443 : 80), path: url.pathname + url.search, headers: { 'Content-Type': 'application/json' } };
    if (TOKEN) opts.headers['Authorization'] = `Bearer ${TOKEN}`;
    const r = proto.request(opts, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(d) }); } catch { resolve({ status: res.statusCode, data: d }); }
      });
    });
    r.on('error', reject);
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
}

let pass = 0, fail = 0;
function assert(cond, msg) {
  if (cond) { pass++; console.log(`  ✅ ${msg}`); }
  else { fail++; console.error(`  ❌ ${msg}`); }
}

async function main() {
  console.log('═══ V1.1 Rate Engine E2E Tests ═══\n');

  // T1: PBOC benchmark rates available in platform rate index
  console.log('T1: PBOC 基准利率表已入库');
  {
    const r = await req('GET', '/api/platform/interest-rate-index/codes');
    assert(r.status === 200, 'GET /codes 200');
    const codes = (r.data?.data || []).map(c => c.indexCode || c);
    assert(codes.includes('PBOC_BENCH_1Y'), '包含 PBOC_BENCH_1Y');
    assert(codes.includes('PBOC_BENCH_5Y_PLUS'), '包含 PBOC_BENCH_5Y_PLUS');
    assert(codes.includes('PBOC_DEPOSIT_1Y'), '包含 PBOC_DEPOSIT_1Y');
  }

  // T2: PBOC_BENCH_1Y has historical entries
  console.log('\nT2: PBOC_BENCH_1Y 历史数据');
  {
    const r = await req('GET', '/api/platform/interest-rate-index?indexCode=PBOC_BENCH_1Y');
    assert(r.status === 200, 'GET PBOC_BENCH_1Y 200');
    const entries = r.data?.data || [];
    assert(entries.length >= 30, `PBOC_BENCH_1Y 记录数 >= 30 (actual: ${entries.length})`);
    // Check 2015-10-24 rate = 0.0435
    const oct2015 = entries.find(e => (e.effectiveDate || '').startsWith('2015-10-24'));
    assert(oct2015 && Math.abs(oct2015.rateValue - 0.0435) < 0.0001, '2015-10-24 利率 = 4.35%');
  }

  // T3: Judgment rate patterns available
  console.log('\nT3: 判决书利率模板列表');
  {
    const r = await req('GET', '/api/tenant/judgment-rate-patterns');
    assert(r.status === 200, 'GET patterns 200');
    const pats = r.data?.data || [];
    assert(pats.length >= 8, `模板数 >= 8 (actual: ${pats.length})`);
    const lpr1y = pats.find(p => p.code === 'LPR_1Y_FLOAT');
    assert(lpr1y, '包含 LPR_1Y_FLOAT 模板');
    const bench = pats.find(p => p.code === 'PBOC_BENCH_1Y_FLOAT');
    assert(bench, '包含 PBOC_BENCH_1Y_FLOAT 模板');
    const seg = pats.find(p => p.code === 'SEGMENT_BENCH_TO_LPR');
    assert(seg, '包含 SEGMENT_BENCH_TO_LPR 分段模板');
  }

  // T4: Platform pattern CRUD
  console.log('\nT4: 判决书模板 CRUD');
  {
    const createR = await req('POST', '/api/platform/judgment-rate-patterns', {
      code: 'E2E_TEST_PATTERN', label: 'E2E测试模板', category: 'TEST',
      rateSourceType: 'LPR_FLOAT', rateTableCode: 'LPR_1Y', rateApplyMode: 'FLOAT_PERIODIC'
    });
    assert(createR.status === 200, 'POST create pattern 200');
    const patId = createR.data?.data?.id;
    assert(patId, `创建成功, id=${patId}`);

    if (patId) {
      const upR = await req('PUT', `/api/platform/judgment-rate-patterns/${patId}`, { label: 'E2E更新后' });
      assert(upR.status === 200, 'PUT update 200');

      const delR = await req('DELETE', `/api/platform/judgment-rate-patterns/${patId}`);
      assert(delR.status === 200, 'DELETE 200');
    }
  }

  // T5: Rate preview text generation
  console.log('\nT5: 利率预览文本生成');
  {
    const r = await req('POST', '/api/tenant/rate-preview', {
      sourceType: 'LPR_FLOAT', tableCode: 'LPR_1Y', applyMode: 'FLOAT_PERIODIC',
      spreadMode: 'ADD_BP', spreadValue: 150
    });
    assert(r.status === 200, 'POST rate-preview 200');
    const preview = r.data?.data?.preview || '';
    assert(preview.includes('LPR'), `预览文本包含LPR: "${preview}"`);
    assert(preview.includes('150BP'), `预览文本包含150BP: "${preview}"`);
  }

  // T6: Rate preview for SEGMENT_SWITCH
  console.log('\nT6: 分段计算预览');
  {
    const r = await req('POST', '/api/tenant/rate-preview', {
      sourceType: 'PBOC_BENCH_FLOAT', tableCode: 'PBOC_BENCH_1Y',
      segmentType: 'DATE_SWITCH', switchDate: '2019-08-20',
      beforeConfig: { rateTableCode: 'PBOC_BENCH_1Y' },
      afterConfig: { rateTableCode: 'LPR_1Y' }
    });
    assert(r.status === 200, 'POST segment preview 200');
    const preview = r.data?.data?.preview || '';
    assert(preview.includes('分段'), `包含"分段": "${preview}"`);
  }

  console.log(`\n═══ 结果: ${pass} passed, ${fail} failed ═══`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
