#!/usr/bin/env node
/**
 * 案件阶段流转状态机测试用例 v3
 *
 * 覆盖:
 *  - P1: JWT 强校验 (伪造 token → 401)
 *  - P2: 权限闸门 (member → 403)
 *  - 按 close_type 细化触发文书
 *  - 精确断言 status + code
 *
 * 用法:
 *   $env:JWT_SECRET='your-secret'; node scripts/test_stage_transitions.mjs
 */

const BASE = process.env.API_BASE || 'http://127.0.0.1:5173'

import crypto from 'crypto'

function makeJwt(payload, secret) {
  const s = secret || process.env.JWT_SECRET || 'test-secret'
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = crypto.createHmac('sha256', s).update(`${header}.${body}`).digest('base64url')
  return `${header}.${body}.${sig}`
}

// 正确签名的 team_lead JWT
const TOKEN_LEAD = makeJwt({
  user_id: 'USR-TEST-001', tenant_id: 'T-DEMO-001', tenant_slug: 'demo',
  role_code: 'team_lead', exp: Math.floor(Date.now() / 1000) + 3600,
})
// 正确签名的 member JWT (无流转权限)
const TOKEN_MEMBER = makeJwt({
  user_id: 'USR-TEST-002', tenant_id: 'T-DEMO-001', tenant_slug: 'demo',
  role_code: 'member', exp: Math.floor(Date.now() / 1000) + 3600,
})
// 伪造 token: 用错误密钥签名，role_code=team_lead
const TOKEN_FORGED = makeJwt({
  user_id: 'USR-HACK-001', tenant_id: 'T-DEMO-001', tenant_slug: 'demo',
  role_code: 'team_lead', exp: Math.floor(Date.now() / 1000) + 3600,
}, 'wrong-secret-this-is-forged-key!!')

async function api(method, path, body, token = TOKEN_LEAD) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
  }
  if (body) opts.body = JSON.stringify(body)
  const resp = await fetch(`${BASE}${path}`, opts)
  const data = await resp.json()
  return { status: resp.status, data }
}

const results = []
function assertStatusCode(name, r, expectStatus, expectCode) {
  const statusOk = r.status === expectStatus
  const codeOk = !expectCode || r.data.code === expectCode
  const ok = statusOk && codeOk
  const detail = `status=${r.status}(expect ${expectStatus}) code=${r.data.code}${expectCode ? '(expect '+expectCode+')' : ''}`
  results.push({ name, ok, detail })
  console.log(`${ok ? '✅' : '❌'} ${name}: ${detail}`)
}

