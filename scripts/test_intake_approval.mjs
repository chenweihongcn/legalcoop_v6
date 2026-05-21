#!/usr/bin/env node
/**
 * 收案审批状态测试 v1
 *
 * 验证:
 *  TC0: 管理员直接创建(status=ACTIVE) → API返回status=ACTIVE → 不是PENDING_REVIEW
 *  TC1: 提交收案审核(status=PENDING_REVIEW) → API返回status=PENDING_REVIEW
 *  TC2: status筛选PENDING_REVIEW → 只返回待审核案件
 *  TC3: 审批通过 → status变为ACTIVE, stageCode变为INTAKE
 *  TC4: 审批通过后status筛选PENDING_REVIEW → 不再返回该案件
 *
 * 用法:
 *   $env:JWT_SECRET='your-secret'; $env:API_BASE='http://localhost:5176'; node scripts/test_intake_approval.mjs
 */

const BASE = process.env.API_BASE || 'http://127.0.0.1:5173'

import crypto from 'crypto'

function makeJwt(payload) {
  const s = process.env.JWT_SECRET || 'test-secret'
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = crypto.createHmac('sha256', s).update(`${header}.${body}`).digest('base64url')
  return `${header}.${body}.${sig}`
}

const TOKEN = makeJwt({
  user_id: 'USR-TEST-001', tenant_id: 'T-DEMO-001', tenant_slug: 'demo',
  role_code: 'team_lead', exp: Math.floor(Date.now() / 1000) + 3600,
})

async function api(method, path, body) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${TOKEN}` },
  }
  if (body) opts.body = JSON.stringify(body)
  const resp = await fetch(`${BASE}${path}`, opts)
  const data = await resp.json()
  return { status: resp.status, ...data }
}

let passed = 0, failed = 0
function assert(name, r, expectStatus, expectCode) {
  const ok = r.status === expectStatus && r.code === expectCode
  if (ok) { passed++; console.log(`✅ ${name}: status=${r.status}(expect ${expectStatus}) code=${r.code}(expect ${expectCode})`) }
  else { failed++; console.log(`❌ ${name}: status=${r.status}(expect ${expectStatus}) code=${r.code}(expect ${expectCode})`) }
}

console.log('========== 收案审批状态测试 v1 ==========\n')

try {
  // TC0: 管理员直接创建 (status=ACTIVE)
  const r0 = await api('POST', '/api/tenant/cases', {
    caseName: '直接创建-测试', clientName: '测试客户A', status: 'ACTIVE',
  })
  assert('TC0 直接创建→ACTIVE', r0, 200, 'OK')
  const directCaseId = r0.data?.caseId
  console.log(`  案件ID: ${directCaseId}, status=${r0.data?.status}`)

  // Verify returned status is ACTIVE
  if (r0.data?.status !== 'ACTIVE') {
    failed++; console.log(`❌ TC0b 直接创建返回status应为ACTIVE, 实际=${r0.data?.status}`)
  } else {
    passed++; console.log(`✅ TC0b 直接创建返回status=ACTIVE`)
  }

  // TC1: 提交收案审核 (status=PENDING_REVIEW)
  const r1 = await api('POST', '/api/tenant/cases', {
    caseName: '收案审核-测试', clientName: '测试客户B', status: 'PENDING_REVIEW',
  })
  assert('TC1 提交审核→PENDING_REVIEW', r1, 200, 'OK')
  const reviewCaseId = r1.data?.caseId
  console.log(`  案件ID: ${reviewCaseId}, status=${r1.data?.status}`)

  if (r1.data?.status !== 'PENDING_REVIEW') {
    failed++; console.log(`❌ TC1b 审核案件返回status应为PENDING_REVIEW, 实际=${r1.data?.status}`)
  } else {
    passed++; console.log(`✅ TC1b 审核案件返回status=PENDING_REVIEW`)
  }

  // TC2: 用status=PENDING_REVIEW筛选
  const r2 = await api('GET', '/api/tenant/cases?status=PENDING_REVIEW')
  assert('TC2 status筛选PENDING_REVIEW', r2, 200, 'OK')
  const pendingItems = r2.data?.items || []
  const hasPending = pendingItems.some(c => c.id === reviewCaseId)
  const hasActive = pendingItems.some(c => c.id === directCaseId)
  if (hasPending && !hasActive) {
    passed++; console.log(`✅ TC2b PENDING_REVIEW筛选包含审核案件,排除直接创建案件`)
  } else {
    failed++; console.log(`❌ TC2b 筛选结果不正确: 包含审核案件=${hasPending}, 包含直接创建=${hasActive}`)
  }

  // TC3: 审批通过 → status=ACTIVE, stageCode=INTAKE
  const r3 = await api('PATCH', `/api/tenant/cases/${reviewCaseId}`, {
    status: 'ACTIVE', stageCode: 'INTAKE',
  })
  assert('TC3 审批通过', r3, 200, 'OK')
  // Fetch detail to verify
  const r3d = await api('GET', `/api/tenant/cases/${reviewCaseId}`)
  const approvedStatus = r3d.data?.status
  const approvedStage = r3d.data?.stageCode
  if (approvedStatus === 'ACTIVE' && approvedStage === 'INTAKE') {
    passed++; console.log(`✅ TC3b 审批后status=ACTIVE, stageCode=INTAKE`)
  } else {
    failed++; console.log(`❌ TC3b 审批后status=${approvedStatus}(expect ACTIVE), stageCode=${approvedStage}(expect INTAKE)`)
  }

  // TC4: 审批通过后再筛选PENDING_REVIEW → 不再返回该案件
  const r4 = await api('GET', '/api/tenant/cases?status=PENDING_REVIEW')
  assert('TC4 审批后status筛选', r4, 200, 'OK')
  const pendingAfter = r4.data?.items || []
  const stillPending = pendingAfter.some(c => c.id === reviewCaseId)
  if (!stillPending) {
    passed++; console.log(`✅ TC4b 审批通过后不再出现在PENDING_REVIEW筛选`)
  } else {
    failed++; console.log(`❌ TC4b 审批通过后仍出现在PENDING_REVIEW筛选`)
  }

  // Cleanup: delete test cases
  await api('DELETE', `/api/tenant/cases/${directCaseId}`)
  await api('DELETE', `/api/tenant/cases/${reviewCaseId}`)

} catch (err) {
  console.error(err)
}

console.log(`\n========== 测试汇总 ==========`)
console.log(`通过: ${passed}/${passed + failed}`)
process.exit(failed > 0 ? 1 : 0)