async function run() {
  console.log('\n========== 案件阶段流转状态机测试 v3 (JWT强校验+精确断言) ==========\n')

  // ═══════════════════════════════════════════
  // TC0 ❌ 伪造 token (错误密钥签名) → 必须 401 UNAUTHORIZED
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', '/api/tenant/cases', {
      caseName: '伪造测试', clientName: '黑客', caseType: 'exec_full',
    }, TOKEN_FORGED)
    assertStatusCode('TC0  伪造token→401', r, 401, 'UNAUTHORIZED')
  }

  // ── 准备: 创建测试案件 (用合法 lead token) ──
  const createResp = await api('POST', '/api/tenant/cases', {
    caseName: '状态机测试案件v3', clientName: '测试委托人',
    caseType: 'exec_full', processStage: 'PRE_LIT_PREP',
  })
  if (createResp.data.code !== 'OK') { console.error('无法创建测试案件:', createResp.data); process.exit(1) }
  const caseId = createResp.data.data.caseId
  console.log(`测试案件: ${caseId}\n`)

  // ═══════════════════════════════════════════
  // TC1 ❌ 伪造 token 阶段流转 → 401 UNAUTHORIZED (不是 403/200)
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'PRE_EXEC_REVIEW', triggerDocType: '立案通知书',
      triggerDocNo: 'FORGED-001', triggerDocDate: '2026-03-20',
    }, TOKEN_FORGED)
    assertStatusCode('TC1  伪造token流转→401', r, 401, 'UNAUTHORIZED')
  }

  // ═══════════════════════════════════════════
  // TC2 ❌ 普通成员 (member) → 403 FORBIDDEN
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'PRE_EXEC_REVIEW', triggerDocType: '立案通知书',
      triggerDocNo: 'TEST-001', triggerDocDate: '2026-03-20',
    }, TOKEN_MEMBER)
    assertStatusCode('TC2  member→403', r, 403, 'FORBIDDEN')
  }

  // ═══════════════════════════════════════════
  // TC3 ✅ PRE_LIT_PREP → PRE_EXEC_REVIEW (立案通知书)
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'PRE_EXEC_REVIEW', triggerDocType: '立案通知书',
      triggerDocNo: '(2026)京01民初1234号', triggerDocDate: '2026-03-20',
    })
    assertStatusCode('TC3  PRE_LIT_PREP→PRE_EXEC_REVIEW', r, 200, 'OK')
  }

  // ═══════════════════════════════════════════
  // TC4 ❌ 跳阶 PRE_EXEC_REVIEW → FIRST_EXEC → TRANSITION_DENIED
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'FIRST_EXEC', triggerDocType: '执字号立案通知书',
      triggerDocNo: 'SKIP-001', triggerDocDate: '2026-03-21',
    })
    assertStatusCode('TC4  跳阶→TRANSITION_DENIED', r, 422, 'TRANSITION_DENIED')
  }

  // ═══════════════════════════════════════════
  // TC5 ❌ 错误文书 → TRIGGER_DOC_MISMATCH
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'APPLY_EXEC', triggerDocType: '立案通知书',
      triggerDocNo: 'FAKE-001', triggerDocDate: '2026-03-21',
    })
    assertStatusCode('TC5  错误文书→TRIGGER_DOC_MISMATCH', r, 422, 'TRIGGER_DOC_MISMATCH')
  }

  // ═══════════════════════════════════════════
  // TC6 ✅ PRE_EXEC_REVIEW → APPLY_EXEC (生效法律文书)
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'APPLY_EXEC', triggerDocType: '生效法律文书',
      triggerDocNo: '(2025)京01民终5678号判决书', triggerDocDate: '2025-12-15',
    })
    assertStatusCode('TC6  PRE_EXEC_REVIEW→APPLY_EXEC', r, 200, 'OK')
  }

  // ═══════════════════════════════════════════
  // TC7 ✅ APPLY_EXEC → FIRST_EXEC (执字号立案通知书)
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'FIRST_EXEC', triggerDocType: '执字号立案通知书',
      triggerDocNo: '(2026)京01执789号', triggerDocDate: '2026-03-22',
    })
    assertStatusCode('TC7  APPLY_EXEC→FIRST_EXEC', r, 200, 'OK')
  }

  // ═══════════════════════════════════════════
  // TC8 ❌ FIRST_EXEC → CLOSED 用旧"结案裁定书" → TRIGGER_DOC_MISMATCH
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'CLOSED', closeType: 'TERMINATED_CLOSE',
      triggerDocType: '结案裁定书',
      triggerDocNo: 'OLD-001', triggerDocDate: '2026-03-23',
    })
    assertStatusCode('TC8  旧文书→TRIGGER_DOC_MISMATCH', r, 422, 'TRIGGER_DOC_MISMATCH')
  }

  // ═══════════════════════════════════════════
  // TC9 ❌ FIRST_EXEC → CLOSED(TERMINATED) 但文书与 closeType 不匹配
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'CLOSED', closeType: 'TERMINATED_CLOSE',
      triggerDocType: '执毕结案通知书',
      triggerDocNo: 'MIS-001', triggerDocDate: '2026-03-23',
    })
    assertStatusCode('TC9  closeType/文书不匹配→MISMATCH', r, 422, 'TRIGGER_DOC_MISMATCH')
  }

  // ═══════════════════════════════════════════
  // TC10 ✅ FIRST_EXEC → CLOSED(TERMINATED_CLOSE, 终本裁定书)
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'CLOSED', closeType: 'TERMINATED_CLOSE',
      triggerDocType: '终本裁定书',
      triggerDocNo: '(2026)京01执终002号', triggerDocDate: '2026-03-23',
      remark: '终本结案-暂无可供执行财产',
    })
    assertStatusCode('TC10 FIRST_EXEC→CLOSED(TERMINATED)', r, 200, 'OK')
  }

  // ═══════════════════════════════════════════
  // TC11 ❌ CLOSED(TERMINATED) → RESUME_EXEC 错误文书
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'RESUME_EXEC', triggerDocType: '立案通知书',
      triggerDocNo: 'BAD-001', triggerDocDate: '2026-03-24',
    })
    assertStatusCode('TC11 错误恢复文书→TRIGGER_DOC_MISMATCH', r, 422, 'TRIGGER_DOC_MISMATCH')
  }

  // ═══════════════════════════════════════════
  // TC12 ✅ CLOSED(TERMINATED) → RESUME_EXEC (执恢号立案通知书)
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'RESUME_EXEC', triggerDocType: '执恢号立案通知书',
      triggerDocNo: '(2026)京01执恢222号', triggerDocDate: '2026-03-24',
    })
    assertStatusCode('TC12 CLOSED→RESUME_EXEC', r, 200, 'OK')
  }

  // ═══════════════════════════════════════════
  // TC13 ✅ RESUME_EXEC → CLOSED(EXEC_DONE_CLOSE, 执毕结案通知书)
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'CLOSED', closeType: 'EXEC_DONE_CLOSE',
      triggerDocType: '执毕结案通知书',
      triggerDocNo: '(2026)京01执完003号', triggerDocDate: '2026-03-24',
      remark: '执毕结案-全部到账',
    })
    assertStatusCode('TC13 RESUME_EXEC→CLOSED(EXEC_DONE)', r, 200, 'OK')
  }

  // ═══════════════════════════════════════════
  // TC14 ❌ CLOSED(EXEC_DONE) → RESUME_EXEC (非终本) → CLOSE_TYPE_MISMATCH
  // ═══════════════════════════════════════════
  {
    const r = await api('POST', `/api/tenant/cases/${caseId}/stage-transition`, {
      toStage: 'RESUME_EXEC', triggerDocType: '执恢号立案通知书',
      triggerDocNo: 'NO-RESUME-001', triggerDocDate: '2026-03-24',
    })
    assertStatusCode('TC14 EXEC_DONE不可恢复→MISMATCH', r, 422, 'CLOSE_TYPE_MISMATCH')
  }

  // ── 汇总 ──
  console.log('\n========== 测试汇总 ==========')
  const passed = results.filter(r => r.ok).length
  const total = results.length
  console.log(`通过: ${passed}/${total}`)
  if (passed < total) {
    console.log('\n失败用例:')
    results.filter(r => !r.ok).forEach(r => console.log(`  ❌ ${r.name}: ${r.detail}`))
  }
  console.log('')
  process.exit(passed === total ? 0 : 1)
}

run().catch(err => { console.error(err); process.exit(1) })
