import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import type { Plugin, ViteDevServer } from 'vite'
import type { IncomingMessage, ServerResponse } from 'http'

// @ts-ignore
import pg from 'pg'
// @ts-ignore
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'

type PoolClient = {
  query: (...args: any[]) => Promise<any>
  release: () => void
}

// 🔴 JWT Secret — dev server 也必须通过环境变量设置
const DEV_JWT_SECRET = (process.env.JWT_SECRET || '').trim()
const _blocklist = ['MUST_SET', 'replace_me', 'dev-secret', 'change-in-production', 'legalcoop-dev', 'local-default', 'fallback-secret', 'dev-secret-key']
if (!DEV_JWT_SECRET || DEV_JWT_SECRET.length < 32 || _blocklist.some(b => DEV_JWT_SECRET.toLowerCase().includes(b.toLowerCase()))) {
  console.error('[FATAL] JWT_SECRET 无效。必须为 ≥32 字符的真实密钥，不得为占位值。')
  process.exit(1)
}
function devSignJwt(header: string, payload: string): string {
  const sig = crypto.createHmac('sha256', DEV_JWT_SECRET!).update(header + '.' + payload).digest('base64url')
  return header + '.' + payload + '.' + sig
}
// @ts-ignore
import { registerTabMocks } from './vite-mock-tabs.mjs'

const { Pool } = pg
const pool = new Pool({
  host: 'localhost', port: 5432,
  database: 'legalcoop', user: 'legalcoop', password: 'legalcoop',
})

const DEV_PREVIEW_TENANT = {
  tenantId: 'T-DEMO-001',
  slug: 'teamtest',
  name: 'TeamTest 示例团队',
}

const API_PROXY_TARGET = (process.env.API_PROXY_TARGET || process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:3000').trim()
const API_PROXY_TARGET_HOST = (() => {
  try {
    return new URL(API_PROXY_TARGET).hostname.toLowerCase()
  } catch {
    return ''
  }
})()
const SHOULD_BYPASS_LOCAL_API_MIDDLEWARE = !!API_PROXY_TARGET_HOST && !['127.0.0.1', 'localhost'].includes(API_PROXY_TARGET_HOST)

const DEV_PREVIEW_CASE = {
  id: 'CASE-DEMO-001',
  caseNo: '(2026)京执预字001号',
  caseName: '刘某与星川贸易执行案件',
  stageCode: 'EXECUTION',
  status: 'ACTIVE',
  riskLevel: 'MEDIUM',
  caseType: 'exec_full',
  caseCategory: 'EXECUTION',
  principalAmount: '286000',
  clientName: '刘某',
  lifecycleStatus: 'IN_PROGRESS',
  processStage: 'ENFORCEMENT',
  filingCourt: '北京市朝阳区人民法院',
  updatedAt: '2026-04-12T09:00:00.000Z',
}

const DEV_PREVIEW_PERMISSIONS = [
  'case.view.all', 'case.detail.view', 'clue.view', 'clue.create', 'clue.update', 'clue.verify',
  'track.view', 'track.create', 'graph.view', 'graph.expand', 'evidence.view', 'doc.view', 'timeline.view',
]

const DEV_PREVIEW_STAGE_OPTIONS = [
  {
    stage: 'PRE_PROCEDURE_NOT_STARTED',
    label: '诉前准备',
    description: '尚未进入正式执行程序，先完成诉前整理。',
    defaultTaskTemplates: ['PRE_START_REVIEW', 'PRE_PROCEDURE_PATH_DECISION'],
  },
  {
    stage: 'PRE_EXECUTION',
    label: '执行预备',
    description: '已具备部分执行条件，待补齐执行前准备事项。',
    defaultTaskTemplates: ['PRE_EXEC_BASIS_CHECK', 'PRE_EXEC_MATERIAL_PREPARE'],
  },
  {
    stage: 'EXECUTION_APPLICATION',
    label: '执行立案',
    description: '进入执行立案申请与材料提交流程。',
    defaultTaskTemplates: ['EXEC_APPLY_SUBMIT', 'EXEC_APPLY_ACCEPTANCE_FOLLOW'],
  },
  {
    stage: 'FIRST_ENFORCEMENT',
    label: '首次执行',
    description: '已立执行案件，进入首轮执行推进。',
    defaultTaskTemplates: ['FIRST_EXEC_COURT_CONNECT', 'FIRST_EXEC_TERMINATION_RISK_EVAL'],
  },
]

const DEV_PREVIEW_MAIN_MATTERS = [
  {
    id: 'MM-DEMO-001',
    code: 'PROPERTY_INVESTIGATION',
    name: '财产调查',
    description: '对被执行人进行全面财产调查。',
    icon: '🔍',
    groupCode: 'PROPERTY',
    groupLabel: '财产类',
    sortOrder: 10,
    defaultSubCodes: ['SUB_REPORT_WRITING', 'SUB_EVIDENCE_COLLECTION'],
    applicableCaseTypes: ['*'],
    status: 'ENABLED',
    builtIn: true,
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-01T00:00:00.000Z',
  },
  {
    id: 'MM-DEMO-002',
    code: 'ENFORCEMENT_FILING',
    name: '执行立案代理',
    description: '代理执行立案申请。',
    icon: '📋',
    groupCode: 'EXECUTION',
    groupLabel: '执行类',
    sortOrder: 20,
    defaultSubCodes: ['SUB_EVIDENCE_COLLECTION', 'SUB_COURT_FILING'],
    applicableCaseTypes: ['*'],
    status: 'ENABLED',
    builtIn: true,
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-01T00:00:00.000Z',
  },
  {
    id: 'MM-DEMO-003',
    code: 'EXECUTION_OBJECTION',
    name: '执行异议',
    description: '代理执行异议及复议程序。',
    icon: '⚔️',
    groupCode: 'EXECUTION',
    groupLabel: '执行类',
    sortOrder: 30,
    defaultSubCodes: ['SUB_REPORT_WRITING', 'SUB_COURT_FILING'],
    applicableCaseTypes: ['*'],
    status: 'ENABLED',
    builtIn: true,
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-01T00:00:00.000Z',
  },
]

const DEV_PREVIEW_SUB_MATTERS = [
  { id: 'SM-DEMO-001', code: 'SUB_REPORT_WRITING', name: '报告撰写', description: '调查/咨询报告撰写。', sortOrder: 10, status: 'ENABLED', builtIn: true, createdAt: '2026-04-01T00:00:00.000Z', updatedAt: '2026-04-01T00:00:00.000Z' },
  { id: 'SM-DEMO-002', code: 'SUB_EVIDENCE_COLLECTION', name: '证据收集', description: '相关证据材料收集整理。', sortOrder: 20, status: 'ENABLED', builtIn: true, createdAt: '2026-04-01T00:00:00.000Z', updatedAt: '2026-04-01T00:00:00.000Z' },
  { id: 'SM-DEMO-003', code: 'SUB_COURT_FILING', name: '法院送文', description: '代为提交法院相关文书。', sortOrder: 30, status: 'ENABLED', builtIn: true, createdAt: '2026-04-01T00:00:00.000Z', updatedAt: '2026-04-01T00:00:00.000Z' },
  { id: 'SM-DEMO-004', code: 'SUB_NEGOTIATION', name: '协商谈判', description: '代理进行协商谈判。', sortOrder: 40, status: 'ENABLED', builtIn: true, createdAt: '2026-04-01T00:00:00.000Z', updatedAt: '2026-04-01T00:00:00.000Z' },
]

const DEV_PREVIEW_ID_TYPES = [
  { code: 'ID_CARD', name: '居民身份证', pattern: '^\\d{17}[\\dXx]$', placeholder: '请输入18位身份证号', status: 'ENABLED', sortOrder: 10 },
  { code: 'BUSINESS_LICENSE', name: '统一社会信用代码', pattern: '^[0-9A-HJ-NP-RT-UW-Y]{18}$', placeholder: '请输入18位统一社会信用代码', status: 'ENABLED', sortOrder: 20 },
  { code: 'OTHER_ID', name: '其他证件', pattern: '', placeholder: '请输入证件号码', status: 'ENABLED', sortOrder: 30 },
]

const DEV_PREVIEW_CLUE_SOURCE_CATEGORIES = [
  { code: 'COURT_CHANNEL', name: '法院渠道', description: '法院执行公开与反馈线索。', status: 'ENABLED', sortOrder: 10 },
  { code: 'PUBLIC_INFO', name: '公开信息', description: '工商、裁判文书、公告等公开来源。', status: 'ENABLED', sortOrder: 20 },
  { code: 'CLIENT_PROVIDED', name: '委托人提供', description: '由委托人或联系人直接提供。', status: 'ENABLED', sortOrder: 30 },
]

const DEV_PREVIEW_CASE_STATUS_ITEMS = [
  { dictType: 'SUBJECT_BASE_CATEGORY', code: 'CREDITOR_SIDE', name: '债权人侧', description: '主体归属：债权主张方', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_BASE_CATEGORY', code: 'DEBTOR_SIDE', name: '债务人侧', description: '主体归属：债务承担方', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_BASE_CATEGORY', code: 'RELATED_PARTY', name: '关联人', description: '主体归属：关联主体', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_BASE_CATEGORY', code: 'OTHER_PARTICIPANT', name: '其他参与人', description: '主体归属：其他参与角色', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_PROCEDURE_TYPE', code: 'EXECUTION', name: '执行程序', description: '执行主链路', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_PROCEDURE_TYPE', code: 'LITIGATION', name: '诉讼程序', description: '诉讼主链路', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_PROCEDURE_TYPE', code: 'ARBITRATION_NON_LIT', name: '仲裁/非诉程序', description: '仲裁与非诉主链路', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_PROCEDURE_TYPE', code: 'EXECUTION_DERIVED', name: '执行衍生程序', description: '异议、复议、参与分配等衍生链路', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { dictType: 'SUB_PROCEDURE_TYPE', code: 'EXECUTION_MAIN', name: '执行主程序', mappingCode: 'EXECUTION', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'SUB_PROCEDURE_TYPE', code: 'LITIGATION_MAIN', name: '诉讼程序', mappingCode: 'LITIGATION', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'SUB_PROCEDURE_TYPE', code: 'ARBITRATION_NON_LIT_MAIN', name: '仲裁/非诉程序', mappingCode: 'ARBITRATION_NON_LIT', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'SUB_PROCEDURE_TYPE', code: 'EXECUTION_DERIVED_MAIN', name: '执行衍生程序', mappingCode: 'EXECUTION_DERIVED', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'APPLICANT_EXECUTION', name: '申请执行人', mappingCode: 'EXECUTION_MAIN', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'PERSON_SUBJECT_TO_EXECUTION', name: '被执行人', mappingCode: 'EXECUTION_MAIN', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'ASSIST_EXECUTION_OBLIGOR', name: '协助执行义务人', mappingCode: 'EXECUTION_MAIN', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'OUTSIDER', name: '案外人', mappingCode: 'EXECUTION_MAIN', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'INTERESTED_PARTY', name: '利害关系人', mappingCode: 'EXECUTION_MAIN', sortOrder: 50, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'THIRD_PARTY', name: '第三人', mappingCode: 'EXECUTION_MAIN', sortOrder: 60, status: 'ENABLED', builtIn: true },
]

const DEV_PREVIEW_TASK_SUMMARY = {
  todayTodo: 0,
  weekDue: 1,
  overdue: 0,
  pendingApproval: 0,
  returnedForFix: 0,
  totalReminder: 1,
}

const devPreviewState = {
  clues: [
    {
      clueId: 'CLUE-DEMO-001',
      clueType: 'BANK_ACCOUNT',
      title: '工行朝阳支行账户线索',
      status: 'VERIFYING',
      amount: 120000,
      currency: 'CNY',
      source: 'LAWYER_FOUND',
      scoreCode: 'A',
      summary: '已锁定开户行与账户尾号，待进一步核验冻结条件。',
      clueNo: 'CL-0001',
      linkedSubjectId: '星川贸易有限公司',
      detailJson: { bankName: '工商银行', branchName: '朝阳支行', accountNo: '6222022026000123456', accountType: 'CORPORATE', attachments: [] },
      evidenceLevel: 'LOW',
      createdBy: 'U-1001',
      createdAt: '2026-04-10T09:30:00.000Z',
      verifiedBy: 'U-1001',
      verifiedAt: '2026-04-10T16:00:00.000Z',
    },
    {
      clueId: 'CLUE-DEMO-002',
      clueType: 'PROPERTY',
      title: '望京商办公寓线索',
      status: 'CONFIRMED',
      amount: 166000,
      currency: 'CNY',
      source: 'PUBLIC_INFO',
      scoreCode: 'B',
      summary: '已确认存在不动产登记记录，可转入查封与处置评估。',
      clueNo: 'CL-0002',
      linkedSubjectId: '星川贸易有限公司',
      detailJson: { propertyType: 'COMMERCIAL', province: '北京', district: '朝阳区', address: '望京SOHO T3', area: 86 },
      evidenceLevel: 'LOW',
      createdBy: 'U-1001',
      createdAt: '2026-04-09T11:20:00.000Z',
      verifiedBy: 'U-1001',
      verifiedAt: '2026-04-09T18:30:00.000Z',
    },
  ],
  tracks: [
    {
      trackId: 'TRK-DEMO-001',
      type: 'BANK_QUERY',
      title: '联系银行核验账户状态',
      note: '已确认主体开户信息与账户尾号。',
      status: 'OPEN',
      result: 'PARTIAL',
      resultAmount: 120000,
      operator: 'U-1001',
      relatedClueId: 'CLUE-DEMO-001',
      occurredAt: '2026-04-10T15:00:00.000Z',
      createdAt: '2026-04-10T15:00:00.000Z',
    },
    {
      trackId: 'TRK-DEMO-002',
      type: 'PROPERTY_CHECK',
      title: '调取不动产登记信息',
      note: '登记信息已回传，可准备查封申请。',
      status: 'OPEN',
      result: 'SUCCESS',
      resultAmount: 166000,
      operator: 'U-1001',
      relatedClueId: 'CLUE-DEMO-002',
      occurredAt: '2026-04-09T17:40:00.000Z',
      createdAt: '2026-04-09T17:40:00.000Z',
    },
  ],
}

function isDbOfflineError(err: any): boolean {
  if (!err) return false
  if (err.code === 'ECONNREFUSED') return true
  if (Array.isArray(err.errors)) return err.errors.some((item: any) => item?.code === 'ECONNREFUSED')
  return false
}

function isMissingRelationError(err: any, relationName?: string): boolean {
  if (String(err?.code || '') !== '42P01') return false
  const message = String(err?.message || '')
  return relationName ? message.includes(relationName) : true
}

function isDevPreviewSlug(slug?: string | null): boolean {
  return !slug || slug === DEV_PREVIEW_TENANT.slug || slug === 'demo-law-firm'
}

function isPreviewTenantRequest(req: IncomingMessage): boolean {
  return extractTenantId(req) === DEV_PREVIEW_TENANT.tenantId
}

function buildPreviewJwt(userId: string, roleCode: string, displayName: string) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    user_id: userId,
    tenant_id: DEV_PREVIEW_TENANT.tenantId,
    role_code: roleCode,
    display_name: displayName,
    tenant_name: DEV_PREVIEW_TENANT.name,
    must_reset_password: false,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 86400,
  })).toString('base64url')
  return devSignJwt(header, payload)
}

function getPreviewPermissions(roleCode?: string | null): string[] {
  if (String(roleCode || '').toLowerCase() === 'restricted_viewer') {
    return ['case.detail.view', 'clue.view', 'track.view', 'graph.view', 'evidence.view', 'doc.view', 'timeline.view']
  }
  return DEV_PREVIEW_PERMISSIONS
}

function getPreviewClues(caseId: string) {
  return caseId === DEV_PREVIEW_CASE.id ? devPreviewState.clues : []
}

function getPreviewTracks(caseId: string) {
  return caseId === DEV_PREVIEW_CASE.id ? devPreviewState.tracks : []
}

function isPreviewCaseId(caseId?: string | null): boolean {
  const normalized = String(caseId || '').trim().toUpperCase()
  return normalized === DEV_PREVIEW_CASE.id || normalized.startsWith('CASE-PREVIEW-')
}

function buildPreviewCaseDetailPayload(caseId: string) {
  return {
    caseId,
    caseNo: caseId === DEV_PREVIEW_CASE.id ? DEV_PREVIEW_CASE.caseNo : `LC-PREVIEW-${caseId.slice(-6)}`,
    caseName: caseId === DEV_PREVIEW_CASE.id ? DEV_PREVIEW_CASE.caseName : '预览案件',
    stageCode: DEV_PREVIEW_CASE.stageCode,
    status: DEV_PREVIEW_CASE.status,
    riskLevel: DEV_PREVIEW_CASE.riskLevel,
    caseType: DEV_PREVIEW_CASE.caseType,
    caseCategory: DEV_PREVIEW_CASE.caseCategory,
    principalAmount: DEV_PREVIEW_CASE.principalAmount,
    clientName: DEV_PREVIEW_CASE.clientName,
    managerLawyerId: 'U-1001',
    managerLawyer: '王律师',
    filingCourt: DEV_PREVIEW_CASE.filingCourt,
    respondentsCount: 1,
    assetClueCount: getPreviewClues(caseId).length,
    evidenceCount: 2,
    clientVisible: false,
    createdAt: '2026-04-08T09:00:00.000Z',
    updatedAt: DEV_PREVIEW_CASE.updatedAt,
    stageData: {},
    rejectReason: null,
    processStage: DEV_PREVIEW_CASE.processStage,
    closeType: null,
    lifecycleStatus: DEV_PREVIEW_CASE.lifecycleStatus,
    triggerDocType: 'JUDGMENT',
    triggerDocNo: '(2025)京01民初12345号',
    triggerDocDate: '2025-12-20',
  }
}

process.on('unhandledRejection', (reason: any) => {
  if (isDbOfflineError(reason)) {
    console.warn('[platform-api-mw] PostgreSQL offline, request fell back or failed without terminating dev server')
    return
  }
  console.error('[platform-api-mw] Unhandled rejection:', reason)
})

process.on('uncaughtException', (error: any) => {
  if (isDbOfflineError(error)) {
    console.warn('[platform-api-mw] PostgreSQL offline, uncaught connection error was suppressed for dev preview')
    return
  }
  throw error
})

function genId(len: number) {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let id = ''; for (let i = 0; i < len; i++) id += c[Math.floor(Math.random() * c.length)]
  return id
}
function genPwd(len: number) {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  let p = ''; for (let i = 0; i < len; i++) p += c[Math.floor(Math.random() * c.length)]
  return p
}
function json(res: ServerResponse, code: number, body: unknown) {
  res.writeHead(code, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}
/** Detect PG schema errors and return structured CONFIG_ERROR or generic ERROR */
function handleApiError(res: ServerResponse, err: any, context?: string) {
  const requestId = 'REQ-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  const status = Number(err?.status || 0)
  const pgCode = err?.code as string | undefined
  const pgMsg = err?.message as string || 'Unknown error'
  if (status >= 400 && status < 500) {
    const codeMap: Record<number, string> = {
      400: 'BAD_REQUEST',
      401: 'UNAUTHORIZED',
      403: 'TENANT_ACCESS_DENIED',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
    }
    return json(res, status, { code: codeMap[status] || 'BAD_REQUEST', message: pgMsg, requestId })
  }
  // PG 42P01 = relation does not exist, 42703 = column does not exist
  // 42P02 = parameter, 42601 = syntax, 42501 = insufficient privilege
  if (pgCode === '42P01' || pgCode === '42703' || pgCode === '42P02') {
    const match = pgMsg.match(/(?:relation|column|table)\s+"?([^"]+)"?\s+(?:does not exist|不存在)/i)
    const missing = match ? match[1] : pgMsg
    console.error(`[${requestId}] CONFIG_ERROR (${pgCode}): ${pgMsg}${context ? ' [' + context + ']' : ''}`)
    return json(res, 500, {
      code: 'CONFIG_ERROR',
      message: `数据库结构缺失: ${missing}`,
      requestId,
    })
  }
  if (pgCode === '42501') {
    console.error(`[${requestId}] ACCESS_DENIED (${pgCode}): ${pgMsg}${context ? ' [' + context + ']' : ''}`)
    return json(res, 403, { code: 'TENANT_ACCESS_DENIED', message: '租户访问被拒绝', requestId })
  }
  if (pgCode === '23502' || pgCode === '22P02' || pgCode === '23514' || pgCode === '23503') {
    console.error(`[${requestId}] BAD_REQUEST (${pgCode}): ${pgMsg}${context ? ' [' + context + ']' : ''}`)
    return json(res, 400, { code: 'BAD_REQUEST', message: '请求参数不合法', requestId })
  }
  if (/file_audit_log rows are append-only and cannot be modified/i.test(pgMsg)) {
    console.error(`[${requestId}] AUDIT_LOG_IMMUTABLE: ${pgMsg}${context ? ' [' + context + ']' : ''}`)
    return json(res, 409, { code: 'AUDIT_LOG_IMMUTABLE', message: '团队删除失败，历史文件审计记录必须保留。', requestId })
  }
  console.error(`[${requestId}] ERROR: ${pgMsg}${context ? ' [' + context + ']' : ''}`)
  json(res, 500, { code: 'ERROR', message: pgMsg, requestId })
}
function parseBody(req: IncomingMessage): Promise<Record<string, any>> {
  return new Promise(resolve => {
    const maybeReq = req as IncomingMessage & { body?: unknown }
    const predefinedBody = maybeReq.body
    if (predefinedBody && typeof predefinedBody === 'object' && !Array.isArray(predefinedBody)) {
      return resolve(predefinedBody as Record<string, any>)
    }
    if (typeof predefinedBody === 'string') {
      try {
        return resolve(JSON.parse(predefinedBody || '{}'))
      } catch {
        return resolve({})
      }
    }

    const contentLength = Number(req.headers['content-length'] || 0)
    if (Number.isFinite(contentLength) && contentLength === 0) {
      return resolve({})
    }
    if (req.readableEnded || req.complete) {
      return resolve({})
    }

    let data = ''
    let settled = false

    const finish = (value: Record<string, any>) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      req.off('data', onData)
      req.off('end', onEnd)
      req.off('aborted', onAbort)
      req.off('error', onError)
      resolve(value)
    }

    const parseJson = () => {
      try {
        return JSON.parse(data || '{}')
      } catch {
        return {}
      }
    }

    const onData = (chunk: Buffer | string) => {
      data += typeof chunk === 'string' ? chunk : chunk.toString('utf8')
    }

    const onEnd = () => {
      finish(parseJson())
    }

    const onAbort = () => {
      finish({})
    }

    const onError = () => {
      finish({})
    }

    const timer = setTimeout(() => {
      finish(parseJson())
    }, 10000)

    req.on('data', onData)
    req.on('end', onEnd)
    req.on('aborted', onAbort)
    req.on('error', onError)
  })
}

function getRequestIp(req: IncomingMessage): string {
  const xff = req.headers['x-forwarded-for']
  if (Array.isArray(xff) && xff.length) return xff[0]!.split(',')[0]!.trim()
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0]!.trim()
  const xri = req.headers['x-real-ip']
  if (typeof xri === 'string' && xri.trim()) return xri.trim()
  return req.socket?.remoteAddress || ''
}

function getUserAgent(req: IncomingMessage): string {
  const ua = req.headers['user-agent']
  if (Array.isArray(ua)) return ua[0] || ''
  return ua || ''
}

async function writePlatformLoginLog(
  client: any,
  req: IncomingMessage,
  input: {
    entryType: 'platform' | 'tenant'
    userId?: string | null
    username: string
    loginMethod: 'password' | 'email_code' | 'mobile_code'
    result: 'SUCCESS' | 'FAILED'
    failReason?: string | null
    tenantId?: string | null
    tenantName?: string | null
  },
) {
  const id = 'LL-' + genId(10)
  await client.query(
    `INSERT INTO platform_app.login_logs
      (id, entry_type, user_id, username, login_method, result, fail_reason, ip_address, user_agent, tenant_id, tenant_name, created_at)
     VALUES
      ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())`,
    [
      id,
      input.entryType,
      input.userId || null,
      input.username,
      input.loginMethod,
      input.result,
      input.failReason || null,
      getRequestIp(req),
      getUserAgent(req),
      input.tenantId || null,
      input.tenantName || null,
    ],
  )
}

async function handleCreateTenant(req: IncomingMessage, res: ServerResponse) {
  const body = await parseBody(req)
  const { tenantName, slug, adminLoginName, adminPassword, adminDisplayName } = body
  if (!tenantName?.trim() || !slug?.trim())
    return json(res, 400, { code: 'BAD_REQUEST', message: 'tenantName 和 slug 不能为空' })
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(slug.trim()))
    return json(res, 400, { code: 'BAD_REQUEST', message: 'slug 格式无效 (仅小写+数字+连字符, 3-64字符)' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows: ex } = await client.query('SELECT COUNT(*) FROM platform_app.tenants WHERE slug=$1', [slug.trim()])
    if (parseInt(ex[0].count) > 0) { await client.query('ROLLBACK'); return json(res, 409, { code: 'CONFLICT', message: `slug '${slug}' 已存在` }) }
    const tid = 'T-' + genId(6)
    await client.query("INSERT INTO platform_app.tenants (id,slug,name,status,plan_code) VALUES ($1,$2,$3,'ACTIVE','FREE')", [tid, slug.trim(), tenantName.trim()])
    await client.query("INSERT INTO tenant_app.tenants (tenant_id,tenant_name,status,plan_code,seats_limit,storage_quota_mb) VALUES ($1,$2,'ACTIVE','FREE',5,1024)", [tid, tenantName.trim()])
    const result: Record<string, string> = { tenantId: tid, slug: slug.trim(), tenantName: tenantName.trim(), status: 'ACTIVE' }
    if (adminLoginName?.trim() && adminPassword?.trim()) {
      const uid = `U-${tid}-001`, hash = bcrypt.hashSync(adminPassword.trim(), 10), dn = adminDisplayName?.trim() || '管理员'
      try {
        await client.query("INSERT INTO tenant_app.tenant_users (id,tenant_id,user_id,display_name,login_name,password_hash,role_code,status) VALUES ($1,$2,$3,$4,$5,$6,'TEAM_LEAD','ACTIVE')", [uid, tid, uid, dn, adminLoginName.trim(), hash])
        result.adminUserId = uid; result.adminLoginName = adminLoginName.trim()
      } catch { await client.query('ROLLBACK'); return json(res, 409, { code: 'CONFLICT', message: '管理员登录名已存在' }) }
    }
    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: result })
  } catch (err: any) { await client.query('ROLLBACK').catch(() => {}); console.error('[mw] create:', err.message); handleApiError(res, err) }
  finally { client.release() }
}

async function handleDeleteTenant(tid: string, url: string, res: ServerResponse) {
  const qs = new URLSearchParams(url.split('?')[1] || '')
  const hard = qs.get('hard') === 'true'
  const client = await pool.connect()
  try {
    await client.query('BEGIN'); await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows } = await client.query('SELECT tenant_id,tenant_name FROM tenant_app.tenants WHERE tenant_id=$1', [tid])
    if (!rows.length) { await client.query('ROLLBACK'); return json(res, 404, { code: 'NOT_FOUND', message: `租户不存在: ${tid}` }) }
    const name = rows[0].tenant_name
    if (hard) {
      console.log(`[platform] 物理删除租户: ${tid} (${name})`)
      // 1. support_ticket_updates (no tenant_id, FK to support_tickets)
      await client.query(
        'DELETE FROM platform_app.support_ticket_updates WHERE ticket_id IN (SELECT ticket_id FROM platform_app.support_tickets WHERE tenant_id=$1)', [tid])
      // 2. RBAC dependency chain
      await client.query(
        'DELETE FROM tenant_app.role_permissions WHERE role_id IN (SELECT id FROM tenant_app.roles WHERE tenant_id=$1)', [tid])
      await client.query('DELETE FROM tenant_app.user_roles WHERE tenant_id=$1', [tid])
      if (await hasTable(client, 'tenant_app.files')) {
        const softVoidFiles = await client.query(
          `UPDATE tenant_app.files
              SET status='VOIDED',
                  deleted_at=COALESCE(deleted_at, NOW()),
                  deleted_by=COALESCE(deleted_by, 'platform'),
                  delete_reason=COALESCE(delete_reason, 'TENANT_PURGE_RETENTION'),
                  updated_at=NOW()
            WHERE tenant_id=$1 AND deleted_at IS NULL`,
          [tid])
        if (softVoidFiles.rowCount && softVoidFiles.rowCount > 0) console.log(`  ├─ tenant_app.files: soft-voided ${softVoidFiles.rowCount} rows to retain audit history`)
      }
      // 3. Dynamic: all tenant_app tables with tenant_id, except tenants/roles
      const { rows: taTables } = await client.query(
        "SELECT DISTINCT table_name FROM information_schema.columns " +
        "WHERE table_schema='tenant_app' AND column_name='tenant_id' " +
        "AND table_name NOT IN ('tenants','roles')")
      for (const r of taTables) {
        if (r.table_name === 'files' || r.table_name === 'file_audit_log') continue
        const cnt = await client.query(`DELETE FROM tenant_app.${r.table_name} WHERE tenant_id=$1`, [tid])
        if (cnt.rowCount && cnt.rowCount > 0) console.log(`  ├─ tenant_app.${r.table_name}: ${cnt.rowCount} rows`)
      }
      // 4. roles (after role_permissions/user_roles)
      await client.query('DELETE FROM tenant_app.roles WHERE tenant_id=$1', [tid])
      // 5. Dynamic: all platform_app tables with tenant_id, except tenants
      const { rows: paTables } = await client.query(
        "SELECT DISTINCT table_name FROM information_schema.columns " +
        "WHERE table_schema='platform_app' AND column_name='tenant_id' " +
        "AND table_name <> 'tenants'")
      for (const r of paTables) {
        await client.query(`DELETE FROM platform_app.${r.table_name} WHERE tenant_id=$1`, [tid])
      }
      // 6. Root tenant records
      await client.query('DELETE FROM tenant_app.tenants WHERE tenant_id=$1', [tid])
      await client.query('DELETE FROM platform_app.tenants WHERE id=$1', [tid])
      await client.query('COMMIT')
      json(res, 200, { code: 'OK', data: { tenantId: tid, tenantName: name, status: 'PURGED', message: '租户已彻底删除' } })
    } else {
      // Soft delete
      await client.query("UPDATE tenant_app.tenants SET status='DELETED',updated_at=NOW() WHERE tenant_id=$1", [tid])
      await client.query("UPDATE platform_app.tenants SET status='DELETED',updated_at=NOW() WHERE id=$1", [tid])
      await client.query("UPDATE tenant_app.tenant_users SET status='DISABLED' WHERE tenant_id=$1", [tid])
      await client.query('COMMIT')
      json(res, 200, { code: 'OK', data: { tenantId: tid, tenantName: name, status: 'DELETED', message: '租户已删除' } })
    }
  } catch (err: any) { await client.query('ROLLBACK').catch(() => {}); handleApiError(res, err) }
  finally { client.release() }
}

async function handleResetPassword(tid: string, uid: string, req: IncomingMessage, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN'); await client.query("SET LOCAL app.platform_bypass = 'true'")
    const body = await parseBody(req)
    const incomingPassword = String((body as any)?.newPassword || '').trim()
    const mustResetRaw = String((body as any)?.mustResetAfterChange || '').toLowerCase()
    const mustResetAfterChange = mustResetRaw === 'true' || mustResetRaw === '1'
    const { rows } = await client.query('SELECT user_id,display_name,login_name FROM tenant_app.tenant_users WHERE tenant_id=$1 AND user_id=$2', [tid, uid])
    if (!rows.length) { await client.query('ROLLBACK'); return json(res, 404, { code: 'NOT_FOUND', message: `用户不存在: ${uid}` }) }
    const { login_name, display_name } = rows[0]
    if (!login_name) { await client.query('ROLLBACK'); return json(res, 400, { code: 'BAD_REQUEST', message: '该用户未启用登录功能' }) }

    if (incomingPassword && incomingPassword.length < 6) {
      await client.query('ROLLBACK')
      return json(res, 400, { code: 'BAD_REQUEST', message: '新密码至少 6 位' })
    }

    const hasDirectPasswordChange = incomingPassword.length > 0
    if (hasDirectPasswordChange) {
      const newHash = bcrypt.hashSync(incomingPassword, 10)
      await client.query(
        `UPDATE tenant_app.tenant_users
         SET password_hash = $1,
             password_changed_at = NOW(),
             must_reset_password = $2,
             password_reset_required_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
             password_reset_required_by = CASE WHEN $2 THEN $3 ELSE NULL END
         WHERE tenant_id = $4 AND user_id = $5`,
        [newHash, mustResetAfterChange, 'PLATFORM', tid, uid],
      )
    } else {
      await client.query(
        `UPDATE tenant_app.tenant_users
         SET must_reset_password = TRUE,
             password_reset_required_at = NOW(),
             password_reset_required_by = $1
         WHERE tenant_id = $2 AND user_id = $3`,
        ['PLATFORM', tid, uid],
      )
    }

    const actionCode = hasDirectPasswordChange ? 'USER_PASSWORD_ADMIN_CHANGED' : 'USER_MUST_RESET_PASSWORD_SET'
    const reasonText = hasDirectPasswordChange
      ? `平台管理员修改用户密码: ${login_name}`
      : `平台触发强制改密: ${login_name}`
    await client.query(
      `INSERT INTO tenant_app.audit_events
       (id, tenant_id, actor_user_id, action_code, target_type, target_id, result_code, reason, extra_json, created_at)
       VALUES ($1,$2,$3,$4,'USER',$5,'SUCCESS',$6,$7::jsonb,NOW())`,
      [
        'AE-' + genId(8),
        tid,
        'PLATFORM',
        actionCode,
        uid,
        reasonText,
        JSON.stringify({
          source: 'platform',
          loginName: login_name,
          displayName: display_name,
          requestIp: getRequestIp(req),
          directPasswordChange: hasDirectPasswordChange,
          mustResetAfterChange: hasDirectPasswordChange ? mustResetAfterChange : true,
        }),
      ],
    )
    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: {
      userId: uid,
      loginName: login_name,
      displayName: display_name,
      resetTriggered: true,
      passwordUpdated: hasDirectPasswordChange,
      credentialDisclosed: false,
      mustResetPassword: hasDirectPasswordChange ? mustResetAfterChange : true,
      message: hasDirectPasswordChange
        ? (mustResetAfterChange ? '密码已更新，并要求用户下次登录修改密码' : '密码已更新并立即生效')
        : '已要求用户下次登录时修改密码',
    } })
  } catch (err: any) { await client.query('ROLLBACK').catch(() => {}); handleApiError(res, err) }
  finally { client.release() }
}

async function handleListUsers(tid: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows: tenantRows } = await client.query('SELECT 1 FROM tenant_app.tenants WHERE tenant_id=$1 LIMIT 1', [tid])
    if (!tenantRows.length) return json(res, 404, { code: 'NOT_FOUND', message: '租户不存在' })
    const { rows: cnt } = await client.query('SELECT COUNT(*) FROM tenant_app.tenant_users WHERE tenant_id=$1', [tid])
    const { rows } = await client.query('SELECT user_id,display_name,login_name,role_code,status,last_login_at,created_at FROM tenant_app.tenant_users WHERE tenant_id=$1 ORDER BY created_at ASC LIMIT 100', [tid])
    const items = rows.map((r: any) => ({ userId: r.user_id, displayName: r.display_name, loginName: r.login_name, roleCode: r.role_code, status: r.status, lastLoginAt: r.last_login_at?.toISOString() ?? null, createdAt: r.created_at?.toISOString() ?? null }))
    json(res, 200, { code: 'OK', data: { items, total: parseInt(cnt[0].count) } })
  } catch (err: any) { handleApiError(res, err) }
  finally { client.release() }
}
async function withPlatformBypass<T>(client: any, callback: () => Promise<T>): Promise<T> {
  const { rows } = await client.query("SELECT current_setting('app.platform_bypass', true) AS value")
  const previousValue = String(rows?.[0]?.value || '')
  await client.query("SELECT set_config('app.platform_bypass', 'true', false)")
  try {
    return await callback()
  } finally {
    if (previousValue) {
      await client.query("SELECT set_config('app.platform_bypass', $1, false)", [previousValue]).catch(() => {})
    } else {
      await client.query('RESET app.platform_bypass').catch(() => {})
    }
  }
}
async function queryTenantCaseSnapshotForPlatform(client: any, tenantId: string): Promise<{ casesCount: number; recentCaseCount: number }> {
  const { rows } = await client.query("SELECT current_setting('app.current_tenant', true) AS value")
  const previousTenant = String(rows?.[0]?.value || '')
  await client.query("SELECT set_config('app.current_tenant', $1, false)", [tenantId])
  try {
    const [casesR, recentCasesR] = await Promise.all([
      client.query('SELECT COUNT(*)::int AS c FROM tenant_app.cases WHERE tenant_id=$1', [tenantId]),
      client.query("SELECT COUNT(*)::int AS c FROM tenant_app.cases WHERE tenant_id=$1 AND created_at > NOW() - INTERVAL '30 days'", [tenantId]),
    ])
    return {
      casesCount: Number(casesR.rows?.[0]?.c || 0),
      recentCaseCount: Number(recentCasesR.rows?.[0]?.c || 0),
    }
  } finally {
    if (previousTenant) {
      await client.query("SELECT set_config('app.current_tenant', $1, false)", [previousTenant]).catch(() => {})
    } else {
      await client.query('RESET app.current_tenant').catch(() => {})
    }
  }
}
async function loadWorkflowTemplateMap(client: any, tenantId: string, templateIds: Array<string | null | undefined>): Promise<Map<string, any>> {
  const normalizedIds = [...new Set(templateIds.map((value) => String(value || '').trim()).filter(Boolean))]
  if (!normalizedIds.length) {
    return new Map<string, any>()
  }
  const templateMap = new Map<string, any>()
  const tenantRows = await queryOptionalRows(
    client,
    `SELECT id, template_name, procedure_type
       FROM tenant_app.workflow_templates
      WHERE tenant_id = $1 AND id = ANY($2::text[])`,
    [tenantId, normalizedIds],
  )
  for (const row of tenantRows) {
    templateMap.set(String((row as any).id), row)
  }
  const platformIds = normalizedIds.filter((id) => !templateMap.has(id))
  if (!platformIds.length) {
    return templateMap
  }
  try {
    const platformRows = await withPlatformBypass(client, async () => {
      const { rows } = await client.query(
        `SELECT id, template_name, procedure_type
           FROM platform_app.workflow_templates
          WHERE id = ANY($1::text[])`,
        [platformIds],
      )
      return rows || []
    })
    for (const row of platformRows) {
      templateMap.set(String((row as any).id), row)
    }
  } catch (err: any) {
    if (!isSchemaMissingError(err)) throw err
  }
  return templateMap
}

async function handlePlatformTenantList(url: string, res: ServerResponse) {
  const params = new URLSearchParams(url.split('?')[1] || '')
  const keyword = (params.get('keyword') || '').trim()
  const status = (params.get('status') || '').trim()

  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    const where: string[] = ['1=1']
    const vals: any[] = []
    if (keyword) {
      vals.push(`%${keyword}%`)
      where.push(`(t.id ILIKE $${vals.length} OR t.slug ILIKE $${vals.length} OR COALESCE(tt.tenant_name, t.name) ILIKE $${vals.length})`)
    }
    if (status) {
      vals.push(status)
      where.push(`t.status = $${vals.length}`)
    }
    const whereSql = `WHERE ${where.join(' AND ')}`

    const countQ =
      `SELECT COUNT(*) AS c ` +
      `FROM platform_app.tenants t ` +
      `LEFT JOIN tenant_app.tenants tt ON tt.tenant_id = t.id ` +
      `${whereSql}`
    const countR = await client.query(countQ, vals)
    const total = parseInt(countR.rows?.[0]?.c || '0')

    const dataQ =
      `SELECT t.id AS tenant_id, t.slug, COALESCE(tt.tenant_name, t.name) AS tenant_name, ` +
      `t.status, t.created_at ` +
      `FROM platform_app.tenants t ` +
      `LEFT JOIN tenant_app.tenants tt ON tt.tenant_id = t.id ` +
      `${whereSql} ORDER BY t.created_at DESC LIMIT 500`
    const r = await client.query(dataQ, vals)

    const items = await Promise.all(r.rows.map(async (row: any) => {
      const snapshot = await queryTenantCaseSnapshotForPlatform(client, String(row.tenant_id || ''))
      return {
        tenantId: row.tenant_id,
        slug: row.slug,
        tenantName: row.tenant_name,
        status: row.status,
        casesCount: snapshot.casesCount,
        createdAt: row.created_at?.toISOString ? row.created_at.toISOString() : String(row.created_at || ''),
      }
    }))
    json(res, 200, { code: 'OK', data: { items, total } })
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

async function handlePlatformTenantDetail(tenantId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows: tRows } = await client.query(
      `SELECT t.id AS tenant_id, t.slug, t.name, t.status, t.created_at, t.updated_at,
              tt.tenant_name, tt.contact_name, tt.contact_phone, tt.contact_email,
              tt.plan_code, tt.seats_limit, tt.storage_quota_mb, tt.case_quota
       FROM platform_app.tenants t
       LEFT JOIN tenant_app.tenants tt ON tt.tenant_id = t.id
       WHERE t.id = $1`, [tenantId])
    if (!tRows.length) return json(res, 404, { code: 'NOT_FOUND', message: '租户不存在' })
    const t = tRows[0]
    const caseSnapshot = await queryTenantCaseSnapshotForPlatform(client, tenantId)
    const [cluesR, evsR, docsR] = await Promise.all([
      client.query('SELECT COUNT(*) as c FROM tenant_app.asset_clues WHERE tenant_id=$1', [tenantId]),
      client.query('SELECT COUNT(*) as c FROM tenant_app.evidences WHERE tenant_id=$1', [tenantId]),
      client.query('SELECT COUNT(*) as c FROM tenant_app.documents WHERE tenant_id=$1', [tenantId]),
    ])
    json(res, 200, { code: 'OK', data: {
      tenantId: t.tenant_id, slug: t.slug, tenantName: t.tenant_name || t.name,
      status: t.status, createdAt: t.created_at?.toISOString(), updatedAt: t.updated_at?.toISOString(),
      contactName: t.contact_name, contactPhone: t.contact_phone, contactEmail: t.contact_email,
      planCode: t.plan_code, seatsLimit: t.seats_limit, storageQuotaMb: t.storage_quota_mb, caseQuota: t.case_quota,
      casesCount: caseSnapshot.casesCount, cluesCount: parseInt(cluesR.rows[0].c),
      evidencesCount: parseInt(evsR.rows[0].c), documentsCount: parseInt(docsR.rows[0].c)
    }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

async function handlePlatformTenantStatus(req: IncomingMessage, method: string, tenantId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    if (method === 'GET') {
      const { rows } = await client.query(
        `SELECT tt.status AS current_status, tt.status_reason AS reason, tt.updated_by, tt.updated_at
         FROM tenant_app.tenants tt WHERE tt.tenant_id = $1`, [tenantId])
      if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '租户不存在' })
      const r = rows[0]
      return json(res, 200, { code: 'OK', data: {
        currentStatus: r.current_status, reason: r.reason,
        updatedBy: r.updated_by, updatedAt: r.updated_at?.toISOString()
      }})
    }
    // PATCH
    const body = await parseBody(req)
    const { status, reason } = body
    if (!['ACTIVE', 'SUSPENDED', 'DISABLED'].includes(status))
      return json(res, 400, { code: 'BAD_REQUEST', message: 'status must be ACTIVE, SUSPENDED, or DISABLED' })
    await client.query('UPDATE tenant_app.tenants SET status=$1, status_reason=$2, updated_by=\'platform_admin\', updated_at=NOW() WHERE tenant_id=$3', [status, reason || null, tenantId])
    await client.query('UPDATE platform_app.tenants SET status=$1, updated_at=NOW() WHERE id=$2', [status, tenantId])
    if (status === 'SUSPENDED' || status === 'DISABLED') {
      await client.query('UPDATE tenant_app.tenant_users SET status=\'DISABLED\' WHERE tenant_id=$1', [tenantId])
    }
    json(res, 200, { code: 'OK', data: { tenantId, status, reason: reason || null, updatedBy: 'platform_admin' }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

async function handlePlatformTenantProfile(req: IncomingMessage, method: string, tenantId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    if (method === 'GET') {
      const { rows } = await client.query(
        `SELECT tt.tenant_name, tt.contact_name, tt.contact_phone, tt.contact_email,
                tt.plan_code, tt.seats_limit, tt.storage_quota_mb
         FROM tenant_app.tenants tt WHERE tt.tenant_id = $1`, [tenantId])
      if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '租户不存在' })
      const r = rows[0]
      return json(res, 200, { code: 'OK', data: {
        tenantName: r.tenant_name, contactName: r.contact_name, contactPhone: r.contact_phone,
        contactEmail: r.contact_email, planCode: r.plan_code, seatsLimit: r.seats_limit,
        storageQuotaMb: r.storage_quota_mb
      }})
    }
    // PATCH
    const body = await parseBody(req)
    const sets: string[] = [], vals: any[] = []
    let i = 1
    if (body.tenantName !== undefined) { sets.push(`tenant_name=$${i++}`); vals.push(body.tenantName) }
    if (body.contactName !== undefined) { sets.push(`contact_name=$${i++}`); vals.push(body.contactName) }
    if (body.contactPhone !== undefined) { sets.push(`contact_phone=$${i++}`); vals.push(body.contactPhone) }
    if (body.contactEmail !== undefined) { sets.push(`contact_email=$${i++}`); vals.push(body.contactEmail) }
    if (!sets.length) return json(res, 400, { code: 'BAD_REQUEST', message: 'No fields to update' })
    sets.push('updated_at=NOW()')
    vals.push(tenantId)
    await client.query(`UPDATE tenant_app.tenants SET ${sets.join(',')} WHERE tenant_id=$${i}`, vals)
    if (body.tenantName) await client.query('UPDATE platform_app.tenants SET name=$1, updated_at=NOW() WHERE id=$2', [body.tenantName, tenantId])
    json(res, 200, { code: 'OK', data: { tenantId, updated: true }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

// ── Platform Tenant: Plan / Quota / History ──
async function handlePlatformTenantPlan(req: IncomingMessage, method: string, tenantId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows } = await client.query(
      `SELECT tenant_id, status, plan_code, seats_limit, storage_quota_mb, case_quota, updated_at, updated_by
       FROM tenant_app.tenants WHERE tenant_id=$1`,
      [tenantId],
    )
    if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '租户不存在' })
    const before = rows[0]

    if (method === 'GET') {
      return json(res, 200, { code: 'OK', data: {
        tenantId,
        planCode: before.plan_code,
        seatsLimit: before.seats_limit,
        storageQuotaMb: before.storage_quota_mb,
        caseQuota: before.case_quota,
        currentStatus: before.status,
        updatedAt: before.updated_at?.toISOString?.() || null,
        updatedBy: before.updated_by || null,
        source: 'tenant_app.tenants',
      }})
    }

    const body = await parseBody(req)
    const sets: string[] = []
    const vals: any[] = []
    let i = 1

    if (body.planCode !== undefined) {
      sets.push(`plan_code=$${i++}`)
      vals.push(String(body.planCode).trim())
    }
    if (body.seatsLimit !== undefined) {
      const n = Number(body.seatsLimit)
      if (!Number.isFinite(n) || n < 0) return json(res, 400, { code: 'BAD_REQUEST', message: 'seatsLimit must be a non-negative number' })
      sets.push(`seats_limit=$${i++}`)
      vals.push(Math.floor(n))
    }
    if (body.storageQuotaMb !== undefined) {
      const n = Number(body.storageQuotaMb)
      if (!Number.isFinite(n) || n < 0) return json(res, 400, { code: 'BAD_REQUEST', message: 'storageQuotaMb must be a non-negative number' })
      sets.push(`storage_quota_mb=$${i++}`)
      vals.push(Math.floor(n))
    }
    if (body.caseQuota !== undefined) {
      const n = Number(body.caseQuota)
      if (!Number.isFinite(n) || n < 0) return json(res, 400, { code: 'BAD_REQUEST', message: 'caseQuota must be a non-negative number' })
      sets.push(`case_quota=$${i++}`)
      vals.push(Math.floor(n))
    }
    if (!sets.length) return json(res, 400, { code: 'BAD_REQUEST', message: 'No fields to update' })

    const operator = extractUserId(req) || 'platform_admin'
    sets.push(`updated_by=$${i++}`)
    vals.push(operator)
    sets.push('updated_at=NOW()')
    vals.push(tenantId)
    await client.query(`UPDATE tenant_app.tenants SET ${sets.join(', ')} WHERE tenant_id=$${i}`, vals)

    const { rows: updatedRows } = await client.query(
      `SELECT tenant_id, status, plan_code, seats_limit, storage_quota_mb, case_quota, updated_at, updated_by
       FROM tenant_app.tenants WHERE tenant_id=$1`,
      [tenantId],
    )
    const updated = updatedRows[0]

    const { rows: hTable } = await client.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema='platform_app' AND table_name='tenant_plan_history' LIMIT 1",
    )
    if (hTable.length) {
      const historyId = 'PH-' + genId(8)
      await client.query(
        `INSERT INTO platform_app.tenant_plan_history
         (id, tenant_id, changed_by, changed_at, previous_plan_code, current_plan_code,
          previous_seats_limit, current_seats_limit, previous_storage_quota_mb, current_storage_quota_mb,
          previous_case_quota, current_case_quota, reason)
         VALUES ($1,$2,$3,NOW(),$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          historyId, tenantId, operator,
          before.plan_code, updated.plan_code,
          before.seats_limit, updated.seats_limit,
          before.storage_quota_mb, updated.storage_quota_mb,
          before.case_quota, updated.case_quota,
          body.reason ? String(body.reason).trim() : null,
        ],
      )
    }

    return json(res, 200, { code: 'OK', data: {
      tenantId,
      planCode: updated.plan_code,
      seatsLimit: updated.seats_limit,
      storageQuotaMb: updated.storage_quota_mb,
      caseQuota: updated.case_quota,
      currentStatus: updated.status,
      updatedAt: updated.updated_at?.toISOString?.() || null,
      updatedBy: updated.updated_by || null,
      source: 'tenant_app.tenants',
    }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

async function handlePlatformTenantQuotaCheck(tenantId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows: tRows } = await client.query(
      `SELECT tenant_id, seats_limit, storage_quota_mb, case_quota
       FROM tenant_app.tenants WHERE tenant_id=$1`,
      [tenantId],
    )
    if (!tRows.length) return json(res, 404, { code: 'NOT_FOUND', message: '租户不存在' })
    const t = tRows[0]

    const seatsLimit = t.seats_limit ?? 10
    const storageQuotaMb = t.storage_quota_mb ?? 5120
    const caseQuota = t.case_quota ?? 100

    const [seatsR, casesR] = await Promise.all([
      client.query("SELECT COUNT(*) AS c FROM tenant_app.tenant_users WHERE tenant_id=$1 AND status='ACTIVE' AND login_name IS NOT NULL", [tenantId]),
      client.query('SELECT COUNT(*) AS c FROM tenant_app.cases WHERE tenant_id=$1', [tenantId]),
    ])

    const { rows: filesTbl } = await client.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema='tenant_app' AND table_name='files' LIMIT 1",
    )
    let storageUsedMb = 0
    let storageSource = 'tenant_app.files'
    if (filesTbl.length) {
      const { rows: storageR } = await client.query('SELECT COALESCE(SUM(file_size),0) AS bytes FROM tenant_app.files WHERE tenant_id=$1', [tenantId])
      storageUsedMb = Math.floor(Number(storageR[0]?.bytes || 0) / (1024 * 1024))
    } else {
      storageSource = 'tenant_app.files (missing, fallback=0)'
    }

    const seatsUsed = parseInt(seatsR.rows[0].c)
    const casesCount = parseInt(casesR.rows[0].c)
    const violations: any[] = []
    if (seatsUsed >= seatsLimit) {
      violations.push({ code: 'USER_SEAT_EXCEEDED', currentValue: seatsUsed, limitValue: seatsLimit, message: `Active loginable users (${seatsUsed}) have reached seats limit (${seatsLimit}).` })
    }
    if (storageUsedMb >= storageQuotaMb) {
      violations.push({ code: 'STORAGE_QUOTA_EXCEEDED', currentValue: storageUsedMb, limitValue: storageQuotaMb, message: `Storage used (${storageUsedMb} MB) has reached quota (${storageQuotaMb} MB).` })
    }
    if (casesCount >= caseQuota) {
      violations.push({ code: 'CASE_QUOTA_EXCEEDED', currentValue: casesCount, limitValue: caseQuota, message: `Cases count (${casesCount}) has reached quota (${caseQuota}).` })
    }

    return json(res, 200, { code: 'OK', data: {
      tenantId,
      seatsUsed,
      seatsLimit,
      storageUsedMb,
      storageQuotaMb,
      casesCount,
      caseQuota,
      overLimit: violations.length > 0,
      violations,
      source: {
        limits: 'tenant_app.tenants',
        storageUsed: storageSource,
      },
    }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

async function handlePlatformTenantPlanHistory(tenantId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows: tRows } = await client.query('SELECT 1 FROM tenant_app.tenants WHERE tenant_id=$1 LIMIT 1', [tenantId])
    if (!tRows.length) return json(res, 404, { code: 'NOT_FOUND', message: '租户不存在' })

    const { rows: hTable } = await client.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema='platform_app' AND table_name='tenant_plan_history' LIMIT 1",
    )
    if (!hTable.length) {
      return json(res, 200, { code: 'OK', data: { items: [], total: 0, source: 'platform_app.tenant_plan_history (missing)' } })
    }

    const { rows } = await client.query(
      `SELECT id, tenant_id, changed_by, changed_at,
              previous_plan_code, current_plan_code,
              previous_seats_limit, current_seats_limit,
              previous_storage_quota_mb, current_storage_quota_mb,
              previous_case_quota, current_case_quota, reason
       FROM platform_app.tenant_plan_history
       WHERE tenant_id=$1
       ORDER BY changed_at DESC
       LIMIT 50`,
      [tenantId],
    )

    const items = rows.map((r: any) => ({
      historyId: r.id,
      tenantId: r.tenant_id,
      changedBy: r.changed_by,
      changedAt: r.changed_at?.toISOString?.() || null,
      previousPlanCode: r.previous_plan_code,
      currentPlanCode: r.current_plan_code,
      previousSeatsLimit: r.previous_seats_limit,
      currentSeatsLimit: r.current_seats_limit,
      previousStorageQuotaMb: r.previous_storage_quota_mb,
      currentStorageQuotaMb: r.current_storage_quota_mb,
      previousCaseQuota: r.previous_case_quota,
      currentCaseQuota: r.current_case_quota,
      reason: r.reason,
    }))
    return json(res, 200, { code: 'OK', data: { items, total: items.length, source: 'platform_app.tenant_plan_history' } })
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

async function handlePlatformDashboardSummary(res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    const tCnt = await client.query("SELECT COUNT(*) AS c FROM platform_app.tenants")
    const aCnt = await client.query("SELECT COUNT(*) AS c FROM platform_app.tenants WHERE status='ACTIVE'")
    const sCnt = await client.query("SELECT COUNT(*) AS c FROM platform_app.tenants WHERE status='SUSPENDED'")
    const tkOpen = await client.query("SELECT COUNT(*) AS c FROM platform_app.support_tickets WHERE status='OPEN'")
    const tkProg = await client.query("SELECT COUNT(*) AS c FROM platform_app.support_tickets WHERE status='IN_PROGRESS'")
    const tkRes = await client.query("SELECT COUNT(*) AS c FROM platform_app.support_tickets WHERE status='RESOLVED'")
    const cCnt = await client.query("SELECT COUNT(*) AS c FROM tenant_app.cases")
    const a24 = await client.query("SELECT COUNT(*) AS c FROM tenant_app.audit_events WHERE tenant_id='PLATFORM' AND created_at > NOW() - INTERVAL '24 hours'")

    const data = {
      tenantsCount: parseInt(tCnt.rows?.[0]?.c || '0'),
      activeTenantsCount: parseInt(aCnt.rows?.[0]?.c || '0'),
      suspendedTenantsCount: parseInt(sCnt.rows?.[0]?.c || '0'),
      ticketsOpenCount: parseInt(tkOpen.rows?.[0]?.c || '0'),
      ticketsInProgressCount: parseInt(tkProg.rows?.[0]?.c || '0'),
      ticketsResolvedCount: parseInt(tkRes.rows?.[0]?.c || '0'),
      casesCount: parseInt(cCnt.rows?.[0]?.c || '0'),
      storageUsageMb: 0,
      recentAuditCount: parseInt(a24.rows?.[0]?.c || '0'),
      generatedAt: new Date().toISOString(),
    }
    json(res, 200, { code: 'OK', data })
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

async function handlePlatformAttentionTenants(res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    const r = await client.query(
      `SELECT t.id AS tenant_id, COALESCE(tt.tenant_name, t.name) AS tenant_name, t.status,
              COALESCE(tt.storage_quota_mb, 0) AS storage_quota_mb,
              COALESCE(st.open_tickets, 0) AS open_tickets
       FROM platform_app.tenants t
       LEFT JOIN tenant_app.tenants tt ON tt.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, COUNT(*) AS open_tickets
         FROM platform_app.support_tickets
         WHERE status IN ('OPEN', 'IN_PROGRESS')
         GROUP BY tenant_id
       ) st ON st.tenant_id = t.id
       ORDER BY t.created_at DESC
       LIMIT 50`,
    )

    const items = r.rows
      .map((row: any) => {
        let reasonCode = ''
        let reasonMessage = ''
        if (row.status && row.status !== 'ACTIVE') {
          reasonCode = 'SUSPENDED'
          reasonMessage = '租户状态异常，需要平台关注'
        } else if (Number(row.open_tickets || 0) > 0) {
          reasonCode = 'HIGH_TICKETS'
          reasonMessage = '存在待处理工单'
        }
        if (!reasonCode) return null
        return {
          tenantId: row.tenant_id,
          tenantName: row.tenant_name,
          status: row.status,
          reasonCode,
          reasonMessage,
          openTickets: Number(row.open_tickets || 0),
          storageUsageMb: 0,
          storageQuotaMb: Number(row.storage_quota_mb || 0),
        }
      })
      .filter(Boolean)

    json(res, 200, { code: 'OK', data: { items } })
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

async function handlePlatformRecentTickets(res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const r = await client.query(
      `SELECT st.ticket_id, st.title, st.status, st.priority, st.tenant_id,
              COALESCE(t.name, st.tenant_id) AS tenant_name,
              st.assignee_id, st.updated_at
       FROM platform_app.support_tickets st
       LEFT JOIN platform_app.tenants t ON t.id = st.tenant_id
       ORDER BY st.updated_at DESC
       LIMIT 20`,
    )

    const items = r.rows.map((row: any) => ({
      ticketId: row.ticket_id,
      title: row.title,
      status: row.status,
      priority: row.priority,
      tenantId: row.tenant_id,
      tenantName: row.tenant_name,
      assigneeId: row.assignee_id,
      assigneeName: row.assignee_id,
      updatedAt: row.updated_at?.toISOString ? row.updated_at.toISOString() : String(row.updated_at || ''),
    }))
    json(res, 200, { code: 'OK', data: { items } })
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

function buildPlatformAuditSummary(actionCode: string, actorUserId: string, targetType: string, targetId: string, reason: string) {
  const actor = actorUserId || 'unknown'
  const target = targetId ? `${targetType || 'TARGET'}:${targetId}` : (targetType || '')
  if (reason) return reason
  switch (actionCode) {
    case 'PLATFORM_HEALTH_VIEW': return `${actor} 查看平台健康概览`
    case 'PLATFORM_TENANT_LIST_VIEW': return `${actor} 查看租户列表`
    case 'PLATFORM_TENANT_DETAIL_VIEW': return `${actor} 查看租户详情 ${target}`
    case 'PLATFORM_AUDIT_VIEW': return `${actor} 查看审计台账`
    case 'PLATFORM_AUDIT_LIST_VIEW': return `${actor} 查看审计列表`
    case 'PLATFORM_AUDIT_DETAIL_VIEW': return `${actor} 查看审计详情 ${target}`
    default: return `${actor} ${actionCode || 'UNKNOWN_ACTION'} ${target}`.trim()
  }
}

async function handlePlatformAuditList(url: string, res: ServerResponse) {
  const params = new URLSearchParams(url.split('?')[1] || '')
  const actionCode = (params.get('actionCode') || '').trim()
  const operatorId = (params.get('operatorId') || '').trim()
  const resultCode = (params.get('resultCode') || '').trim()
  const from = (params.get('from') || '').trim()
  const to = (params.get('to') || '').trim()
  const page = Math.max(1, parseInt(params.get('page') || '1'))
  const size = Math.min(100, Math.max(1, parseInt(params.get('size') || '20')))
  const offset = (page - 1) * size

  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const where: string[] = [
      "tenant_id = 'PLATFORM'",
      "action_code NOT IN ('PLATFORM_AUDIT_LIST_VIEW', 'PLATFORM_AUDIT_DETAIL_VIEW')",
    ]
    const vals: any[] = []
    if (actionCode) { vals.push(actionCode); where.push(`action_code = $${vals.length}`) }
    if (operatorId) { vals.push(operatorId); where.push(`actor_user_id = $${vals.length}`) }
    if (resultCode) { vals.push(resultCode); where.push(`result_code = $${vals.length}`) }
    if (from) { vals.push(from); where.push(`created_at >= $${vals.length}::timestamptz`) }
    if (to) { vals.push(to); where.push(`created_at <= $${vals.length}::timestamptz`) }

    const whereSql = `WHERE ${where.join(' AND ')}`
    const countQ = `SELECT COUNT(*) AS c FROM tenant_app.audit_events ${whereSql}`
    const countR = await client.query(countQ, vals)
    const total = parseInt(countR.rows?.[0]?.c || '0')

    const dataVals = [...vals, size, offset]
    const dataQ =
      `SELECT id, action_code, target_type, target_id, actor_user_id, actor_role_code, ` +
      `result_code, reason, request_id, extra_json, created_at ` +
      `FROM tenant_app.audit_events ${whereSql} ` +
      `ORDER BY created_at DESC LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`
    const r = await client.query(dataQ, dataVals)

    const items = r.rows.map((row: any) => ({
      auditId: row.id,
      actionCode: row.action_code,
      targetType: row.target_type,
      targetId: row.target_id,
      operatorId: row.actor_user_id,
      operatorRole: row.actor_role_code,
      resultCode: row.result_code,
      requestId: row.request_id,
      createdAt: row.created_at?.toISOString ? row.created_at.toISOString() : String(row.created_at || ''),
      summary: buildPlatformAuditSummary(row.action_code, row.actor_user_id, row.target_type, row.target_id, row.reason),
    }))

    json(res, 200, { code: 'OK', data: { items, total, page, size } })
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

async function handlePlatformAuditDetail(auditId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const r = await client.query(
      `SELECT id, action_code, target_type, target_id, actor_user_id, actor_role_code, ` +
      `result_code, reason, request_id, extra_json, created_at ` +
      `FROM tenant_app.audit_events WHERE tenant_id='PLATFORM' AND id=$1 LIMIT 1`,
      [auditId],
    )
    if (!r.rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '审计记录不存在' })

    const row = r.rows[0]
    const detailJson = typeof row.extra_json === 'string'
      ? row.extra_json
      : JSON.stringify(row.extra_json ?? {}, null, 2)
    const detail = {
      auditId: row.id,
      actionCode: row.action_code,
      targetType: row.target_type,
      targetId: row.target_id,
      operatorId: row.actor_user_id,
      operatorRole: row.actor_role_code,
      resultCode: row.result_code,
      requestId: row.request_id,
      detailJson,
      createdAt: row.created_at?.toISOString ? row.created_at.toISOString() : String(row.created_at || ''),
      summary: buildPlatformAuditSummary(row.action_code, row.actor_user_id, row.target_type, row.target_id, row.reason),
    }
    json(res, 200, { code: 'OK', data: detail })
  } catch (err: any) {
    handleApiError(res, err)
  } finally {
    client.release()
  }
}

// ── Platform Tenant: Usage Summary ──
async function handlePlatformTenantUsageSummary(tenantId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows: tenantRows } = await client.query('SELECT 1 FROM tenant_app.tenants WHERE tenant_id=$1 LIMIT 1', [tenantId])
    if (!tenantRows.length) return json(res, 404, { code: 'NOT_FOUND', message: '租户不存在' })
    const caseSnapshot = await queryTenantCaseSnapshotForPlatform(client, tenantId)
    const [cluesR, evsR, docsR, usersR, tenantR] = await Promise.all([
      client.query('SELECT COUNT(*) as c FROM tenant_app.asset_clues WHERE tenant_id=$1', [tenantId]),
      client.query('SELECT COUNT(*) as c FROM tenant_app.evidences WHERE tenant_id=$1', [tenantId]),
      client.query('SELECT COUNT(*) as c FROM tenant_app.documents WHERE tenant_id=$1', [tenantId]),
      client.query("SELECT COUNT(*) as c FROM tenant_app.tenant_users WHERE tenant_id=$1 AND status='ACTIVE'", [tenantId]),
      client.query('SELECT seats_limit, storage_quota_mb FROM tenant_app.tenants WHERE tenant_id=$1', [tenantId]),
    ])
    const t = tenantR.rows[0] || {}
    const { rows: actRows } = await client.query(
      'SELECT MAX(created_at) as last_at FROM tenant_app.audit_events WHERE tenant_id=$1', [tenantId])
    json(res, 200, { code: 'OK', data: {
      casesCount: caseSnapshot.casesCount, cluesCount: parseInt(cluesR.rows[0].c),
      evidencesCount: parseInt(evsR.rows[0].c), documentsCount: parseInt(docsR.rows[0].c),
      seatsUsed: parseInt(usersR.rows[0].c), seatsLimit: t.seats_limit || 5,
      storageUsedMb: 0, storageQuotaMb: t.storage_quota_mb || 1024,
      lastActivityAt: actRows[0]?.last_at?.toISOString() || null
    }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

// ── Platform Tenant: Activity Summary ──
async function handlePlatformTenantActivitySummary(tenantId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows: tenantRows } = await client.query('SELECT 1 FROM tenant_app.tenants WHERE tenant_id=$1 LIMIT 1', [tenantId])
    if (!tenantRows.length) return json(res, 404, { code: 'NOT_FOUND', message: '租户不存在' })
    const caseSnapshot = await queryTenantCaseSnapshotForPlatform(client, tenantId)
    const [recentAudit, lastAct, highlights] = await Promise.all([
      client.query("SELECT COUNT(*) as c FROM tenant_app.audit_events WHERE tenant_id=$1 AND created_at > NOW() - INTERVAL '7 days'", [tenantId]),
      client.query('SELECT MAX(created_at) as last_at FROM tenant_app.audit_events WHERE tenant_id=$1', [tenantId]),
      client.query('SELECT action_code, actor_user_id AS actor, target_type, target_id, created_at FROM tenant_app.audit_events WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 10', [tenantId]),
    ])
    json(res, 200, { code: 'OK', data: {
      recentCaseCount: caseSnapshot.recentCaseCount,
      recentAuditCount: parseInt(recentAudit.rows[0].c),
      lastActivityAt: lastAct.rows[0]?.last_at?.toISOString() || null,
      highlights: highlights.rows.map((r: any) => ({
        actionCode: r.action_code, actor: r.actor, targetType: r.target_type,
        targetId: r.target_id, createdAt: r.created_at?.toISOString()
      }))
    }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

// ── Platform Tenant: Support Notes ──
async function handlePlatformTenantSupportNotes(req: IncomingMessage, method: string, tenantId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    if (method === 'GET') {
      const { rows } = await client.query(
        'SELECT id AS note_id, tenant_id, category, content, created_by, created_at FROM platform_app.support_notes WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 100',
        [tenantId])
      return json(res, 200, { code: 'OK', data: {
        items: rows.map((r: any) => ({ noteId: r.note_id, tenantId: r.tenant_id, category: r.category,
          content: r.content, createdBy: r.created_by, createdAt: r.created_at?.toISOString() }))
      }})
    }
    // POST
    const body = await parseBody(req)
    if (!body.content?.trim()) return json(res, 400, { code: 'BAD_REQUEST', message: 'content is required' })
    const id = 'SN-' + genId(10)
    await client.query(
      'INSERT INTO platform_app.support_notes (id, tenant_id, category, content, created_by) VALUES ($1,$2,$3,$4,$5)',
      [id, tenantId, body.category || 'GENERAL', body.content.trim(), 'platform_admin'])
    json(res, 200, { code: 'OK', data: { noteId: id, tenantId, category: body.category || 'GENERAL', content: body.content.trim() }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

// ── Platform Admins CRUD ──
async function handlePlatformAdminList(res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows } = await client.query(
      `SELECT pu.id, pu.username, pu.login_name, pu.status, pu.created_at,
              COALESCE(pr.role_code, 'platform_admin') AS role_code,
              COALESCE(pr.role_name, '超级管理员') AS role_name
       FROM platform_app.platform_users pu
       LEFT JOIN platform_app.platform_roles pr ON pr.id = pu.role_id
       ORDER BY pu.created_at ASC`)
    json(res, 200, { code: 'OK', data: rows.map((r: any) => ({
      id: r.id, username: r.username, email: null,
      roleCode: r.role_code, roleName: r.role_name,
      status: r.status || 'ACTIVE',
      lastLoginAt: null,
      createdAt: r.created_at?.toISOString() || null
    }))})
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

async function handlePlatformAdminCreate(req: IncomingMessage, res: ServerResponse) {
  const body = await parseBody(req)
  const { username, password: pwd, email, roleId } = body
  if (!username?.trim() || !pwd?.trim()) return json(res, 400, { code: 'BAD_REQUEST', message: '用户名和密码不能为空' })
  if (pwd.trim().length < 6) return json(res, 400, { code: 'BAD_REQUEST', message: '密码至少6位' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows: dup } = await client.query('SELECT id FROM platform_app.platform_users WHERE username = $1', [username.trim()])
    if (dup.length) { await client.query('ROLLBACK'); return json(res, 400, { code: 'BAD_REQUEST', message: `用户名 "${username}" 已存在` }) }
    const id = 'PU-' + genId(6)
    const hash = bcrypt.hashSync(pwd.trim(), 10)
    const rid = roleId || 'PROLE-001'
    await client.query(
      `INSERT INTO platform_app.platform_users (id, user_id, username, login_name, password_hash, role_id, status, created_at)
       VALUES ($1, $1, $2, $2, $3, $4, 'ACTIVE', NOW())`,
      [id, username.trim(), hash, rid])
    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: { id, username: username.trim(), email: email?.trim() || null } })
  } catch (err: any) {
    try { await client.query('ROLLBACK') } catch {}
    handleApiError(res, err)
  } finally { client.release() }
}

async function handlePlatformAdminStatusUpdate(adminId: string, req: IncomingMessage, res: ServerResponse) {
  const body = await parseBody(req)
  const status = (body.status || '').trim()
  if (!['ACTIVE', 'DISABLED'].includes(status)) return json(res, 400, { code: 'BAD_REQUEST', message: 'status must be ACTIVE or DISABLED' })
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rowCount } = await client.query('UPDATE platform_app.platform_users SET status=$1 WHERE id=$2', [status, adminId])
    if (!rowCount) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
    json(res, 200, { code: 'OK', data: { id: adminId, status } })
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

async function handlePlatformAdminResetPassword(adminId: string, req: IncomingMessage, res: ServerResponse) {
  const body = await parseBody(req)
  const newPassword = (body.newPassword || '').trim()
  if (!newPassword || newPassword.length < 6) return json(res, 400, { code: 'BAD_REQUEST', message: '密码至少6位' })
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const hash = bcrypt.hashSync(newPassword, 10)
    const { rowCount } = await client.query('UPDATE platform_app.platform_users SET password_hash=$1, password_changed_at=NOW() WHERE id=$2', [hash, adminId])
    if (!rowCount) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
    json(res, 200, { code: 'OK', data: { id: adminId, message: '密码已重置' } })
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

async function handlePlatformAdminEmailUpdate(adminId: string, req: IncomingMessage, res: ServerResponse) {
  const body = await parseBody(req)
  const email = (body.email || '').trim()
  if (!email) return json(res, 400, { code: 'BAD_REQUEST', message: '邮箱不能为空' })
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rowCount } = await client.query('UPDATE platform_app.platform_users SET login_name=$1 WHERE id=$2', [email, adminId])
    if (!rowCount) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
    json(res, 200, { code: 'OK', data: { id: adminId, email } })
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

// ── Platform Login Logs ──
async function handlePlatformLoginLogs(url: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    // Check if login_logs table exists
    const { rows: tblCheck } = await client.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema='platform_app' AND table_name='login_logs' LIMIT 1")
    if (!tblCheck.length) return json(res, 500, { code: 'CONFIG_ERROR', message: 'platform_app.login_logs 表不存在，请先执行迁移后再查询' })
    const params = new URLSearchParams(url.split('?')[1] || '')
    const pageNo = parseInt(params.get('pageNo') || '1')
    const pageSize = Math.min(parseInt(params.get('pageSize') || '50'), 100)
    const userType = params.get('userType') || ''
    const username = params.get('username') || ''
    const result = params.get('result') || ''
    let where = 'WHERE 1=1'
    const vals: any[] = []
    let idx = 1
    if (userType) { where += ` AND entry_type = $${idx}`; vals.push(userType); idx++ }
    if (username) { where += ` AND username ILIKE $${idx}`; vals.push(`%${username}%`); idx++ }
    if (result) { where += ` AND result = $${idx}`; vals.push(result); idx++ }
    const { rows: cntRows } = await client.query(`SELECT COUNT(*) FROM platform_app.login_logs ${where}`, vals)
    const total = parseInt(cntRows[0].count)
    vals.push(pageSize, (pageNo - 1) * pageSize)
    const { rows } = await client.query(
      `SELECT * FROM platform_app.login_logs ${where} ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`, vals)
    json(res, 200, { code: 'OK', data: {
      pageNo, pageSize, total,
      items: rows.map((r: any) => ({
        id: r.id, userType: r.entry_type, userId: r.user_id, username: r.username,
        loginMethod: r.login_method, ipAddress: r.ip_address, result: r.result,
        userAgent: r.user_agent,
        failReason: r.fail_reason, tenantId: r.tenant_id, tenantName: r.tenant_name,
        createdAt: r.created_at?.toISOString()
      }))
    }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

// ── Platform Tickets CRUD ──
async function handlePlatformTicketList(url: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const params = new URLSearchParams(url.split('?')[1] || '')
    const tenantId = params.get('tenantId') || ''
    const status = params.get('status') || ''
    const category = params.get('category') || ''
    const keyword = params.get('keyword') || ''
    const pageNo = parseInt(params.get('page') || params.get('pageNo') || '1')
    const pageSize = Math.min(parseInt(params.get('size') || params.get('pageSize') || '20'), 100)
    let where = 'WHERE 1=1'
    const vals: any[] = []
    let idx = 1
    if (tenantId) { where += ` AND st.tenant_id = $${idx}`; vals.push(tenantId); idx++ }
    if (status) { where += ` AND st.status = $${idx}`; vals.push(status); idx++ }
    if (category) { where += ` AND st.category = $${idx}`; vals.push(category); idx++ }
    if (keyword) { where += ` AND (st.title ILIKE $${idx} OR st.content ILIKE $${idx})`; vals.push(`%${keyword}%`); idx++ }
    const { rows: cntRows } = await client.query(`SELECT COUNT(*) FROM platform_app.support_tickets st ${where}`, vals)
    const total = parseInt(cntRows[0].count)
    vals.push(pageSize, (pageNo - 1) * pageSize)
    const { rows } = await client.query(
      `SELECT st.*, COALESCE(tt.tenant_name, pt.name) AS tenant_name
       FROM platform_app.support_tickets st
       LEFT JOIN platform_app.tenants pt ON pt.id = st.tenant_id
       LEFT JOIN tenant_app.tenants tt ON tt.tenant_id = st.tenant_id
       ${where} ORDER BY st.created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`, vals)
    json(res, 200, { code: 'OK', data: {
      items: rows.map((r: any) => ({
        ticketId: r.ticket_id, tenantId: r.tenant_id, tenantName: r.tenant_name,
        title: r.title, category: r.category, content: r.content,
        status: r.status, priority: r.priority, assigneeId: r.assignee_id,
        latestNote: r.latest_note, createdBy: r.created_by,
        createdAt: r.created_at?.toISOString(), updatedAt: r.updated_at?.toISOString()
      })), total, pageNo, pageSize
    }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

async function handlePlatformTicketCreate(req: IncomingMessage, res: ServerResponse) {
  const body = await parseBody(req)
  if (!body.title?.trim()) return json(res, 400, { code: 'BAD_REQUEST', message: 'title is required' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const ticketId = 'TK-' + genId(8)
    await client.query(
      `INSERT INTO platform_app.support_tickets (ticket_id, tenant_id, title, category, content, status, priority, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'OPEN', $6, 'platform_admin', NOW(), NOW())`,
      [ticketId, body.tenantId || null, body.title.trim(), body.category || 'GENERAL',
       body.content?.trim() || '', body.priority || 'MEDIUM'])
    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: { ticketId, title: body.title.trim(), status: 'OPEN' } })
  } catch (err: any) {
    try { await client.query('ROLLBACK') } catch {}
    handleApiError(res, err)
  } finally { client.release() }
}

async function handlePlatformTicketDetail(ticketId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows } = await client.query(
      `SELECT st.*, COALESCE(tt.tenant_name, pt.name) AS tenant_name
       FROM platform_app.support_tickets st
       LEFT JOIN platform_app.tenants pt ON pt.id = st.tenant_id
       LEFT JOIN tenant_app.tenants tt ON tt.tenant_id = st.tenant_id
       WHERE st.ticket_id = $1`, [ticketId])
    if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '工单不存在' })
    const r = rows[0]
    json(res, 200, { code: 'OK', data: {
      ticketId: r.ticket_id, tenantId: r.tenant_id, tenantName: r.tenant_name,
      title: r.title, category: r.category, content: r.content,
      status: r.status, priority: r.priority, assigneeId: r.assignee_id,
      latestNote: r.latest_note, createdBy: r.created_by,
      createdAt: r.created_at?.toISOString(), updatedAt: r.updated_at?.toISOString()
    }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

async function handlePlatformTicketUpdate(ticketId: string, req: IncomingMessage, res: ServerResponse) {
  const body = await parseBody(req)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    // Get current state
    const { rows: cur } = await client.query('SELECT status, assignee_id FROM platform_app.support_tickets WHERE ticket_id=$1', [ticketId])
    if (!cur.length) { await client.query('ROLLBACK'); return json(res, 404, { code: 'NOT_FOUND', message: '工单不存在' }) }
    const sets: string[] = ['updated_at=NOW()']
    const vals: any[] = []
    let idx = 1
    if (body.status) { sets.push(`status=$${idx}`); vals.push(body.status); idx++ }
    if (body.assigneeId !== undefined) { sets.push(`assignee_id=$${idx}`); vals.push(body.assigneeId || null); idx++ }
    if (body.priority) { sets.push(`priority=$${idx}`); vals.push(body.priority); idx++ }
    if (body.latestNote) { sets.push(`latest_note=$${idx}`); vals.push(body.latestNote); idx++ }
    vals.push(ticketId)
    await client.query(`UPDATE platform_app.support_tickets SET ${sets.join(',')} WHERE ticket_id=$${idx}`, vals)
    // Insert update record
    if (body.status || body.assigneeId !== undefined) {
      const updateId = 'TU-' + genId(8)
      await client.query(
        `INSERT INTO platform_app.support_ticket_updates (update_id, ticket_id, action_type, previous_status, current_status, previous_assignee_id, current_assignee_id, note, operator_id, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'platform_admin',NOW())`,
        [updateId, ticketId, body.status ? 'STATUS_CHANGE' : 'ASSIGN',
         cur[0].status, body.status || cur[0].status,
         cur[0].assignee_id, body.assigneeId !== undefined ? (body.assigneeId || null) : cur[0].assignee_id,
         body.latestNote || null])
    }
    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: { ticketId, updated: true } })
  } catch (err: any) {
    try { await client.query('ROLLBACK') } catch {}
    handleApiError(res, err)
  } finally { client.release() }
}

async function handlePlatformTicketUpdates(ticketId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows } = await client.query(
      'SELECT * FROM platform_app.support_ticket_updates WHERE ticket_id=$1 ORDER BY created_at DESC', [ticketId])
    json(res, 200, { code: 'OK', data: {
      items: rows.map((r: any) => ({
        updateId: r.update_id, ticketId: r.ticket_id, actionType: r.action_type,
        previousStatus: r.previous_status, currentStatus: r.current_status,
        previousAssigneeId: r.previous_assignee_id, currentAssigneeId: r.current_assignee_id,
        note: r.note, operatorId: r.operator_id, createdAt: r.created_at?.toISOString()
      }))
    }})
  } catch (err: any) {
    handleApiError(res, err)
  } finally { client.release() }
}

async function handlePlatformTicketCreateUpdate(ticketId: string, req: IncomingMessage, res: ServerResponse) {
  const body = await parseBody(req)
  if (!body.note?.trim()) return json(res, 400, { code: 'BAD_REQUEST', message: 'note is required' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows: cur } = await client.query('SELECT status, assignee_id FROM platform_app.support_tickets WHERE ticket_id=$1', [ticketId])
    if (!cur.length) { await client.query('ROLLBACK'); return json(res, 404, { code: 'NOT_FOUND', message: '工单不存在' }) }
    const updateId = 'TU-' + genId(8)
    await client.query(
      `INSERT INTO platform_app.support_ticket_updates (update_id, ticket_id, action_type, previous_status, current_status, note, operator_id, created_at)
       VALUES ($1,$2,'NOTE',$3,$3,$4,'platform_admin',NOW())`,
      [updateId, ticketId, cur[0].status, body.note.trim()])
    await client.query('UPDATE platform_app.support_tickets SET latest_note=$1, updated_at=NOW() WHERE ticket_id=$2', [body.note.trim(), ticketId])
    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: { updateId, ticketId, note: body.note.trim() } })
  } catch (err: any) {
    try { await client.query('ROLLBACK') } catch {}
    handleApiError(res, err)
  } finally { client.release() }
}

async function handleCheckTenant(url: string, res: ServerResponse) {
  const slugMatch = url.match(/[?&]slug=([^&]+)/)
  const qMatch = url.match(/[?&]q=([^&]+)/)
  let client: any = null
  try {
    client = await pool.connect()
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    if (slugMatch) {
      // Exact match
      const slug = decodeURIComponent(slugMatch[1])
      const { rows } = await client.query('SELECT name FROM platform_app.tenants WHERE slug=$1 AND status=$2', [slug, 'ACTIVE'])
      if (rows.length) json(res, 200, { exists: true, tenantName: rows[0].name, slug })
      else json(res, 200, { exists: false })
    } else if (qMatch) {
      // Fuzzy search
      const q = decodeURIComponent(qMatch[1]).trim()
      if (q.length < 1) return json(res, 200, { results: [] })
      const pattern = `%${q}%`
      const { rows } = await client.query("SELECT slug, name FROM platform_app.tenants WHERE status='ACTIVE' AND (slug ILIKE $1 OR name ILIKE $1) ORDER BY name LIMIT 10", [pattern])
      json(res, 200, { results: rows.map((r: any) => ({ slug: r.slug, name: r.name })) })
    } else {
      json(res, 400, { exists: false, message: 'slug or q parameter required' })
    }
  } catch (err: any) {
    if (isDbOfflineError(err)) {
      const slug = slugMatch ? decodeURIComponent(slugMatch[1]) : ''
      const q = qMatch ? decodeURIComponent(qMatch[1]).trim() : ''
      if (slugMatch) {
        if (isDevPreviewSlug(slug)) return json(res, 200, { exists: true, tenantName: DEV_PREVIEW_TENANT.name, slug: DEV_PREVIEW_TENANT.slug })
        return json(res, 200, { exists: false })
      }
      if (qMatch) {
        const results = q.length < 1
          ? []
          : [DEV_PREVIEW_TENANT]
              .filter((item) => item.slug.includes(q) || item.name.includes(q))
              .map((item) => ({ slug: item.slug, name: item.name }))
        return json(res, 200, { results })
      }
    }
    json(res, 500, { exists: false, message: err.message })
  }
  finally { client?.release?.() }
}

async function handleTrialApply(req: IncomingMessage, res: ServerResponse) {
  const body = await parseBody(req)
  const { tenantName, slug, contactName, phone } = body
  if (!tenantName?.trim() || !slug?.trim() || !contactName?.trim() || !phone?.trim())
    return json(res, 400, { code: 'BAD_REQUEST', message: '请填写所有必填项' })
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(slug.trim()))
    return json(res, 400, { code: 'BAD_REQUEST', message: '团队代号格式无效' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")
    const { rows: ex } = await client.query('SELECT COUNT(*) FROM platform_app.tenants WHERE slug=$1', [slug.trim()])
    if (parseInt(ex[0].count) > 0) { await client.query('ROLLBACK'); return json(res, 409, { code: 'CONFLICT', message: `团队代号 '${slug}' 已被使用` }) }
    const tid = 'T-' + genId(6)
    const adminPwd = genPwd(8)
    const adminHash = bcrypt.hashSync(adminPwd, 10)
    const adminLogin = contactName.trim()
    const uid = `U-${tid}-001`
    await client.query("INSERT INTO platform_app.tenants (id,slug,name,status,plan_code) VALUES ($1,$2,$3,'ACTIVE','FREE')", [tid, slug.trim(), tenantName.trim()])
    await client.query("INSERT INTO tenant_app.tenants (tenant_id,tenant_name,status,plan_code,seats_limit,storage_quota_mb) VALUES ($1,$2,'ACTIVE','FREE',5,1024)", [tid, tenantName.trim()])
    await client.query("INSERT INTO tenant_app.tenant_users (id,tenant_id,user_id,display_name,login_name,password_hash,role_code,status) VALUES ($1,$2,$3,$4,$5,$6,'TEAM_LEAD','ACTIVE')", [uid, tid, uid, contactName.trim(), adminLogin, adminHash])
    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: {
      tenantId: tid,
      slug: slug.trim(),
      tenantName: tenantName.trim(),
      adminLoginName: adminLogin,
      credentialDisclosed: false,
      message: '团队已创建，管理员账号需通过安全重置流程激活',
    } })
  } catch (err: any) { await client.query('ROLLBACK').catch(() => {}); handleApiError(res, err) }
  finally { client.release() }
}

async function handleGetRolePermissions(req: IncomingMessage, tenantId: string, res: ServerResponse) {
  const client = await pool.connect()
  try {
    await setTenantContext(client, req)
    let { rows: roleRows } = await client.query(
      "SELECT id, role_code, role_name FROM tenant_app.roles WHERE tenant_id=$1 ORDER BY role_code",
      [tenantId]
    )
    // Auto-seed default roles if none exist
    if (!roleRows.length) {
      await client.query('BEGIN')
      const defaults = [
        { code: 'team_lead', name: '团队主管', perms: [
          'case.view.all','case.view.own','case.detail.view','case.create','case.edit','case.intake.approve','case.close','case.archive','case.member.manage',
          'clue.view','clue.create','clue.update','clue.verify',
          'graph.view','graph.expand','graph.edit',
          'evidence.view','evidence.register','evidence.download','evidence.certify','evidence.delete',
          'track.view','track.create',
          'task.view.all','task.view.own','task.create','task.assign','task.complete',
          'fund.summary.view','fund.transaction.view','fund.transaction.create','fund.allocation.propose','fund.allocation.approve','fund.allocation.execute',
          'doc.view','doc.create','doc.edit','doc.review','doc.finalize','doc.delete',
          'collab.note.view','collab.note.create','collab.court.manage',
          'data.sensitive.view','data.restricted.view',
          'timeline.view','timeline.sensitive',
          'user.view','user.create','user.update','user.reset_password','role.manage','audit.view',
        ]},
        { code: 'lead_lawyer', name: '主办律师', perms: [
          'case.view.own','case.detail.view','case.create','case.edit','case.close','case.archive','case.member.manage',
          'clue.view','clue.create','clue.update','clue.verify',
          'graph.view','graph.expand','graph.edit',
          'evidence.view','evidence.register','evidence.download','evidence.certify',
          'track.view','track.create',
          'task.view.all','task.view.own','task.create','task.assign','task.complete',
          'fund.summary.view','fund.transaction.view','fund.allocation.propose',
          'doc.view','doc.create','doc.edit','doc.review','doc.finalize',
          'collab.note.view','collab.note.create','collab.court.manage',
          'data.sensitive.view',
          'timeline.view','timeline.sensitive',
          'audit.view',
        ]},
        { code: 'associate_lawyer', name: '执行律师', perms: [
          'case.view.own','case.detail.view',
          'clue.view','clue.create','clue.update',
          'graph.view','graph.expand',
          'evidence.view','evidence.register','evidence.download',
          'track.view','track.create',
          'task.view.own','task.create','task.complete',
          'doc.view','doc.create','doc.edit',
          'collab.note.view','collab.note.create',
          'data.sensitive.view',
          'timeline.view',
        ]},
        { code: 'paralegal', name: '律师助理', perms: [
          'case.view.own','case.detail.view',
          'clue.view','clue.create',
          'graph.view',
          'evidence.view','evidence.register',
          'track.view',
          'task.view.own','task.complete',
          'doc.view','doc.create',
          'collab.note.view',
          'timeline.view',
          'fund.summary.view',
        ]},
        { code: 'finance_officer', name: '财务专员', perms: [
          'case.view.own','case.detail.view',
          'fund.summary.view','fund.transaction.view','fund.transaction.create','fund.allocation.execute',
          'doc.view',
          'task.view.own','task.complete',
          'timeline.view',
        ]},
        { code: 'client_viewer', name: '客户查看', perms: [
          'case.view.own','case.detail.view',
          'fund.summary.view',
          'timeline.view',
        ]},
      ]
      for (const d of defaults) {
        const rid = 'ROLE-' + genId(8)
        await client.query("INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING", [rid, tenantId, d.code, d.name])
        for (const p of d.perms) {
          const pid = 'RP-' + genId(8)
          await client.query("INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [pid, rid, p])
        }
      }
      // Also map the admin user to team_lead role
      const { rows: adminRows } = await client.query(
        "SELECT user_id FROM tenant_app.tenant_users WHERE tenant_id=$1 AND role_code IN ('team_admin','TEAM_LEAD','team_lead') LIMIT 1", [tenantId]
      )
      if (adminRows.length) {
        const { rows: newRole } = await client.query("SELECT id FROM tenant_app.roles WHERE tenant_id=$1 AND role_code='team_lead'", [tenantId])
        if (newRole.length) {
          const urid = 'UR-' + genId(8)
          await client.query("INSERT INTO tenant_app.user_roles (id,tenant_id,user_id,role_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING", [urid, tenantId, adminRows[0].user_id, newRole[0].id])
        }
      }
      await client.query('COMMIT')
      // Re-query
      const q = await client.query("SELECT id, role_code, role_name FROM tenant_app.roles WHERE tenant_id=$1 ORDER BY role_code", [tenantId])
      roleRows = q.rows
    }
    const result = []
    for (const r of roleRows) {
      const { rows: permRows } = await client.query(
        "SELECT permission_code FROM tenant_app.role_permissions WHERE role_id=$1",
        [r.id]
      )
      result.push({
        id: r.id,
        roleCode: r.role_code,
        roleName: r.role_name,
        permissions: permRows.map((p: any) => p.permission_code),
      })
    }
    json(res, 200, { code: 'OK', data: result })
  } catch (err: any) { await client.query('ROLLBACK').catch(() => {}); handleApiError(res, err) }
  finally { client.release() }
}

async function handleUpdateRolePermissions(req: IncomingMessage, roleId: string, res: ServerResponse) {
  const body = await parseBody(req)
  const perms: string[] = (body as any).permissions || []
  const tenantId = extractTenantId(req)
  if (!tenantId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await setTenantContext(client, req)
    // Verify role exists
    const { rows: r } = await client.query("SELECT id FROM tenant_app.roles WHERE id=$1 AND tenant_id=$2", [roleId, tenantId])
    if (!r.length) { await client.query('ROLLBACK'); return json(res, 404, { code: 'NOT_FOUND', message: '角色不存在' }) }
    // Delete existing permissions
    await client.query("DELETE FROM tenant_app.role_permissions WHERE role_id=$1", [roleId])
    // Insert new permissions
    for (const perm of perms) {
      const pid = 'RP-' + genId(8)
      await client.query("INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES ($1, $2, $3)", [pid, roleId, perm])
    }
    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: { roleId, permissionCount: perms.length } })
  } catch (err: any) { await client.query('ROLLBACK').catch(() => {}); handleApiError(res, err) }
  finally { client.release() }
}

async function handleGetMyPermissions(req: IncomingMessage, tenantId: string, userId: string, res: ServerResponse) {
  let client: any = null
  try {
    client = await pool.connect()
    await setTenantContext(client, req)
    // Get user's role_code
    const { rows: uRows } = await client.query(
      "SELECT role_code FROM tenant_app.tenant_users WHERE tenant_id=$1 AND user_id=$2", [tenantId, userId]
    )
    if (!uRows.length) return json(res, 200, { code: 'OK', data: { permissions: [] } })
    const roleCode = uRows[0].role_code
    // Get role_id
    const { rows: rRows } = await client.query(
      "SELECT id FROM tenant_app.roles WHERE tenant_id=$1 AND role_code=$2", [tenantId, roleCode]
    )
    if (!rRows.length) return json(res, 200, { code: 'OK', data: { permissions: [], roleCode } })
    // Get role permissions
    const { rows: pRows } = await client.query(
      "SELECT permission_code FROM tenant_app.role_permissions WHERE role_id=$1", [rRows[0].id]
    )
    const rolePerms = new Set(pRows.map((p: any) => p.permission_code))
    // Merge user-level overrides
    let overrides: any[] = []
    try {
      const result = await client.query(
        "SELECT permission_code, override_type FROM tenant_app.user_permission_overrides WHERE tenant_id=$1 AND user_id=$2",
        [tenantId, userId]
      )
      overrides = result.rows
    } catch (err: any) {
      if (!isMissingRelationError(err, 'tenant_app.user_permission_overrides')) throw err
    }
    for (const o of overrides) {
      if (o.override_type === 'GRANT') rolePerms.add(o.permission_code)
      if (o.override_type === 'DENY') rolePerms.delete(o.permission_code)
    }
    json(res, 200, { code: 'OK', data: { permissions: Array.from(rolePerms), roleCode } })
  } catch (err: any) {
    if (isDbOfflineError(err) && tenantId === DEV_PREVIEW_TENANT.tenantId) {
      const payload = extractJwtPayload(req)
      return json(res, 200, { code: 'OK', data: { permissions: getPreviewPermissions(payload?.role_code), roleCode: payload?.role_code || 'team_lead' } })
    }
    handleApiError(res, err)
  }
  finally { client?.release?.() }
}

// ── User Permission Overrides: GET ──
async function handleGetUserPermOverrides(req: IncomingMessage, userId: string, res: ServerResponse) {
  const tenantId = extractTenantId(req)
  if (!tenantId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
  const client = await pool.connect()
  try {
    await setTenantContext(client, req)
    // Get user + role
    const { rows: uRows } = await client.query(
      "SELECT role_code FROM tenant_app.tenant_users WHERE tenant_id=$1 AND user_id=$2", [tenantId, userId]
    )
    if (!uRows.length) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
    const roleCode = uRows[0].role_code
    // Role permissions
    const { rows: rRows } = await client.query(
      "SELECT id FROM tenant_app.roles WHERE tenant_id=$1 AND role_code=$2", [tenantId, roleCode]
    )
    let rolePermissions: string[] = []
    if (rRows.length) {
      const { rows: pRows } = await client.query(
        "SELECT permission_code FROM tenant_app.role_permissions WHERE role_id=$1", [rRows[0].id]
      )
      rolePermissions = pRows.map((p: any) => p.permission_code)
    }
    // User overrides
    let overrides: any[] = []
    try {
      const result = await client.query(
        "SELECT permission_code, override_type FROM tenant_app.user_permission_overrides WHERE tenant_id=$1 AND user_id=$2",
        [tenantId, userId]
      )
      overrides = result.rows
    } catch (err: any) {
      if (!isMissingRelationError(err, 'tenant_app.user_permission_overrides')) throw err
    }
    json(res, 200, { code: 'OK', data: {
      roleCode,
      rolePermissions,
      overrides: overrides.map((o: any) => ({ permission: o.permission_code, type: o.override_type })),
    }})
  } catch (err: any) { handleApiError(res, err) }
  finally { client.release() }
}

// ── User Permission Overrides: PUT ──
async function handlePutUserPermOverrides(req: IncomingMessage, userId: string, res: ServerResponse) {
  const tenantId = extractTenantId(req)
  if (!tenantId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
  const body = await parseBody(req)
  const overrides: Array<{permission: string; type: string}> = (body as any).overrides || []
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await setTenantContext(client, req)
    // Verify user exists
    const { rows: uRows } = await client.query(
      "SELECT user_id FROM tenant_app.tenant_users WHERE tenant_id=$1 AND user_id=$2", [tenantId, userId]
    )
    if (!uRows.length) { await client.query('ROLLBACK'); return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' }) }
    // Delete existing overrides
    await client.query("DELETE FROM tenant_app.user_permission_overrides WHERE tenant_id=$1 AND user_id=$2", [tenantId, userId])
    // Insert new overrides
    for (const o of overrides) {
      if (!o.permission || !['GRANT','DENY'].includes(o.type)) continue
      const oid = 'UPO-' + genId(8)
      await client.query(
        "INSERT INTO tenant_app.user_permission_overrides (id, tenant_id, user_id, permission_code, override_type) VALUES ($1,$2,$3,$4,$5)",
        [oid, tenantId, userId, o.permission, o.type]
      )
    }
    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: { userId, overrideCount: overrides.length } })
  } catch (err: any) { await client.query('ROLLBACK').catch(() => {}); handleApiError(res, err) }
  finally { client.release() }
}

// ── JWT helper: verify signature + exp, return payload or null ──
function verifyJwt(req: IncomingMessage): Record<string, any> | null {
  const auth = req.headers.authorization || ''
  if (!auth.startsWith('Bearer ')) return null
  try {
    const token = auth.slice(7)
    const parts = token.split('.')
    if (parts.length !== 3) return null
    // Verify HS256 signature
    const expectedSig = crypto.createHmac('sha256', DEV_JWT_SECRET!).update(parts[0] + '.' + parts[1]).digest('base64url')
    if (expectedSig.length !== parts[2].length || !crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(parts[2]))) return null
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString())
    // Verify expiration
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null
    return payload
  } catch { return null }
}

function extractTenantId(req: IncomingMessage): string | null {
  const p = verifyJwt(req)
  return p?.tenant_id || null
}

function extractUserId(req: IncomingMessage): string | null {
  const p = verifyJwt(req)
  return p?.user_id || p?.sub || null
}

function extractUserName(req: IncomingMessage): string | null {
  const p = verifyJwt(req)
  return p?.display_name || p?.displayName || p?.name || p?.login_name || p?.loginName || p?.username || p?.user_id || p?.sub || null
}

function extractJwtPayload(req: IncomingMessage): any {
  return verifyJwt(req)
}

function normalizeScopeHintValue(rawValue: any): string {
  if (Array.isArray(rawValue)) {
    for (const item of rawValue) {
      const normalized = normalizeScopeHintValue(item)
      if (normalized) return normalized
    }
    return ''
  }
  if (typeof rawValue === 'string') return rawValue.trim()
  if (rawValue === null || rawValue === undefined) return ''
  return String(rawValue).trim()
}

function extractCurrentTeamIdHint(req: IncomingMessage): string | null {
  const payload = extractJwtPayload(req) || {}
  const headerNames = ['x-current-team-id', 'x-team-id', 'x-teamid', 'x-team']
  for (const headerName of headerNames) {
    const headerValue = normalizeScopeHintValue((req.headers as any)?.[headerName])
    if (headerValue) return headerValue
  }
  const payloadCandidates = [payload.current_team_id, payload.currentTeamId, payload.team_id, payload.teamId]
  for (const candidate of payloadCandidates) {
    const candidateValue = normalizeScopeHintValue(candidate)
    if (candidateValue) return candidateValue
  }
  return null
}

const CREATE_CASE_MEMBER_ROLE_PRIORITY: Record<string, number> = {
  member: 1,
  manager: 2,
  lead: 3,
  owner: 4,
}

function normalizeCreateCaseMemberRole(rawRole: any): 'owner' | 'lead' | 'manager' | 'member' {
  const normalized = String(rawRole || '').trim().toLowerCase()
  if (!normalized) return 'member'
  if (normalized in CREATE_CASE_MEMBER_ROLE_PRIORITY) return normalized as 'owner' | 'lead' | 'manager' | 'member'
  if (['primary', 'principal'].includes(normalized)) return 'owner'
  if (['supervising', 'supervisor'].includes(normalized)) return 'manager'
  if (['assistant', 'participant', 'viewer', 'source'].includes(normalized)) return 'member'
  return 'member'
}

function addCreateCaseMemberSeed(memberMap: Map<string, 'owner' | 'lead' | 'manager' | 'member'>, userId: any, role: any) {
  const normalizedUserId = normalizeScopeHintValue(userId)
  if (!normalizedUserId) return
  const normalizedRole = normalizeCreateCaseMemberRole(role)
  const existingRole = memberMap.get(normalizedUserId)
  if (!existingRole || CREATE_CASE_MEMBER_ROLE_PRIORITY[normalizedRole] > CREATE_CASE_MEMBER_ROLE_PRIORITY[existingRole]) {
    memberMap.set(normalizedUserId, normalizedRole)
  }
}

async function resolveFallbackCreateCaseTeamUser(client: any, tenantId: string, teamId: string | null): Promise<string | null> {
  if (!tenantId || !teamId) return null
  if (!await hasTable(client, 'tenant_app.tenant_team_memberships')) return null
  const { rows } = await client.query(
    `SELECT tm.user_id
       FROM tenant_app.tenant_team_memberships tm
      WHERE tm.tenant_id = $1
        AND tm.team_id = $2
        AND tm.status = 'ACTIVE'
      ORDER BY tm.is_team_lead DESC,
               CASE WHEN tm.team_rank = 'PARTNER' THEN 0 ELSE 1 END,
               tm.user_id ASC
      LIMIT 1`,
    [tenantId, teamId]
  )
  return normalizeScopeHintValue(rows[0]?.user_id) || null
}

async function resolveCreateCaseAssignments(client: any, tenantId: string, teamId: string | null, requestUserId: string, body: any): Promise<{ effectiveOwnerId: string; caseMembers: Array<{ userId: string; role: 'owner' | 'lead' | 'manager' | 'member' }> }> {
  const memberMap = new Map<string, 'owner' | 'lead' | 'manager' | 'member'>()
  const roleAssignments = body?.roleAssignments && typeof body.roleAssignments === 'object' ? body.roleAssignments : {}
  const explicitOwnerId = normalizeScopeHintValue(
    roleAssignments.principalId || body?.managerLawyerId || body?.supervisingLawyerId || body?.leadLawyerId || body?.sourceLawyerId
  ) || null

  if (Array.isArray(body?.members)) {
    for (const member of body.members) {
      addCreateCaseMemberSeed(memberMap, member?.userId, member?.role || member?.memberRole || member?.roleCode || 'member')
    }
  }
  addCreateCaseMemberSeed(memberMap, roleAssignments.principalId, 'owner')
  addCreateCaseMemberSeed(memberMap, body?.leadLawyerId, 'lead')
  addCreateCaseMemberSeed(memberMap, body?.managerLawyerId || body?.supervisingLawyerId, 'manager')
  addCreateCaseMemberSeed(memberMap, body?.sourceLawyerId, 'member')
  if (Array.isArray(roleAssignments.assistantIds)) {
    for (const assistantId of roleAssignments.assistantIds) {
      addCreateCaseMemberSeed(memberMap, assistantId, 'member')
    }
  }

  const fallbackTeamUserId = (!explicitOwnerId || memberMap.size < 1)
    ? await resolveFallbackCreateCaseTeamUser(client, tenantId, teamId)
    : null
  if (fallbackTeamUserId) {
    addCreateCaseMemberSeed(memberMap, fallbackTeamUserId, explicitOwnerId ? 'member' : 'manager')
  }

  return {
    effectiveOwnerId: explicitOwnerId || fallbackTeamUserId || normalizeScopeHintValue(requestUserId) || '',
    caseMembers: Array.from(memberMap.entries()).map(([userId, role]) => ({ userId, role })),
  }
}

async function setTenantContext(client: any, req: IncomingMessage): Promise<string> {
  const tenantId = extractTenantId(req)
  if (!tenantId) {
    const err: any = new Error('Missing tenant context')
    err.status = 401
    throw err
  }
  // Use session scope in pooled connections so subsequent statements in the same request
  // keep tenant context even without an explicit BEGIN transaction.
  await client.query('SELECT set_config($1, $2, false)', ['app.current_tenant', tenantId])
  return tenantId
}

async function requireCaseInTenant(client: any, caseId: string, tenantId: string): Promise<boolean> {
  const { rows } = await client.query('SELECT 1 FROM tenant_app.cases WHERE id=$1 AND tenant_id=$2', [caseId, tenantId])
  return rows.length > 0
}

async function hasTableColumn(client: any, schemaName: string, tableName: string, columnName: string): Promise<boolean> {
  const { rows } = await client.query(
    `SELECT 1
       FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2 AND column_name = $3
      LIMIT 1`,
    [schemaName, tableName, columnName]
  )
  return rows.length > 0
}

async function getTableColumnDataType(client: any, schemaName: string, tableName: string, columnName: string): Promise<string | null> {
  const { rows } = await client.query(
    `SELECT data_type
       FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2 AND column_name = $3
      LIMIT 1`,
    [schemaName, tableName, columnName]
  )
  return rows[0]?.data_type || null
}

const DETAIL_BUSINESS_STAGE_FLOW = [
  'PRE_PROCEDURE_NOT_STARTED',
  'PRE_PROCEDURE_ONGOING',
  'PRE_EXECUTION',
  'EXECUTION_APPLICATION',
  'FIRST_ENFORCEMENT',
  'POST_TERMINATION_THIS_TIME_MANAGING',
  'RESTORED_ENFORCEMENT',
  'POST_TERMINATED_EXECUTION',
] as const

const DETAIL_BUSINESS_STAGE_ALIASES: Record<string, string> = {
  INTAKE: 'PRE_PROCEDURE_NOT_STARTED',
  PRE_FILING: 'PRE_PROCEDURE_NOT_STARTED',
  FILING: 'PRE_PROCEDURE_ONGOING',
  REVIEW: 'PRE_PROCEDURE_ONGOING',
  PRE_EXEC_REVIEW: 'PRE_EXECUTION',
  APPLY_EXEC: 'EXECUTION_APPLICATION',
  FIRST_EXEC: 'FIRST_ENFORCEMENT',
  IN_EXECUTION: 'FIRST_ENFORCEMENT',
  RESUME_EXEC: 'RESTORED_ENFORCEMENT',
  RESUMED_EXEC: 'RESTORED_ENFORCEMENT',
  CLOSED: 'POST_TERMINATED_EXECUTION',
}

const DETAIL_BUSINESS_STAGE_LABELS: Record<string, string> = {
  PRE_PROCEDURE_NOT_STARTED: '前置程序启动前',
  PRE_PROCEDURE_ONGOING: '前置程序进行中',
  PRE_EXECUTION: '申请执行前',
  EXECUTION_APPLICATION: '申请执行中',
  FIRST_ENFORCEMENT: '首次执行中',
  POST_TERMINATION_THIS_TIME_MANAGING: '终本续管中',
  RESTORED_ENFORCEMENT: '恢复执行中',
  POST_TERMINATED_EXECUTION: '终结执行后',
}

function isSchemaMissingError(err: any): boolean {
  return ['42P01', '42703', '42883'].includes(String(err?.code || ''))
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (raw == null) return fallback
  if (typeof raw === 'object') return raw as T
  const text = String(raw).trim()
  if (!text) return fallback
  try {
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}

function canonicalBusinessStage(raw: unknown): string {
  const code = String(raw || '').trim().toUpperCase()
  if (!code) return 'FIRST_ENFORCEMENT'
  return DETAIL_BUSINESS_STAGE_ALIASES[code] || code
}

function getBusinessStageLabel(raw: unknown): string {
  const normalized = canonicalBusinessStage(raw)
  return DETAIL_BUSINESS_STAGE_LABELS[normalized] || normalized
}

function getNextBusinessStage(raw: unknown): string {
  const normalized = canonicalBusinessStage(raw)
  const index = DETAIL_BUSINESS_STAGE_FLOW.indexOf(normalized as typeof DETAIL_BUSINESS_STAGE_FLOW[number])
  return index >= 0 && index < DETAIL_BUSINESS_STAGE_FLOW.length - 1
    ? DETAIL_BUSINESS_STAGE_FLOW[index + 1]!
    : ''
}

async function queryOptionalRows(client: any, sql: string, params: any[] = []): Promise<any[]> {
  try {
    const { rows } = await client.query(sql, params)
    return rows || []
  } catch (err: any) {
    if (isSchemaMissingError(err)) return []
    throw err
  }
}

async function queryCaseTaskCounts(client: any, caseId: string, tenantId: string): Promise<{ openTasks: number; overdueTasks: number }> {
  try {
    const { rows } = await client.query(
      `SELECT COUNT(*) FILTER (
                WHERE COALESCE(status, 'PENDING') NOT IN ('DONE','COMPLETED','CANCELLED')
              ) AS open,
              COUNT(*) FILTER (
                WHERE COALESCE(status, 'PENDING') NOT IN ('DONE','COMPLETED','CANCELLED')
                  AND due_date IS NOT NULL
                  AND due_date < NOW()
              ) AS overdue
         FROM tenant_app.case_tasks
        WHERE case_id = $1 AND tenant_id = $2`,
      [caseId, tenantId],
    )
    return {
      openTasks: Number(rows[0]?.open || 0),
      overdueTasks: Number(rows[0]?.overdue || 0),
    }
  } catch (err: any) {
    if (String(err?.code || '') === '42703') {
      try {
        const { rows } = await client.query(
          `SELECT COUNT(*) FILTER (
                    WHERE COALESCE(status, 'PENDING') NOT IN ('DONE','COMPLETED','CANCELLED')
                  ) AS open,
                  COUNT(*) FILTER (
                    WHERE COALESCE(status, 'PENDING') NOT IN ('DONE','COMPLETED','CANCELLED')
                      AND due_at IS NOT NULL
                      AND due_at < NOW()
                  ) AS overdue
             FROM tenant_app.case_tasks
            WHERE case_id = $1 AND tenant_id = $2`,
          [caseId, tenantId],
        )
        return {
          openTasks: Number(rows[0]?.open || 0),
          overdueTasks: Number(rows[0]?.overdue || 0),
        }
      } catch (fallbackErr: any) {
        if (isSchemaMissingError(fallbackErr)) return { openTasks: 0, overdueTasks: 0 }
        throw fallbackErr
      }
    }
    if (isSchemaMissingError(err)) return { openTasks: 0, overdueTasks: 0 }
    throw err
  }
}

async function queryCaseClueRows(client: any, caseId: string, tenantId: string): Promise<any[]> {
  const sqlList = [
    `SELECT id, clue_no, title, clue_type, verification_status, linked_subject_id,
            amount, currency, source_type, score_code, evidence_level, summary, created_at
       FROM tenant_app.asset_clues
      WHERE case_id = $1 AND tenant_id = $2
      ORDER BY created_at DESC`,
    `SELECT id, clue_no, title, clue_type, verification_status, linked_subject_id,
            amount, currency, source_type, score_code, evidence_level, summary, created_at
       FROM tenant_app.case_clue
      WHERE case_id = $1 AND tenant_id = $2
      ORDER BY created_at DESC`,
  ]

  for (const sql of sqlList) {
    try {
      const { rows } = await client.query(sql, [caseId, tenantId])
      return rows || []
    } catch (err: any) {
      if (!isSchemaMissingError(err)) throw err
    }
  }
  return []
}

async function querySubjectNameMap(client: any, tenantId: string, subjectIds: string[]): Promise<Record<string, string>> {
  const uniqueIds = Array.from(new Set(subjectIds.filter(Boolean)))
  if (!uniqueIds.length) return {}
  const rows = await queryOptionalRows(
    client,
    `SELECT id, name FROM tenant_app.subjects WHERE tenant_id = $1 AND id = ANY($2::text[])`,
    [tenantId, uniqueIds],
  )
  return rows.reduce((acc: Record<string, string>, row: any) => {
    const id = String(row.id || '').trim()
    if (id) acc[id] = String(row.name || '').trim()
    return acc
  }, {})
}

async function queryEvidenceCountByClue(client: any, caseId: string, tenantId: string): Promise<Record<string, number>> {
  try {
    const { rows } = await client.query(
      `SELECT related_entity_id::text AS clue_id, COUNT(*)::int AS cnt
         FROM tenant_app.evidences
        WHERE case_id = $1 AND tenant_id = $2 AND related_entity_type = 'CLUE'
        GROUP BY related_entity_id`,
      [caseId, tenantId],
    )
    return rows.reduce((acc: Record<string, number>, row: any) => {
      acc[String(row.clue_id || '')] = Number(row.cnt || 0)
      return acc
    }, {})
  } catch (err: any) {
    if (String(err?.code || '') === '42703') {
      try {
        const { rows } = await client.query(
          `SELECT clue_id::text AS clue_id, COUNT(*)::int AS cnt
             FROM tenant_app.evidences
            WHERE case_id = $1 AND tenant_id = $2 AND clue_id IS NOT NULL
            GROUP BY clue_id`,
          [caseId, tenantId],
        )
        return rows.reduce((acc: Record<string, number>, row: any) => {
          acc[String(row.clue_id || '')] = Number(row.cnt || 0)
          return acc
        }, {})
      } catch (fallbackErr: any) {
        if (isSchemaMissingError(fallbackErr)) return {}
        throw fallbackErr
      }
    }
    if (isSchemaMissingError(err)) return {}
    throw err
  }
}

async function queryLinkedAssetCountByClue(client: any, caseId: string, tenantId: string): Promise<Record<string, number>> {
  const rows = await queryOptionalRows(
    client,
    `SELECT clue_id::text AS clue_id, COUNT(*)::int AS cnt
       FROM tenant_app.clue_asset_links
      WHERE case_id = $1 AND tenant_id = $2
      GROUP BY clue_id`,
    [caseId, tenantId],
  )
  return rows.reduce((acc: Record<string, number>, row: any) => {
    acc[String(row.clue_id || '')] = Number(row.cnt || 0)
    return acc
  }, {})
}

function normalizeInvestigationStatus(raw: unknown): 'INVESTIGATING' | 'PENDING_REVIEW' | 'CONFIRMED' | 'REJECTED' {
  const code = String(raw || 'PENDING').trim().toUpperCase()
  if (code === 'PENDING_REVIEW') return 'PENDING_REVIEW'
  if (['VERIFIED', 'CONFIRMED'].includes(code)) return 'CONFIRMED'
  if (['REJECTED', 'NOT_VIABLE'].includes(code)) return 'REJECTED'
  return 'INVESTIGATING'
}

async function buildInvestigationBranchData(client: any, caseId: string, tenantId: string): Promise<{
  branches: Array<Record<string, any>>
  summary: { total: number; investigating: number; pendingReview: number; confirmed: number; rejected: number }
}> {
  const clueRows = await queryCaseClueRows(client, caseId, tenantId)
  if (!clueRows.length) {
    return {
      branches: [],
      summary: { total: 0, investigating: 0, pendingReview: 0, confirmed: 0, rejected: 0 },
    }
  }

  const subjectIds = clueRows
    .map((row: any) => String(row.linked_subject_id || '').trim())
    .filter(Boolean)
  const [subjectNameMap, evidenceCountMap, linkedAssetCountMap] = await Promise.all([
    querySubjectNameMap(client, tenantId, subjectIds),
    queryEvidenceCountByClue(client, caseId, tenantId),
    queryLinkedAssetCountByClue(client, caseId, tenantId),
  ])

  const branches = clueRows.map((row: any) => {
    const id = String(row.id || '')
    const status = normalizeInvestigationStatus(row.verification_status)
    return {
      id,
      clueNo: row.clue_no || null,
      title: row.title || '',
      clueType: row.clue_type || 'OTHER',
      status,
      rawStatus: String(row.verification_status || 'PENDING').trim().toUpperCase(),
      subjectId: row.linked_subject_id || null,
      subjectName: row.linked_subject_id ? (subjectNameMap[String(row.linked_subject_id)] || null) : null,
      amount: row.amount != null ? Number(row.amount) : null,
      currency: row.currency || 'CNY',
      source: row.source_type || 'LAWYER_FOUND',
      scoreCode: row.score_code || 'B',
      evidenceLevel: row.evidence_level || 'E2',
      summary: row.summary || null,
      evidenceCount: evidenceCountMap[id] || 0,
      linkedAssetCount: linkedAssetCountMap[id] || 0,
      createdBy: null,
      createdAt: row.created_at?.toISOString?.() || row.created_at || null,
      verifiedBy: null,
      verifiedAt: null,
    }
  })

  return {
    branches,
    summary: {
      total: branches.length,
      investigating: branches.filter((item) => item.status === 'INVESTIGATING').length,
      pendingReview: branches.filter((item) => item.status === 'PENDING_REVIEW').length,
      confirmed: branches.filter((item) => item.status === 'CONFIRMED').length,
      rejected: branches.filter((item) => item.status === 'REJECTED').length,
    },
  }
}

async function listWorkflowSummaryItems(client: any, caseId: string, tenantId: string): Promise<Array<Record<string, any>>> {
  try {
    const { rows } = await client.query(
      `SELECT COALESCE(wi.id, 'WF-' || p.id::text) AS instance_id,
              p.id AS proceeding_id,
              p.title AS proceeding_title,
              p.proceeding_no,
              wi.template_id,
              COALESCE(wi.progress, 0) AS progress,
              COALESCE(wi.status, 'NO_WORKFLOW') AS status,
              p.procedure_category_l1,
              p.procedure_category_l2
         FROM tenant_app.proceedings p
         LEFT JOIN tenant_app.proceeding_workflow_instances wi
           ON wi.proceeding_id = p.id AND wi.tenant_id = $2
        WHERE p.case_id = $1 AND p.tenant_id = $2
        ORDER BY p.is_primary DESC, p.created_at`,
      [caseId, tenantId],
    )
    const templateMap = await loadWorkflowTemplateMap(client, tenantId, rows.map((row: any) => row.template_id))
    return rows.map((row: any) => ({
      instanceId: row.instance_id,
      proceedingId: row.proceeding_id,
      proceedingTitle: row.proceeding_title || null,
      proceedingNo: row.proceeding_no || null,
      progress: Number(row.progress || 0),
      status: row.status || 'NO_WORKFLOW',
      templateName: templateMap.get(String(row.template_id || ''))?.template_name || '未配置流程',
      procedureType: templateMap.get(String(row.template_id || ''))?.procedure_type || row.procedure_category_l2 || row.procedure_category_l1 || 'PROCEEDING',
      currentNodeName: null,
    }))
  } catch (err: any) {
    if (!isSchemaMissingError(err)) throw err
    const rows = await queryOptionalRows(
      client,
      `SELECT id AS proceeding_id,
              title AS proceeding_title,
              proceeding_no,
              COALESCE(status, 'NO_WORKFLOW') AS status,
              COALESCE(procedure_category_l1, 'PROCEEDING') AS procedure_type
         FROM tenant_app.proceedings
        WHERE case_id = $1 AND tenant_id = $2
        ORDER BY is_primary DESC, created_at`,
      [caseId, tenantId],
    )
    return rows.map((row: any) => ({
      instanceId: `WF-${row.proceeding_id}`,
      proceedingId: row.proceeding_id,
      proceedingTitle: row.proceeding_title || null,
      proceedingNo: row.proceeding_no || null,
      progress: 0,
      status: row.status || 'NO_WORKFLOW',
      templateName: '未配置流程',
      procedureType: row.procedure_type || 'PROCEEDING',
      currentNodeName: null,
    }))
  }
}

async function listPanoramaProceedings(client: any, caseId: string, tenantId: string): Promise<Array<Record<string, any>>> {
  try {
    const { rows } = await client.query(
      `SELECT p.id,
              p.procedure_category_l1,
              p.procedure_category_l2,
              p.proceeding_no,
              p.title,
              p.filing_court,
              COALESCE(p.status, 'ACTIVE') AS status,
              p.stage_code,
              COALESCE(p.is_primary, FALSE) AS is_primary,
              p.principal_amount,
              p.filed_at,
              p.closed_at,
              p.close_type,
              p.created_at,
              wi.progress AS wf_progress,
              wi.status AS wf_status
         FROM tenant_app.proceedings p
         LEFT JOIN tenant_app.proceeding_workflow_instances wi
           ON wi.proceeding_id = p.id AND wi.tenant_id = $2
        WHERE p.case_id = $1 AND p.tenant_id = $2
        ORDER BY p.is_primary DESC, p.created_at ASC`,
      [caseId, tenantId],
    )
    return rows.map((row: any) => ({
      id: row.id,
      categoryL1: row.procedure_category_l1 || null,
      categoryL2: row.procedure_category_l2 || null,
      proceedingNo: row.proceeding_no || null,
      title: row.title || null,
      filingCourt: row.filing_court || null,
      status: row.status || 'ACTIVE',
      stageCode: row.stage_code || null,
      isPrimary: !!row.is_primary,
      principalAmount: row.principal_amount != null ? Number(row.principal_amount) : null,
      filedAt: row.filed_at?.toISOString?.() || row.filed_at || null,
      closedAt: row.closed_at?.toISOString?.() || row.closed_at || null,
      closeType: row.close_type || null,
      createdAt: row.created_at?.toISOString?.() || row.created_at || null,
      progress: row.wf_progress != null ? Number(row.wf_progress) : null,
      wfStatus: row.wf_status || null,
      currentNode: null,
    }))
  } catch (err: any) {
    if (!isSchemaMissingError(err)) throw err
    const rows = await queryOptionalRows(
      client,
      `SELECT id,
              procedure_category_l1,
              procedure_category_l2,
              proceeding_no,
              title,
              filing_court,
              COALESCE(status, 'ACTIVE') AS status,
              stage_code,
              COALESCE(is_primary, FALSE) AS is_primary,
              principal_amount,
              filed_at,
              closed_at,
              close_type,
              created_at
         FROM tenant_app.proceedings
        WHERE case_id = $1 AND tenant_id = $2
        ORDER BY is_primary DESC, created_at ASC`,
      [caseId, tenantId],
    )
    return rows.map((row: any) => ({
      id: row.id,
      categoryL1: row.procedure_category_l1 || null,
      categoryL2: row.procedure_category_l2 || null,
      proceedingNo: row.proceeding_no || null,
      title: row.title || null,
      filingCourt: row.filing_court || null,
      status: row.status || 'ACTIVE',
      stageCode: row.stage_code || null,
      isPrimary: !!row.is_primary,
      principalAmount: row.principal_amount != null ? Number(row.principal_amount) : null,
      filedAt: row.filed_at?.toISOString?.() || row.filed_at || null,
      closedAt: row.closed_at?.toISOString?.() || row.closed_at || null,
      closeType: row.close_type || null,
      createdAt: row.created_at?.toISOString?.() || row.created_at || null,
      progress: null,
      wfStatus: null,
      currentNode: null,
    }))
  }
}

async function queryCaseWorkbenchRow(client: any, caseId: string, tenantId: string): Promise<any | null> {
  try {
    const { rows } = await client.query(
      `SELECT id, case_no, case_title, client_name, case_type, status, risk_level,
              principal_amount, filing_court, updated_at, created_at,
              owner_user_id, manager_lawyer_id, stage_code
         FROM tenant_app.cases
        WHERE id = $1 AND tenant_id = $2`,
      [caseId, tenantId],
    )
    return rows[0] || null
  } catch (err: any) {
    if (String(err?.code || '') !== '42703') throw err
    const { rows } = await client.query(
      `SELECT id, case_no, case_title, client_name, case_type, status, risk_level,
              principal_amount, filing_court, updated_at, created_at,
              owner_user_id, stage_code
         FROM tenant_app.cases
        WHERE id = $1 AND tenant_id = $2`,
      [caseId, tenantId],
    )
    return rows[0] ? { ...rows[0], manager_lawyer_id: null } : null
  }
}

async function listCaseTeamMembers(client: any, caseId: string, tenantId: string, currentUserId: string | null, managerUserId: string | null): Promise<Array<Record<string, any>>> {
  const rows = await queryOptionalRows(
    client,
    `SELECT cm.user_id, cm.member_role, tu.display_name
       FROM tenant_app.case_members cm
       JOIN tenant_app.tenant_users tu
         ON tu.user_id = cm.user_id AND tu.tenant_id = cm.tenant_id
      WHERE cm.case_id = $1 AND cm.tenant_id = $2
      ORDER BY cm.joined_at NULLS LAST, cm.created_at NULLS LAST`,
    [caseId, tenantId],
  )

  const roleMap: Record<string, string> = {
    lead: 'EXECUTOR',
    manager: 'MANAGER',
    owner: 'MANAGER',
    member: 'EXECUTOR',
    assistant: 'ASSISTANT',
    litigation: 'LITIGATOR',
    team_lead: 'MANAGER',
    team_admin: 'MANAGER',
  }
  const roleLabelMap: Record<string, string> = {
    lead: '主办律师',
    manager: '负责人',
    owner: '负责人',
    member: '协办律师',
    assistant: '助理',
    litigation: '诉讼律师',
    team_lead: '团队主管',
    team_admin: '管理员',
  }

  const members = rows.map((row: any) => {
    const roleCode = String(row.member_role || '').trim().toLowerCase()
    return {
      userId: row.user_id,
      name: row.display_name || row.user_id,
      role: roleMap[roleCode] || 'EXECUTOR',
      roleLabel: roleLabelMap[roleCode] || roleCode || '成员',
      isCurrentUser: !!currentUserId && row.user_id === currentUserId,
    }
  })

  if (managerUserId && !members.find((member) => member.userId === managerUserId)) {
    const managerRows = await queryOptionalRows(
      client,
      `SELECT display_name FROM tenant_app.tenant_users WHERE tenant_id = $1 AND user_id = $2 LIMIT 1`,
      [tenantId, managerUserId],
    )
    members.unshift({
      userId: managerUserId,
      name: managerRows[0]?.display_name || managerUserId,
      role: 'MANAGER',
      roleLabel: '负责人',
      isCurrentUser: !!currentUserId && managerUserId === currentUserId,
    })
  }

  return members
}

async function queryCaseStageGuidanceRow(client: any, caseId: string, tenantId: string): Promise<any | null> {
  try {
    const { rows } = await client.query(
      `SELECT stage_code, case_type, stage_data
         FROM tenant_app.cases
        WHERE id = $1 AND tenant_id = $2`,
      [caseId, tenantId],
    )
    return rows[0] || null
  } catch (err: any) {
    if (String(err?.code || '') !== '42703') throw err
    const { rows } = await client.query(
      `SELECT stage_code, case_type
         FROM tenant_app.cases
        WHERE id = $1 AND tenant_id = $2`,
      [caseId, tenantId],
    )
    return rows[0] ? { ...rows[0], stage_data: null } : null
  }
}

function isoOrNull(value: any): string | null {
  if (!value) return null
  return value?.toISOString?.() || String(value)
}

async function hasTable(client: any, fullTableName: string): Promise<boolean> {
  try {
    const { rows } = await client.query(`SELECT to_regclass($1) IS NOT NULL AS ok`, [fullTableName])
    return !!rows[0]?.ok
  } catch {
    return false
  }
}

const COMPAT_APPLICANT_ROLE_CODES = new Set(['CLIENT', 'APPLICANT', 'PLAINTIFF', 'APPLICANT_EXECUTION'])
const COMPAT_RESPONDENT_ROLE_CODES = new Set(['RESPONDENT', 'DEBTOR', 'DEFENDANT', 'PERSON_SUBJECT_TO_EXECUTION'])

function mergeCasePartyNames(...values: any[]): string[] {
  const names: string[] = []
  const seen = new Set<string>()
  const push = (value: unknown) => {
    const text = String(value ?? '').trim()
    if (!text || seen.has(text)) return
    seen.add(text)
    names.push(text)
  }
  const visit = (value: any) => {
    if (value == null) return
    if (Array.isArray(value)) {
      value.forEach(visit)
      return
    }
    if (typeof value === 'string') {
      const raw = value.trim()
      if (!raw) return
      if (raw.startsWith('[')) {
        try {
          visit(JSON.parse(raw))
          return
        } catch {
          // fall through to split text
        }
      }
      raw.split(/[、,，;；]/).forEach(push)
      return
    }
    if (typeof value === 'object') {
      for (const key of ['subjectName', 'name', 'label', 'displayName', 'title', 'text', 'value']) {
        const text = String(value?.[key] ?? '').trim()
        if (text) {
          push(text)
          return
        }
      }
      return
    }
    push(value)
  }
  values.forEach(visit)
  return names
}

async function loadCurrentRelationPartyNamesByCaseIds(client: any, tenantId: string, caseIds: string[]): Promise<Map<string, { applicantNames: string[]; respondentNames: string[] }>> {
  const result = new Map<string, { applicantNames: string[]; respondentNames: string[] }>()
  const targetCaseIds = [...new Set((caseIds || []).map(id => String(id || '').trim()).filter(Boolean))]
  if (!targetCaseIds.length) return result
  if (!(await hasTable(client, 'tenant_app.case_subject_relation')) || !(await hasTable(client, 'tenant_app.subject_profile'))) {
    return result
  }
  const hasDeletedFlag = await hasTableColumn(client, 'tenant_app', 'case_subject_relation', 'deleted_flag')
  const hasRelationStatus = await hasTableColumn(client, 'tenant_app', 'case_subject_relation', 'relation_status')
  const { rows } = await client.query(`
    SELECT csr.case_id,
           UPPER(COALESCE(csr.case_role_code, '')) AS case_role_code,
           NULLIF(BTRIM(sp.subject_name), '') AS subject_name
      FROM tenant_app.case_subject_relation csr
      JOIN tenant_app.subject_profile sp
        ON sp.id = csr.subject_id
       AND sp.tenant_id = csr.tenant_id
     WHERE csr.case_id = ANY($1::text[])
       AND csr.tenant_id = $2
       ${hasDeletedFlag ? `AND COALESCE(csr.deleted_flag, FALSE) = FALSE` : ''}
       ${hasRelationStatus ? `AND COALESCE(csr.relation_status, 'ACTIVE') = 'ACTIVE'` : ''}
     ORDER BY csr.case_id ASC, csr.created_at ASC NULLS LAST, csr.id ASC
  `, [targetCaseIds, tenantId])
  for (const row of rows) {
    const subjectName = String(row.subject_name || '').trim()
    if (!subjectName) continue
    const bucket = result.get(row.case_id) || { applicantNames: [], respondentNames: [] }
    if (COMPAT_APPLICANT_ROLE_CODES.has(row.case_role_code)) bucket.applicantNames.push(subjectName)
    if (COMPAT_RESPONDENT_ROLE_CODES.has(row.case_role_code)) bucket.respondentNames.push(subjectName)
    result.set(row.case_id, bucket)
  }
  for (const [caseId, bucket] of result.entries()) {
    result.set(caseId, {
      applicantNames: mergeCasePartyNames(bucket.applicantNames),
      respondentNames: mergeCasePartyNames(bucket.respondentNames),
    })
  }
  return result
}

let caseLegalBasisTableEnsured = false
let caseLegalBasisTableEnsurePromise: Promise<void> | null = null

async function ensureCaseLegalBasisTable(client: any): Promise<void> {
  if (caseLegalBasisTableEnsured) return
  if (caseLegalBasisTableEnsurePromise) {
    await caseLegalBasisTableEnsurePromise
    return
  }
  caseLegalBasisTableEnsurePromise = (async () => {
    await client.query('SELECT pg_advisory_lock($1)', [810130])
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS tenant_app.case_legal_basis (
          id varchar(40) primary key default gen_random_uuid()::varchar,
          tenant_id varchar(40) not null,
          case_id varchar(40) not null,
          doc_name varchar(255),
          doc_no varchar(128),
          making_court varchar(255),
          making_date date,
          effective_date date,
          performance_due_date date,
          judgment_content text,
          created_at timestamptz not null default now(),
          updated_at timestamptz not null default now()
        )
      `)
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS tenant_id varchar(40)`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS case_id varchar(40)`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS doc_name varchar(255)`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS doc_no varchar(128)`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS making_court varchar(255)`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS making_date date`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS effective_date date`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS performance_due_date date`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS judgment_content text`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS created_at timestamptz not null default now()`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ADD COLUMN IF NOT EXISTS updated_at timestamptz not null default now()`).catch(() => {})
      await client.query(`CREATE INDEX IF NOT EXISTS idx_case_legal_basis_case_id ON tenant_app.case_legal_basis(case_id)`).catch(() => {})
      await client.query(`ALTER TABLE tenant_app.case_legal_basis ENABLE ROW LEVEL SECURITY`).catch(() => {})
      await client.query(`DROP POLICY IF EXISTS "tenant_isolation" ON tenant_app.case_legal_basis`).catch(() => {})
      await client.query(`
        CREATE POLICY "tenant_isolation"
          ON tenant_app.case_legal_basis AS PERMISSIVE FOR ALL TO public
          USING ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
          WITH CHECK ((tenant_id::text = current_setting('app.current_tenant'::text, true)) OR (current_setting('app.platform_bypass'::text, true) = 'true'::text))
      `).catch(() => {})
      caseLegalBasisTableEnsured = true
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [810130]).catch(() => {})
    }
  })()
  try {
    await caseLegalBasisTableEnsurePromise
  } finally {
    caseLegalBasisTableEnsurePromise = null
  }
}

async function listExistingColumns(
  client: any,
  schemaName: string,
  tableName: string,
  columnNames: string[],
): Promise<Set<string>> {
  if (!columnNames.length) return new Set()
  try {
    const { rows } = await client.query(
      `SELECT column_name
         FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = $2 AND column_name = ANY($3::text[])`,
      [schemaName, tableName, columnNames],
    )
    return new Set((rows || []).map((row: any) => String(row.column_name || '')))
  } catch {
    return new Set()
  }
}

function normalizeTaskStatus(raw: unknown): string {
  const status = String(raw || '').trim().toUpperCase()
  if (!status || status === 'OPEN') return 'PENDING'
  if (status === 'WORKING') return 'WORKING'
  if (status === 'INPROGRESS') return 'IN_PROGRESS'
  if (status === 'REVIEW') return 'PENDING_REVIEW'
  if (status === 'RETURNED') return 'REJECTED'
  return status
}

function normalizeTaskPriority(raw: unknown): string {
  const priority = String(raw || '').trim().toUpperCase()
  if (!priority || priority === 'MEDIUM') return 'NORMAL'
  return priority
}

function mapCaseTaskRow(row: any): Record<string, any> {
  return {
    taskId: String(row.id || ''),
    caseId: String(row.case_id || ''),
    title: row.title || '',
    taskType: row.task_type || 'CASE_EXECUTION',
    status: normalizeTaskStatus(row.status),
    priority: normalizeTaskPriority(row.priority),
    assigneeId: row.assignee_id || '',
    assigneeName: row.assignee_name || '',
    dueAt: isoOrNull(row.due_at),
    assignedAt: isoOrNull(row.assigned_at),
    startedAt: isoOrNull(row.started_at),
    submittedAt: isoOrNull(row.submitted_at),
    completedAt: isoOrNull(row.completed_at),
    relatedType: row.related_type || null,
    relatedId: row.related_id != null ? String(row.related_id) : null,
    note: row.note || null,
    source: row.source || null,
    playbookId: row.playbook_id != null ? String(row.playbook_id) : null,
    needsReview: !!row.needs_review,
    reviewerId: row.reviewer_id || null,
    reviewerName: row.reviewer_name || null,
    reviewNote: row.review_note || null,
    resultSummary: row.result_summary || null,
    createdBy: row.created_by || '',
    createdByName: row.created_by_name || null,
    createdAt: isoOrNull(row.created_at) || new Date().toISOString(),
    updatedAt: isoOrNull(row.updated_at) || isoOrNull(row.created_at) || new Date().toISOString(),
    stageCode: row.stage_code || null,
  }
}

function mapCaseAlertRow(row: any): Record<string, any> {
  return {
    alertId: String(row.id || ''),
    caseId: String(row.case_id || ''),
    alertType: row.alert_type || 'custom',
    severity: String(row.severity || 'MEDIUM').toUpperCase(),
    title: row.title || '',
    message: row.message || '',
    sourceType: row.source_type || '',
    sourceId: row.source_id != null ? String(row.source_id) : '',
    triggeredAt: isoOrNull(row.triggered_at) || isoOrNull(row.created_at) || new Date().toISOString(),
    status: String(row.status || 'ACTIVE').toUpperCase(),
    createdAt: isoOrNull(row.created_at) || null,
  }
}

function mapCaseTimelineRow(row: any): Record<string, any> {
  return {
    eventId: String(row.id || ''),
    caseId: String(row.case_id || ''),
    type: row.type || 'NOTE_CREATED',
    title: row.title || row.summary || '',
    summary: row.summary || '',
    sourceType: row.source_type || 'CASE',
    sourceId: row.source_id != null ? String(row.source_id) : String(row.case_id || ''),
    operatorId: row.operator_id || '',
    operatorName: row.operator_name || '',
    occurredAt: isoOrNull(row.occurred_at) || isoOrNull(row.created_at) || new Date().toISOString(),
    sensitive: !!row.sensitive,
    extra: parseJsonSafe<Record<string, unknown> | null>(row.extra, null),
  }
}

async function queryCaseContextRow(client: any, caseId: string, tenantId: string): Promise<any | null> {
  const columns = await listExistingColumns(client, 'tenant_app', 'cases', [
    'case_title',
    'case_name',
    'stage_code',
    'lifecycle_status',
    'created_at',
    'stage_data',
    'principal_amount',
  ])

  const titleExpr = columns.has('case_title')
    ? 'case_title'
    : columns.has('case_name')
      ? 'case_name'
      : `''::text`
  const stageExpr = columns.has('stage_code') ? 'stage_code' : 'NULL::text'
  const lifecycleExpr = columns.has('lifecycle_status') ? 'lifecycle_status' : 'NULL::text'
  const createdExpr = columns.has('created_at') ? 'created_at' : 'NULL::timestamptz'
  const stageDataExpr = columns.has('stage_data') ? 'stage_data' : 'NULL::jsonb'
  const principalExpr = columns.has('principal_amount') ? 'principal_amount' : 'NULL::numeric'

  const { rows } = await client.query(
    `SELECT id,
            ${titleExpr} AS case_title,
            ${stageExpr} AS stage_code,
            ${lifecycleExpr} AS lifecycle_status,
            ${createdExpr} AS created_at,
            ${stageDataExpr} AS stage_data,
            ${principalExpr} AS principal_amount
       FROM tenant_app.cases
      WHERE id = $1 AND tenant_id = $2
      LIMIT 1`,
    [caseId, tenantId],
  )
  return rows[0] || null
}

async function listCaseTaskRows(
  client: any,
  caseId: string,
  tenantId: string,
  status?: string,
): Promise<Record<string, any>[]> {
  if (!(await hasTable(client, 'tenant_app.case_tasks'))) return []

  const columns = await listExistingColumns(client, 'tenant_app', 'case_tasks', [
    'id',
    'case_id',
    'title',
    'task_type',
    'status',
    'priority',
    'assignee_id',
    'assignee_name',
    'due_at',
    'due_date',
    'assigned_at',
    'started_at',
    'submitted_at',
    'completed_at',
    'related_type',
    'related_id',
    'note',
    'source',
    'playbook_id',
    'needs_review',
    'reviewer_id',
    'reviewer_name',
    'review_note',
    'result_summary',
    'created_by',
    'created_by_name',
    'created_at',
    'updated_at',
    'stage_code',
  ])

  const dueExpr = columns.has('due_at')
    ? 'due_at'
    : columns.has('due_date')
      ? 'due_date AS due_at'
      : 'NULL::timestamptz AS due_at'
  const statusOrderExpr = columns.has('status')
    ? `UPPER(COALESCE(status, 'PENDING'))`
    : `'PENDING'`
  const updatedOrderExpr = columns.has('updated_at')
    ? `COALESCE(updated_at, ${columns.has('created_at') ? 'created_at' : 'NOW()'})`
    : columns.has('created_at')
      ? 'created_at'
      : 'NOW()'
  const selectSql = `SELECT id,
                            case_id,
                            ${columns.has('title') ? 'title' : `''::text AS title`},
                            ${columns.has('task_type') ? 'task_type' : `'CASE_EXECUTION'::text AS task_type`},
                            ${columns.has('status') ? 'status' : `'PENDING'::text AS status`},
                            ${columns.has('priority') ? 'priority' : `'NORMAL'::text AS priority`},
                            ${columns.has('assignee_id') ? 'assignee_id' : 'NULL::text AS assignee_id'},
                            ${columns.has('assignee_name') ? 'assignee_name' : 'NULL::text AS assignee_name'},
                            ${dueExpr},
                            ${columns.has('assigned_at') ? 'assigned_at' : 'NULL::timestamptz AS assigned_at'},
                            ${columns.has('started_at') ? 'started_at' : 'NULL::timestamptz AS started_at'},
                            ${columns.has('submitted_at') ? 'submitted_at' : 'NULL::timestamptz AS submitted_at'},
                            ${columns.has('completed_at') ? 'completed_at' : 'NULL::timestamptz AS completed_at'},
                            ${columns.has('related_type') ? 'related_type' : 'NULL::text AS related_type'},
                            ${columns.has('related_id') ? 'related_id' : 'NULL::text AS related_id'},
                            ${columns.has('note') ? 'note' : 'NULL::text AS note'},
                            ${columns.has('source') ? 'source' : 'NULL::text AS source'},
                            ${columns.has('playbook_id') ? 'playbook_id' : 'NULL::text AS playbook_id'},
                            ${columns.has('needs_review') ? 'needs_review' : 'FALSE AS needs_review'},
                            ${columns.has('reviewer_id') ? 'reviewer_id' : 'NULL::text AS reviewer_id'},
                            ${columns.has('reviewer_name') ? 'reviewer_name' : 'NULL::text AS reviewer_name'},
                            ${columns.has('review_note') ? 'review_note' : 'NULL::text AS review_note'},
                            ${columns.has('result_summary') ? 'result_summary' : 'NULL::text AS result_summary'},
                            ${columns.has('created_by') ? 'created_by' : 'NULL::text AS created_by'},
                            ${columns.has('created_by_name') ? 'created_by_name' : 'NULL::text AS created_by_name'},
                            ${columns.has('created_at') ? 'created_at' : 'NOW() AS created_at'},
                            ${columns.has('updated_at') ? 'updated_at' : 'NULL::timestamptz AS updated_at'},
                            ${columns.has('stage_code') ? 'stage_code' : 'NULL::text AS stage_code'}
                       FROM tenant_app.case_tasks
                      WHERE case_id = $1 AND tenant_id = $2`
  const params: any[] = [caseId, tenantId]
  const whereSql = status ? ` AND UPPER(COALESCE(status, 'PENDING')) = $3` : ''
  if (status) params.push(String(status).trim().toUpperCase())
  const { rows } = await client.query(
    `${selectSql}${whereSql}
      ORDER BY CASE
                 WHEN ${statusOrderExpr} IN ('PENDING','ASSIGNED','PENDING_ACCEPT') THEN 0
                 WHEN ${statusOrderExpr} IN ('WORKING','IN_PROGRESS') THEN 1
                 WHEN ${statusOrderExpr} IN ('SUBMITTED','REVIEW','PENDING_REVIEW') THEN 2
                 ELSE 3
               END,
               ${updatedOrderExpr} DESC`,
    params,
  )
  return (rows || []).map(mapCaseTaskRow)
}

async function getCaseTaskRowById(client: any, caseId: string, tenantId: string, taskId: string): Promise<Record<string, any> | null> {
  const tasks = await listCaseTaskRows(client, caseId, tenantId)
  return tasks.find((item) => item.taskId === taskId) || null
}

async function listCaseAlertRows(client: any, caseId: string, tenantId: string): Promise<Record<string, any>[]> {
  if (!(await hasTable(client, 'tenant_app.case_alerts'))) return []

  const columns = await listExistingColumns(client, 'tenant_app', 'case_alerts', [
    'id',
    'case_id',
    'alert_type',
    'severity',
    'title',
    'message',
    'source_type',
    'source_id',
    'triggered_at',
    'status',
    'created_at',
  ])

  const { rows } = await client.query(
    `SELECT id,
            case_id,
            ${columns.has('alert_type') ? 'alert_type' : `'custom'::text AS alert_type`},
            ${columns.has('severity') ? 'severity' : `'MEDIUM'::text AS severity`},
            ${columns.has('title') ? 'title' : `''::text AS title`},
            ${columns.has('message') ? 'message' : `''::text AS message`},
            ${columns.has('source_type') ? 'source_type' : 'NULL::text AS source_type'},
            ${columns.has('source_id') ? 'source_id' : 'NULL::text AS source_id'},
            ${columns.has('triggered_at') ? 'triggered_at' : 'NOW() AS triggered_at'},
            ${columns.has('status') ? 'status' : `'ACTIVE'::text AS status`},
            ${columns.has('created_at') ? 'created_at' : 'NOW() AS created_at'}
       FROM tenant_app.case_alerts
      WHERE case_id = $1 AND tenant_id = $2
      ORDER BY triggered_at DESC, created_at DESC`,
    [caseId, tenantId],
  )
  return (rows || []).map(mapCaseAlertRow)
}

async function listCaseStageHistory(client: any, caseId: string, tenantId: string): Promise<Array<Record<string, any>>> {
  if (!(await hasTable(client, 'tenant_app.case_stage_transitions'))) return []

  try {
    const { rows } = await client.query(
      `SELECT id, from_stage, to_stage, created_at
         FROM tenant_app.case_stage_transitions
        WHERE case_id = $1 AND tenant_id = $2
        ORDER BY created_at ASC`,
      [caseId, tenantId],
    )
    return (rows || []).map((row: any) => ({
      id: String(row.id || ''),
      fromStage: canonicalBusinessStage(row.from_stage),
      toStage: canonicalBusinessStage(row.to_stage),
      at: isoOrNull(row.created_at) || new Date().toISOString(),
    }))
  } catch (err: any) {
    if (!isSchemaMissingError(err)) throw err
    return []
  }
}

function readStageDataTimelineEvents(caseId: string, rawStageData: unknown): Array<Record<string, any>> {
  const stageData = parseJsonSafe<Record<string, any> | null>(rawStageData, null)
  if (!stageData || typeof stageData !== 'object') return []

  const rawItems = Array.isArray(stageData.timelineMilestones)
    ? stageData.timelineMilestones
    : Array.isArray(stageData.timeline_milestones)
      ? stageData.timeline_milestones
      : []

  return rawItems
    .filter((item: any) => item && typeof item === 'object')
    .map((item: any, index: number) => ({
      eventId: String(item.eventId || item.id || `MILESTONE-${caseId}-${index + 1}`),
      caseId,
      type: String(item.type || 'MILESTONE').toUpperCase(),
      title: String(item.title || item.summary || item.content || '里程碑'),
      summary: String(item.summary || item.content || item.title || ''),
      sourceType: String(item.sourceType || 'MILESTONE'),
      sourceId: String(item.sourceId || item.eventId || item.id || ''),
      operatorId: String(item.operatorId || ''),
      operatorName: String(item.operatorName || ''),
      occurredAt: String(item.occurredAt || item.createdAt || item.at || new Date().toISOString()),
      sensitive: !!item.sensitive,
      extra: item.extra || {
        category: item.category || 'GENERAL',
        content: item.content || null,
      },
    }))
}

async function buildFallbackTimelineEvents(
  client: any,
  caseId: string,
  tenantId: string,
  caseRow: any | null,
): Promise<Array<Record<string, any>>> {
  const events: Array<Record<string, any>> = []

  if (caseRow?.created_at) {
    events.push({
      eventId: `CASE-CREATED-${caseId}`,
      caseId,
      type: 'CASE_CREATED',
      title: '案件创建',
      summary: caseRow.case_title ? `${caseRow.case_title} 已创建` : '案件已创建',
      sourceType: 'CASE',
      sourceId: caseId,
      operatorId: '',
      operatorName: '',
      occurredAt: isoOrNull(caseRow.created_at) || new Date().toISOString(),
      sensitive: false,
      extra: null,
    })
  }

  const stageDataEvents = readStageDataTimelineEvents(caseId, caseRow?.stage_data)
  events.push(...stageDataEvents)

  const taskRows = await listCaseTaskRows(client, caseId, tenantId)
  for (const task of taskRows.slice(0, 24)) {
    const occurredAt = task.completedAt || task.updatedAt || task.createdAt
    events.push({
      eventId: `TASK-${task.taskId}`,
      caseId,
      type: task.completedAt ? 'TASK_COMPLETED' : 'TASK_CREATED',
      title: `${task.completedAt ? '完成任务' : '创建任务'}: ${task.title}`,
      summary: task.note || `${task.taskType} · ${task.status}`,
      sourceType: 'TASK',
      sourceId: task.taskId,
      operatorId: task.createdBy || '',
      operatorName: task.createdByName || task.assigneeName || '',
      occurredAt,
      sensitive: false,
      extra: {
        status: task.status,
        priority: task.priority,
        needsReview: task.needsReview,
      },
    })
  }

  const alertRows = await listCaseAlertRows(client, caseId, tenantId)
  for (const alert of alertRows.slice(0, 24)) {
    events.push({
      eventId: `ALERT-${alert.alertId}`,
      caseId,
      type: 'ALERT_CREATED',
      title: alert.title || '创建提醒',
      summary: alert.message || alert.alertType,
      sourceType: 'ALERT',
      sourceId: alert.alertId,
      operatorId: '',
      operatorName: '',
      occurredAt: alert.triggeredAt,
      sensitive: false,
      extra: {
        severity: alert.severity,
        status: alert.status,
      },
    })
  }

  return events.sort((left, right) => {
    return new Date(right.occurredAt || 0).getTime() - new Date(left.occurredAt || 0).getTime()
  })
}

async function listCaseTimelineEvents(
  client: any,
  caseId: string,
  tenantId: string,
  options: { type?: string; page?: number; size?: number } = {},
): Promise<{ events: Array<Record<string, any>>; currentStage: { code: string; label: string } | null; stageHistory: Array<Record<string, any>> }> {
  const caseRow = await queryCaseContextRow(client, caseId, tenantId)
  const currentStageCode = caseRow?.stage_code ? canonicalBusinessStage(caseRow.stage_code) : ''
  const currentStage = currentStageCode
    ? { code: currentStageCode, label: getBusinessStageLabel(currentStageCode) }
    : null
  const stageHistory = await listCaseStageHistory(client, caseId, tenantId)

  const requestedType = String(options.type || '').trim().toUpperCase()
  const pageSize = Math.min(Math.max(Number(options.size) || 100, 1), 200)
  const page = Math.max(Number(options.page) || 1, 1)

  let events: Array<Record<string, any>> = []

  if (await hasTable(client, 'tenant_app.case_timeline')) {
    const columns = await listExistingColumns(client, 'tenant_app', 'case_timeline', [
      'id',
      'case_id',
      'type',
      'title',
      'summary',
      'source_type',
      'source_id',
      'operator_id',
      'operator_name',
      'occurred_at',
      'sensitive',
      'extra',
      'created_at',
    ])
    const params: any[] = [caseId, tenantId]
    let whereSql = 'WHERE case_id = $1 AND tenant_id = $2'
    if (requestedType) {
      params.push(requestedType)
      whereSql += ` AND UPPER(COALESCE(type, '')) = $3`
    }
    const { rows } = await client.query(
      `SELECT id,
              case_id,
              ${columns.has('type') ? 'type' : `'NOTE_CREATED'::text AS type`},
              ${columns.has('title') ? 'title' : `''::text AS title`},
              ${columns.has('summary') ? 'summary' : `''::text AS summary`},
              ${columns.has('source_type') ? 'source_type' : `'CASE'::text AS source_type`},
              ${columns.has('source_id') ? 'source_id' : 'NULL::text AS source_id'},
              ${columns.has('operator_id') ? 'operator_id' : 'NULL::text AS operator_id'},
              ${columns.has('operator_name') ? 'operator_name' : 'NULL::text AS operator_name'},
              ${columns.has('occurred_at') ? 'occurred_at' : 'NOW() AS occurred_at'},
              ${columns.has('sensitive') ? 'sensitive' : 'FALSE AS sensitive'},
              ${columns.has('extra') ? 'extra' : 'NULL::jsonb AS extra'},
              ${columns.has('created_at') ? 'created_at' : 'NOW() AS created_at'}
         FROM tenant_app.case_timeline
         ${whereSql}
        ORDER BY occurred_at DESC, created_at DESC`,
      params,
    )
    events = (rows || []).map(mapCaseTimelineRow)

    const stageDataEvents = readStageDataTimelineEvents(caseId, caseRow?.stage_data)
      .filter((item) => !requestedType || item.type === requestedType)
      .filter((item) => !events.find((row) => row.eventId === item.eventId))
    if (stageDataEvents.length) {
      events = [...events, ...stageDataEvents].sort((left, right) => {
        return new Date(right.occurredAt || 0).getTime() - new Date(left.occurredAt || 0).getTime()
      })
    }
  }

  if (!events.length) {
    events = await buildFallbackTimelineEvents(client, caseId, tenantId, caseRow)
    if (requestedType) events = events.filter((item) => String(item.type || '').toUpperCase() === requestedType)
  }

  const start = (page - 1) * pageSize
  return {
    events: events.slice(start, start + pageSize),
    currentStage,
    stageHistory,
  }
}

async function getCaseTimelineEventDetail(client: any, caseId: string, tenantId: string, eventId: string): Promise<Record<string, any> | null> {
  if (await hasTable(client, 'tenant_app.case_timeline')) {
    const columns = await listExistingColumns(client, 'tenant_app', 'case_timeline', [
      'id',
      'case_id',
      'type',
      'title',
      'summary',
      'source_type',
      'source_id',
      'operator_id',
      'operator_name',
      'occurred_at',
      'sensitive',
      'extra',
      'created_at',
    ])
    const { rows } = await client.query(
      `SELECT id,
              case_id,
              ${columns.has('type') ? 'type' : `'NOTE_CREATED'::text AS type`},
              ${columns.has('title') ? 'title' : `''::text AS title`},
              ${columns.has('summary') ? 'summary' : `''::text AS summary`},
              ${columns.has('source_type') ? 'source_type' : `'CASE'::text AS source_type`},
              ${columns.has('source_id') ? 'source_id' : 'NULL::text AS source_id'},
              ${columns.has('operator_id') ? 'operator_id' : 'NULL::text AS operator_id'},
              ${columns.has('operator_name') ? 'operator_name' : 'NULL::text AS operator_name'},
              ${columns.has('occurred_at') ? 'occurred_at' : 'NOW() AS occurred_at'},
              ${columns.has('sensitive') ? 'sensitive' : 'FALSE AS sensitive'},
              ${columns.has('extra') ? 'extra' : 'NULL::jsonb AS extra'},
              ${columns.has('created_at') ? 'created_at' : 'NOW() AS created_at'}
         FROM tenant_app.case_timeline
        WHERE id = $1 AND case_id = $2 AND tenant_id = $3
        LIMIT 1`,
      [eventId, caseId, tenantId],
    )
    if (rows[0]) {
      return { ...mapCaseTimelineRow(rows[0]), requestId: null, resultCode: 'OK' }
    }
  }

  const caseRow = await queryCaseContextRow(client, caseId, tenantId)
  const events = await buildFallbackTimelineEvents(client, caseId, tenantId, caseRow)
  const hit = events.find((item) => item.eventId === eventId)
  return hit ? { ...hit, requestId: null, resultCode: 'OK' } : null
}

async function appendTimelineMilestoneToCaseStageData(
  client: any,
  caseId: string,
  tenantId: string,
  event: Record<string, any>,
): Promise<boolean> {
  const columns = await listExistingColumns(client, 'tenant_app', 'cases', ['stage_data'])
  if (!columns.has('stage_data')) return false

  const { rows } = await client.query(
    `SELECT stage_data FROM tenant_app.cases WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
    [caseId, tenantId],
  )
  if (!rows[0]) return false

  const stageData = parseJsonSafe<Record<string, any>>(rows[0].stage_data, {})
  const rawItems = Array.isArray(stageData.timelineMilestones)
    ? stageData.timelineMilestones
    : Array.isArray(stageData.timeline_milestones)
      ? stageData.timeline_milestones
      : []

  stageData.timelineMilestones = [event, ...rawItems]
  delete stageData.timeline_milestones

  await client.query(
    `UPDATE tenant_app.cases SET stage_data = $3::jsonb WHERE id = $1 AND tenant_id = $2`,
    [caseId, tenantId, JSON.stringify(stageData)],
  )
  return true
}

async function insertCaseTimelineEvent(
  client: any,
  req: IncomingMessage,
  tenantId: string,
  event: {
    eventId: string
    caseId: string
    type: string
    title: string
    summary?: string | null
    sourceType?: string | null
    sourceId?: string | null
    occurredAt?: string | null
    sensitive?: boolean
    extra?: Record<string, unknown> | null
  },
): Promise<boolean> {
  if (!(await hasTable(client, 'tenant_app.case_timeline'))) return false

  const columns = await listExistingColumns(client, 'tenant_app', 'case_timeline', [
    'id',
    'tenant_id',
    'case_id',
    'type',
    'title',
    'summary',
    'source_type',
    'source_id',
    'operator_id',
    'operator_name',
    'occurred_at',
    'sensitive',
    'extra',
    'created_at',
  ])

  const payload = extractJwtPayload(req) || {}
  const operatorId = payload?.user_id || payload?.sub || 'system'
  const operatorName = payload?.display_name || operatorId

  const insertColumns = ['id', 'tenant_id', 'case_id', 'type']
  const insertValues: any[] = [event.eventId, tenantId, event.caseId, event.type]
  const placeholders = ['$1', '$2', '$3', '$4']
  let idx = 5

  const pushColumn = (columnName: string, value: any, cast?: string) => {
    if (!columns.has(columnName)) return
    insertColumns.push(columnName)
    insertValues.push(value)
    placeholders.push(`$${idx}${cast || ''}`)
    idx += 1
  }

  pushColumn('title', event.title)
  pushColumn('summary', event.summary || event.title)
  pushColumn('source_type', event.sourceType || 'CASE')
  pushColumn('source_id', event.sourceId || event.caseId)
  pushColumn('operator_id', operatorId)
  pushColumn('operator_name', operatorName)
  pushColumn('occurred_at', event.occurredAt || new Date().toISOString())
  pushColumn('sensitive', !!event.sensitive)
  pushColumn('extra', event.extra ? JSON.stringify(event.extra) : null, '::jsonb')
  pushColumn('created_at', new Date().toISOString())

  await client.query(
    `INSERT INTO tenant_app.case_timeline (${insertColumns.join(', ')}) VALUES (${placeholders.join(', ')})`,
    insertValues,
  )
  return true
}

async function queryCaseFundSummary(client: any, caseId: string, tenantId: string): Promise<Record<string, any>> {
  const caseRow = await queryCaseContextRow(client, caseId, tenantId)
  const principalAmount = Number(caseRow?.principal_amount || 0)

  let totalReceived = 0
  let totalAllocated = 0
  let totalPending = 0
  let totalReturned = 0
  let totalExpenses = 0
  let lastTransactionAt: string | null = null
  let lastAllocationAt: string | null = null

  const hasCaseFundTransactions = await hasTable(client, 'tenant_app.case_fund_transactions')
  const hasCaseFundAllocations = await hasTable(client, 'tenant_app.case_fund_allocations')
  const hasLegacyFundTransactions = !hasCaseFundTransactions && await hasTable(client, 'tenant_app.fund_transactions')
  const hasLegacyFundAllocations = !hasCaseFundAllocations && await hasTable(client, 'tenant_app.fund_allocations')

  if (hasCaseFundTransactions) {
    const { rows } = await client.query(
      `SELECT COALESCE(SUM(CASE
                              WHEN LOWER(COALESCE(type, '')) IN ('court_transfer','debtor_payment','auction_proceed','settlement_payment','property_offset','other_income','received')
                                AND UPPER(COALESCE(status, '')) IN ('CONFIRMED','COMPLETED')
                              THEN amount ELSE 0 END), 0)::numeric AS total_received,
              COALESCE(SUM(CASE
                              WHEN UPPER(COALESCE(status, '')) IN ('PENDING','PENDING_CONFIRM')
                              THEN amount ELSE 0 END), 0)::numeric AS total_pending,
              COALESCE(SUM(CASE
                              WHEN LOWER(COALESCE(type, '')) IN ('returned','refund')
                              THEN amount ELSE 0 END), 0)::numeric AS total_returned,
              COALESCE(SUM(CASE
                              WHEN LOWER(COALESCE(type, '')) NOT IN ('court_transfer','debtor_payment','auction_proceed','settlement_payment','property_offset','other_income','received','returned','refund')
                                AND UPPER(COALESCE(status, '')) IN ('CONFIRMED','COMPLETED')
                              THEN amount ELSE 0 END), 0)::numeric AS total_expenses,
              MAX(occurred_at) AS last_tx
         FROM tenant_app.case_fund_transactions
        WHERE case_id = $1 AND tenant_id = $2`,
      [caseId, tenantId],
    )
    const row = rows[0] || {}
    totalReceived = Number(row.total_received || 0)
    totalPending = Number(row.total_pending || 0)
    totalReturned = Number(row.total_returned || 0)
    totalExpenses = Number(row.total_expenses || 0)
    lastTransactionAt = isoOrNull(row.last_tx)
  } else if (hasLegacyFundTransactions) {
    const { rows } = await client.query(
      `SELECT COALESCE(SUM(CASE
                              WHEN LOWER(COALESCE(type, '')) != 'refund'
                                AND UPPER(COALESCE(status, '')) IN ('CONFIRMED','COMPLETED')
                              THEN amount ELSE 0 END), 0)::numeric AS total_received,
              COALESCE(SUM(CASE
                              WHEN UPPER(COALESCE(status, '')) = 'PENDING'
                              THEN amount ELSE 0 END), 0)::numeric AS total_pending,
              COALESCE(SUM(CASE
                              WHEN LOWER(COALESCE(type, '')) = 'refund'
                                AND UPPER(COALESCE(status, '')) IN ('CONFIRMED','COMPLETED')
                              THEN amount ELSE 0 END), 0)::numeric AS total_returned,
              MAX(occurred_at) AS last_tx
         FROM tenant_app.fund_transactions
        WHERE case_id = $1`,
      [caseId],
    )
    const row = rows[0] || {}
    totalReceived = Number(row.total_received || 0)
    totalPending = Number(row.total_pending || 0)
    totalReturned = Number(row.total_returned || 0)
    totalExpenses = 0
    lastTransactionAt = isoOrNull(row.last_tx)
  }

  if (hasCaseFundAllocations) {
    const { rows } = await client.query(
      `SELECT COALESCE(SUM(amount), 0)::numeric AS total_allocated,
              MAX(created_at) AS last_alloc
         FROM tenant_app.case_fund_allocations
        WHERE case_id = $1 AND tenant_id = $2`,
      [caseId, tenantId],
    )
    totalAllocated = Number(rows[0]?.total_allocated || 0)
    lastAllocationAt = isoOrNull(rows[0]?.last_alloc)
  } else if (hasLegacyFundAllocations) {
    const { rows } = await client.query(
      `SELECT COALESCE(SUM(amount), 0)::numeric AS total_allocated,
              MAX(created_at) AS last_alloc
         FROM tenant_app.fund_allocations
        WHERE case_id = $1`,
      [caseId],
    )
    totalAllocated = Number(rows[0]?.total_allocated || 0)
    lastAllocationAt = isoOrNull(rows[0]?.last_alloc)
  }

  let interestReceivable = 0
  if (await hasTable(client, 'tenant_app.case_interest_calc_runs')) {
    try {
      const { rows } = await client.query(
        `SELECT grand_total, total_paid
           FROM tenant_app.case_interest_calc_runs
          WHERE case_id = $1 AND tenant_id = $2 AND UPPER(COALESCE(status, '')) = 'CONFIRMED'
          ORDER BY created_at DESC
          LIMIT 1`,
        [caseId, tenantId],
      )
      if (rows[0]) {
        interestReceivable = Math.max(0, Number(rows[0].grand_total || 0) - Number(rows[0].total_paid || 0) - totalReceived)
      }
    } catch (err: any) {
      if (!isSchemaMissingError(err)) throw err
    }
  }

  const recoveryRate = principalAmount > 0 ? Math.min(Math.round(totalReceived / principalAmount * 100), 100) : 0

  return {
    caseId,
    totalReceived,
    totalAllocated,
    totalPending,
    totalReturned,
    totalExpenses,
    principalAmount,
    recoveryRate,
    interestReceivable,
    currency: 'CNY',
    lastTransactionAt,
    lastAllocationAt,
  }
}

async function handleUpdateUserRole(req: IncomingMessage, userId: string, res: ServerResponse) {
  const body = await parseBody(req)
  const roleCode = ((body as any).roleCode || '').trim()
  if (!roleCode) return json(res, 400, { code: 'BAD_REQUEST', message: 'roleCode is required' })
  const tenantId = extractTenantId(req)
  if (!tenantId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await setTenantContext(client, req)
    const { rows } = await client.query("SELECT tenant_id, user_id, display_name FROM tenant_app.tenant_users WHERE user_id=$1 AND tenant_id=$2", [userId, tenantId])
    if (!rows.length) {
      await client.query('ROLLBACK')
      return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
    }
    const { rows: roleRows } = await client.query(
      "SELECT id, role_code FROM tenant_app.roles WHERE tenant_id=$1 AND LOWER(role_code)=LOWER($2) LIMIT 1",
      [tenantId, roleCode]
    )
    if (!roleRows.length) {
      await client.query('ROLLBACK')
      return json(res, 400, { code: 'BAD_REQUEST', message: `Invalid roleCode: ${roleCode}` })
    }
    const roleId = roleRows[0].id
    const persistedRoleCode = roleRows[0].role_code
    await client.query("UPDATE tenant_app.tenant_users SET role_code=$1 WHERE user_id=$2 AND tenant_id=$3", [persistedRoleCode, userId, tenantId])
    await client.query("DELETE FROM tenant_app.user_roles WHERE tenant_id=$1 AND user_id=$2", [tenantId, userId])
    await client.query("INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id, created_at) VALUES ($1,$2,$3,$4,NOW())", [`UR-${genId(8)}`, tenantId, userId, roleId])
    await client.query('COMMIT')
    json(res, 200, { code: 'OK', data: { userId, roleCode: persistedRoleCode, displayName: rows[0].display_name, message: '角色已更新' } })
  } catch (err: any) {
    await client.query('ROLLBACK').catch(() => {})
    handleApiError(res, err)
  }
  finally { client.release() }
}

// ── Tenant User Management: List ──
async function handleListTenantUsers(req: IncomingMessage, res: ServerResponse) {
  const tenantId = extractTenantId(req)
  if (!tenantId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
  if (tenantId === DEV_PREVIEW_TENANT.tenantId) {
    return json(res, 200, { code: 'OK', data: {
      items: [{
        userId: 'U-DEMO-ADMIN',
        displayName: '示例管理员',
        loginName: 'admin',
        roleCode: 'TEAM_LEAD',
        loginEnabled: true,
        status: 'ACTIVE',
        lastLoginAt: null,
        createdAt: null,
      }],
      total: 1,
      pageNo: 1,
      pageSize: 50,
    } })
  }
  let client: PoolClient | null = null
  try {
    client = await pool.connect()
    const db = client as PoolClient
    await setTenantContext(db, req)
    const { rows } = await db.query(
      `SELECT user_id, display_name, login_name, role_code, status, last_login_at, created_at
       FROM tenant_app.tenant_users WHERE tenant_id = $1 ORDER BY created_at ASC`, [tenantId])
    const items = rows.map((r: any) => ({
      userId: r.user_id, displayName: r.display_name, loginName: r.login_name,
      roleCode: r.role_code, loginEnabled: !!String(r.login_name || '').trim(), status: r.status || 'ACTIVE',
      lastLoginAt: r.last_login_at?.toISOString() ?? null, createdAt: r.created_at?.toISOString() ?? null
    }))
    json(res, 200, { code: 'OK', data: { items, total: items.length, pageNo: 1, pageSize: 50 } })
  } catch (err: any) {
    if (isDbOfflineError(err) && tenantId === DEV_PREVIEW_TENANT.tenantId) {
      return json(res, 200, { code: 'OK', data: {
        items: [{
          userId: 'U-DEMO-ADMIN',
          displayName: '示例管理员',
          loginName: 'admin',
          roleCode: 'TEAM_LEAD',
          loginEnabled: true,
          status: 'ACTIVE',
          lastLoginAt: null,
          createdAt: null,
        }],
        total: 1,
        pageNo: 1,
        pageSize: 50,
      } })
    }
    handleApiError(res, err)
  }
  finally { client?.release() }
}

// ── Tenant User Management: Create ──
async function handleCreateTenantUser(req: IncomingMessage, res: ServerResponse) {
  const tenantId = extractTenantId(req)
  if (!tenantId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
  const body = await parseBody(req)
  const displayName = (body.displayName || '').trim()
  const loginName = (body.loginName || '').trim()
  const password = (body.password || '').trim()
  const roleCode = (body.roleCode || 'case_operator').trim()
  if (!displayName || !loginName || !password)
    return json(res, 400, { code: 'BAD_REQUEST', message: '姓名、登录名、密码不能为空' })
  if (password.length < 6)
    return json(res, 400, { code: 'BAD_REQUEST', message: '密码至少6位' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await setTenantContext(client, req)
    // Check duplicate loginName in same tenant
    const { rows: dup } = await client.query(
      'SELECT user_id FROM tenant_app.tenant_users WHERE tenant_id=$1 AND login_name=$2', [tenantId, loginName])
    if (dup.length) {
      await client.query('ROLLBACK')
      return json(res, 400, { code: 'BAD_REQUEST', message: `登录名 "${loginName}" 已存在` })
    }
    const userId = `U-${tenantId}-${genId(4)}`
    const hash = bcrypt.hashSync(password, 10)
    await client.query(
      `INSERT INTO tenant_app.tenant_users (id, tenant_id, user_id, display_name, login_name, password_hash, role_code, status, created_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, 'ACTIVE', NOW())`,
      [tenantId, userId, displayName, loginName, hash, roleCode])
    await client.query('COMMIT')
    console.log(`[api] tenant-user-create: ${userId} login=${loginName} tenant=${tenantId}`)
    json(res, 200, { code: 'OK', data: { userId, displayName, loginName, roleCode, status: 'ACTIVE' } })
  } catch (err: any) {
    await client.query('ROLLBACK').catch(() => {})
    handleApiError(res, err)
  } finally { client.release() }
}

// ── Tenant User Management: Update Status ──
async function handleUpdateUserStatus(req: IncomingMessage, userId: string, res: ServerResponse) {
  const body = await parseBody(req)
  const status = (body.status || '').trim()
  if (!['ACTIVE', 'DISABLED'].includes(status))
    return json(res, 400, { code: 'BAD_REQUEST', message: 'status must be ACTIVE or DISABLED' })
  const tenantId = extractTenantId(req)
  if (!tenantId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
  const client = await pool.connect()
  try {
    await setTenantContext(client, req)
    const { rowCount } = await client.query(
      'UPDATE tenant_app.tenant_users SET status=$1 WHERE user_id=$2 AND tenant_id=$3', [status, userId, tenantId])
    if (!rowCount) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
    json(res, 200, { code: 'OK', data: { userId, status, message: '状态已更新' } })
  } catch (err: any) { handleApiError(res, err) }
  finally { client.release() }
}

// ── Tenant User Management: Reset Password ──
async function handleResetTenantUserPassword(req: IncomingMessage, userId: string, res: ServerResponse) {
  const body = await parseBody(req)
  const newPassword = (body.newPassword || '').trim()
  if (!newPassword || newPassword.length < 6)
    return json(res, 400, { code: 'BAD_REQUEST', message: '密码至少6位' })
  const tenantId = extractTenantId(req)
  if (!tenantId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
  const client = await pool.connect()
  try {
    await setTenantContext(client, req)
    const hash = bcrypt.hashSync(newPassword, 10)
    const { rowCount } = await client.query(
      `UPDATE tenant_app.tenant_users
       SET password_hash = $1,
           password_changed_at = NOW(),
           must_reset_password = FALSE,
           password_reset_required_at = NULL,
           password_reset_required_by = NULL
       WHERE user_id = $2 AND tenant_id = $3`, [hash, userId, tenantId])
    if (!rowCount) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
    console.log(`[api] tenant-user-reset-pwd: ${userId}`)
    json(res, 200, { code: 'OK', data: { userId, message: '密码已重置' } })
  } catch (err: any) { handleApiError(res, err) }
  finally { client.release() }
}

function platformApiMiddleware(): Plugin {
  return {
    name: 'platform-api-middleware',
    configureServer(server: ViteDevServer) {
      if (SHOULD_BYPASS_LOCAL_API_MIDDLEWARE) {
        console.log(`[platform-api-mw] bypassed for remote target ${API_PROXY_TARGET}`)
        return
      }
      console.log('[platform-api-mw] ✅ Plugin loaded')
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const url = req.url || '', m = req.method || ''

        // ── Public APIs (no auth required) ──
        if (m === 'GET' && url.startsWith('/api/public/tenants/check'))
          return void handleCheckTenant(url, res)
        if (m === 'POST' && /^\/api\/public\/trial-apply\/?$/.test(url))
          return void handleTrialApply(req, res)

        // ── Auth: Team Login (POST /api/auth/login) ──
        if (m === 'POST' && /^\/api\/auth\/login\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const { username, password: pwd, tenantSlug } = body
            if (!username || !pwd) return json(res, 400, { code: 'BAD_REQUEST', message: 'username and password required' })
            const reservedHostSlugs = new Set(['www', 'api', 'admin', 'platform', 'open', 'public', 'static', 'assets', 'mail', 'm', 'app', 'support', 'help', 'docs', 'legalcoop', 'root', 'system', 'superadmin', 'login', 'logout', 'register', 'gateway', 'institution', 'tenant', 'case', 'cases', 'user', 'users', 'settings'])
            const resolveTenantSlugFromRequestHost = (request: IncomingMessage) => {
              const forwardedHost = Array.isArray(request.headers?.['x-forwarded-host'])
                ? request.headers['x-forwarded-host'][0]
                : request.headers?.['x-forwarded-host']
              const rawHost = String(forwardedHost || request.headers?.host || '').split(',')[0]?.trim().toLowerCase() || ''
              const hostname = rawHost.replace(/^https?:\/\//, '').split('/')[0]?.replace(/:\d+$/, '') || ''
              if (!hostname) return ''
              const parts = hostname.split('.').filter(Boolean)
              if (parts.length >= 3 && parts.slice(-2).join('.') === 'legalcoop.cn') {
                const sub = parts[0] || ''
                return sub && !reservedHostSlugs.has(sub) ? sub : ''
              }
              if (parts.length === 2 && parts[1] === 'localhost') {
                const sub = parts[0] || ''
                return sub && !reservedHostSlugs.has(sub) ? sub : ''
              }
              return ''
            }
            const parseLoginIdentity = (rawUsername: unknown, explicitTenantSlug: unknown) => {
              const userInput = String(rawUsername || '').trim()
              const slugInput = String(explicitTenantSlug || '').trim().toLowerCase() || ''
              if (!userInput) return { error: { code: 'BAD_REQUEST', message: 'username and password required' } }
              const dotIdx = userInput.lastIndexOf('.')
              if (dotIdx > 0 && dotIdx < userInput.length - 1) {
                const loginName = userInput.slice(0, dotIdx).trim()
                const slugFromUser = userInput.slice(dotIdx + 1).trim().toLowerCase()
                if (!loginName || !slugFromUser) {
                  return { error: { code: 'BAD_REQUEST', message: 'invalid username format' } }
                }
                if (slugInput && slugInput !== slugFromUser) {
                  return { error: { code: 'TENANT_SLUG_CONFLICT', message: 'username slug and tenantSlug mismatch' } }
                }
                return { loginName, tenantSlug: slugFromUser }
              }
              return { loginName: userInput, tenantSlug: slugInput }
            }
            const requestTenantSlug = resolveTenantSlugFromRequestHost(req)
            const identity = parseLoginIdentity(username, tenantSlug || requestTenantSlug)
            if ('error' in identity) return json(res, 400, identity.error)
            if (!identity.tenantSlug) {
              return json(res, 400, { code: 'TENANT_SLUG_REQUIRED', message: '请使用 username.tenantSlug 登录，或传入 tenantSlug' })
            }
            let client: any = null
            try {
              client = await pool.connect()
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              const { rows: tenantRows } = await client.query(
                'SELECT id, slug, name, status FROM platform_app.tenants WHERE LOWER(slug) = LOWER($1) LIMIT 1',
                [identity.tenantSlug],
              )
              if (!tenantRows.length) {
                try {
                  await writePlatformLoginLog(client, req, {
                    entryType: 'tenant',
                    username: `${identity.loginName}.${identity.tenantSlug}`,
                    loginMethod: 'password',
                    result: 'FAILED',
                    failReason: '团队不存在或未启用',
                    tenantId: `slug:${identity.tenantSlug}`,
                    tenantName: identity.tenantSlug || null,
                  })
                } catch {}
                return json(res, 404, { code: 'TENANT_NOT_FOUND', message: '当前访问的团队不存在或未启用' })
              }
              const tenant = tenantRows[0]
              if (tenant.status !== 'ACTIVE') {
                try {
                  await writePlatformLoginLog(client, req, {
                    entryType: 'tenant',
                    username: `${identity.loginName}.${identity.tenantSlug}`,
                    loginMethod: 'password',
                    result: 'FAILED',
                    failReason: '团队已停用',
                    tenantId: tenant.id,
                    tenantName: tenant.name || tenant.slug || null,
                  })
                } catch {}
                return json(res, 403, { code: 'TENANT_INACTIVE', message: '当前团队已停用' })
              }
              const { rows } = await client.query(
                `SELECT user_id, login_name, display_name, password_hash, role_code, status, tenant_id, must_reset_password
                   FROM tenant_app.tenant_users
                  WHERE LOWER(login_name) = LOWER($1)
                    AND tenant_id = $2
                  LIMIT 1`,
                [identity.loginName, tenant.id],
              )
              if (!rows.length) {
                try {
                  await writePlatformLoginLog(client, req, {
                    entryType: 'tenant',
                    username: `${identity.loginName}.${identity.tenantSlug}`,
                    loginMethod: 'password',
                    result: 'FAILED',
                    failReason: '用户名或密码错误',
                    tenantId: tenant.id,
                    tenantName: tenant.name || tenant.slug || null,
                  })
                } catch {}
                return json(res, 401, { code: 'UNAUTHORIZED', message: '用户名或密码错误' })
              }
              const user = rows[0]
              if (user.status !== 'ACTIVE') {
                try {
                  await writePlatformLoginLog(client, req, {
                    entryType: 'tenant', userId: user.user_id, username: `${identity.loginName}.${identity.tenantSlug}`,
                    loginMethod: 'password', result: 'FAILED', failReason: '账号已被禁用',
                    tenantId: user.tenant_id, tenantName: tenant.name || tenant.slug || null,
                  })
                } catch {}
                return json(res, 403, { code: 'FORBIDDEN', message: '账号已被禁用' })
              }
              const match = bcrypt.compareSync(pwd, user.password_hash)
              if (!match) {
                try {
                  await writePlatformLoginLog(client, req, {
                    entryType: 'tenant', userId: user.user_id, username: `${identity.loginName}.${identity.tenantSlug}`,
                    loginMethod: 'password', result: 'FAILED', failReason: '用户名或密码错误',
                    tenantId: user.tenant_id, tenantName: tenant.name || tenant.slug || null,
                  })
                } catch {}
                return json(res, 401, { code: 'UNAUTHORIZED', message: '用户名或密码错误' })
              }
              // Generate mock JWT (base64 header.payload.signature)
              const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
              const payload = Buffer.from(JSON.stringify({
                sub: user.user_id, user_id: user.user_id, tenant_id: user.tenant_id,
                tenant_slug: tenant.slug || identity.tenantSlug,
                role_code: user.role_code, display_name: user.display_name,
                tenant_name: tenant.name || tenant.slug || '',
                must_reset_password: !!user.must_reset_password,
                iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 86400,
              })).toString('base64url')
              const accessToken = devSignJwt(header, payload)
              const refreshToken = 'RT-' + genId(32)
              // Update last_login_at
              await client.query('UPDATE tenant_app.tenant_users SET last_login_at = NOW() WHERE user_id = $1 AND tenant_id = $2', [user.user_id, user.tenant_id])
              try {
                await writePlatformLoginLog(client, req, {
                  entryType: 'tenant', userId: user.user_id, username: `${identity.loginName}.${tenant.slug || identity.tenantSlug}`,
                  loginMethod: 'password', result: 'SUCCESS',
                  tenantId: user.tenant_id, tenantName: tenant.name || tenant.slug || null,
                })
              } catch {}
              console.log(`[mw] auth/login: ${user.login_name} -> tenant=${user.tenant_id} role=${user.role_code}`)
              json(res, 200, { accessToken, refreshToken, mustResetPassword: !!user.must_reset_password })
            } catch (err: any) {
              if (isDbOfflineError(err) && username === 'admin' && pwd === 'admin123' && isDevPreviewSlug(identity.tenantSlug)) {
                const accessToken = buildPreviewJwt('U-DEMO-ADMIN', 'team_lead', '示例管理员')
                const refreshToken = 'RT-' + genId(32)
                return json(res, 200, { accessToken, refreshToken, mustResetPassword: false })
              }
              console.error('[mw] auth/login error:', err.message)
              handleApiError(res, err)
            } finally { client?.release?.() }
          })()
          return
        }

        // ── Auth: Refresh token (POST /api/auth/refresh) ──
        if (m === 'POST' && /^\/api\/auth\/refresh\/?$/.test(url)) {
          // Simple mock: always return a new token
          const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
          const payload = Buffer.from(JSON.stringify({
            sub: 'refreshed', user_id: 'refreshed',
            iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 86400,
          })).toString('base64url')
          const sig = Buffer.from('mock-refresh-' + genId(8)).toString('base64url')
          json(res, 200, { accessToken: `${header}.${payload}.${sig}` })
          return
        }

        // ── Auth: Change password (POST /api/auth/change-password) ──
        if (m === 'POST' && /^\/api\/auth\/change-password\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const { currentPassword, newPassword } = body as any
            if (!newPassword) return json(res, 400, { code: 'BAD_REQUEST', message: '请填写新密码' })
            if (newPassword.length < 6) return json(res, 400, { code: 'BAD_REQUEST', message: '新密码至少 6 位' })
            const userId = extractUserId(req)
            const tenantId = extractTenantId(req)
            if (!userId || !tenantId) return json(res, 401, { code: 'UNAUTHORIZED', message: '未登录' })
            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              const { rows } = await client.query(
                'SELECT password_hash, must_reset_password FROM tenant_app.tenant_users WHERE user_id = $1 AND tenant_id = $2',
                [userId, tenantId]
              )
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
              const mustReset = !!rows[0].must_reset_password
              if (!mustReset) {
                if (!currentPassword) return json(res, 400, { code: 'BAD_REQUEST', message: '请填写当前密码和新密码' })
                const match = bcrypt.compareSync(currentPassword, rows[0].password_hash)
                if (!match) return json(res, 400, { code: 'BAD_REQUEST', message: '当前密码不正确' })
              }
              const newHash = bcrypt.hashSync(newPassword, 10)
              await client.query(
                `UPDATE tenant_app.tenant_users
                 SET password_hash = $1,
                     password_changed_at = NOW(),
                     must_reset_password = FALSE,
                     password_reset_required_at = NULL,
                     password_reset_required_by = NULL
                 WHERE user_id = $2 AND tenant_id = $3`,
                [newHash, userId, tenantId]
              )
              console.log(`[mw] change-password: user=${userId} tenant=${tenantId}`)
              json(res, 200, {
                code: 'OK',
                message: mustReset ? '密码修改成功，已解除强制改密要求' : '密码修改成功',
                mustResetPasswordCleared: true,
              })
            } catch (err: any) {
              console.error('[mw] change-password error:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Auth: Set security question (POST /api/auth/set-security-question) ──
        if (m === 'POST' && /^\/api\/auth\/set-security-question\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const { question, answer, currentPassword } = body as any
            if (!question?.trim() || !answer?.trim()) return json(res, 400, { code: 'BAD_REQUEST', message: '请填写安全问题和答案' })
            if (!currentPassword) return json(res, 400, { code: 'BAD_REQUEST', message: '请输入当前密码以验证身份' })
            const userId = extractUserId(req)
            const tenantId = extractTenantId(req)
            if (!userId || !tenantId) return json(res, 401, { code: 'UNAUTHORIZED', message: '未登录' })
            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              const { rows } = await client.query(
                'SELECT password_hash FROM tenant_app.tenant_users WHERE user_id = $1 AND tenant_id = $2',
                [userId, tenantId]
              )
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
              const match = bcrypt.compareSync(currentPassword, rows[0].password_hash)
              if (!match) return json(res, 400, { code: 'BAD_REQUEST', message: '密码不正确' })
              const answerHash = bcrypt.hashSync(answer.trim().toLowerCase(), 10)
              await client.query(
                'UPDATE tenant_app.tenant_users SET security_question = $1, security_answer_hash = $2 WHERE user_id = $3 AND tenant_id = $4',
                [question.trim(), answerHash, userId, tenantId]
              )
              console.log(`[mw] set-security-question: user=${userId}`)
              json(res, 200, { code: 'OK', message: '安全问题设置成功' })
            } catch (err: any) {
              console.error('[mw] set-security-question error:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Auth: Get security question for password recovery (POST /api/auth/forgot/get-question) ──
        if (m === 'POST' && /^\/api\/auth\/forgot\/get-question\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const { username, tenantSlug } = body as any
            if (!username?.trim()) return json(res, 400, { code: 'BAD_REQUEST', message: '请输入用户名' })
            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              let q = `SELECT tu.user_id, tu.security_question
                        FROM tenant_app.tenant_users tu
                        JOIN platform_app.tenants t ON t.id = tu.tenant_id
                        WHERE tu.login_name = $1`
              const params: string[] = [username.trim()]
              if (tenantSlug) { q += ' AND t.slug = $2'; params.push(tenantSlug) }
              q += ' LIMIT 1'
              const { rows } = await client.query(q, params)
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
              if (!rows[0].security_question) return json(res, 404, { code: 'NO_QUESTION', message: '该用户未设置安全问题，请联系管理员重置密码' })
              json(res, 200, { code: 'OK', data: { userId: rows[0].user_id, question: rows[0].security_question } })
            } catch (err: any) {
              console.error('[mw] forgot/get-question error:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Auth: Verify answer and reset password (POST /api/auth/forgot/verify-and-reset) ──
        if (m === 'POST' && /^\/api\/auth\/forgot\/verify-and-reset\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const { username, tenantSlug, answer, newPassword } = body as any
            if (!username?.trim() || !answer?.trim() || !newPassword) return json(res, 400, { code: 'BAD_REQUEST', message: '请填写所有字段' })
            if (newPassword.length < 6) return json(res, 400, { code: 'BAD_REQUEST', message: '新密码至少 6 位' })
            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              let q = `SELECT tu.user_id, tu.tenant_id, tu.security_answer_hash
                        FROM tenant_app.tenant_users tu
                        JOIN platform_app.tenants t ON t.id = tu.tenant_id
                        WHERE tu.login_name = $1`
              const params: string[] = [username.trim()]
              if (tenantSlug) { q += ' AND t.slug = $2'; params.push(tenantSlug) }
              q += ' LIMIT 1'
              const { rows } = await client.query(q, params)
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
              if (!rows[0].security_answer_hash) return json(res, 400, { code: 'BAD_REQUEST', message: '未设置安全问题' })
              const match = bcrypt.compareSync(answer.trim().toLowerCase(), rows[0].security_answer_hash)
              if (!match) return json(res, 400, { code: 'BAD_REQUEST', message: '安全问题答案不正确' })
              const newHash = bcrypt.hashSync(newPassword, 10)
              await client.query(
                `UPDATE tenant_app.tenant_users
                 SET password_hash = $1,
                     password_changed_at = NOW(),
                     must_reset_password = FALSE,
                     password_reset_required_at = NULL,
                     password_reset_required_by = NULL
                 WHERE user_id = $2 AND tenant_id = $3`,
                [newHash, rows[0].user_id, rows[0].tenant_id]
              )
              console.log(`[mw] forgot/verify-and-reset: user=${rows[0].user_id}`)
              json(res, 200, { code: 'OK', message: '密码重置成功，请使用新密码登录' })
            } catch (err: any) {
              console.error('[mw] forgot/verify-and-reset error:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Auth: Get my email (GET /api/auth/my-email) ──
        if (m === 'GET' && /^\/api\/auth\/my-email\/?$/.test(url)) {
          (async () => {
            const userId = extractUserId(req); const tenantId = extractTenantId(req)
            if (!userId) return json(res, 401, { code: 'UNAUTHORIZED', message: '未登录' })
            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              const { rows } = await client.query(
                'SELECT email FROM tenant_app.tenant_users WHERE user_id = $1 AND tenant_id = $2', [userId, tenantId]
              )
              json(res, 200, { email: rows[0]?.email || '' })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Auth: Set email (POST /api/auth/set-email) ──
        if (m === 'POST' && /^\/api\/auth\/set-email\/?$/.test(url)) {
          (async () => {
            const userId = extractUserId(req); const tenantId = extractTenantId(req)
            if (!userId) return json(res, 401, { code: 'UNAUTHORIZED', message: '未登录' })
            const body = await parseBody(req)
            const { currentPassword, email: newEmail } = body as any
            if (!currentPassword || !newEmail?.trim()) return json(res, 400, { code: 'BAD_REQUEST', message: '请填写密码和邮箱' })

            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              const { rows } = await client.query(
                'SELECT password_hash FROM tenant_app.tenant_users WHERE user_id = $1 AND tenant_id = $2', [userId, tenantId]
              )
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })
              if (!bcrypt.compareSync(currentPassword, rows[0].password_hash)) {
                return json(res, 401, { code: 'WRONG_PASSWORD', message: '当前密码不正确' })
              }
              await client.query(
                'UPDATE tenant_app.tenant_users SET email = $1 WHERE user_id = $2 AND tenant_id = $3',
                [newEmail.trim().toLowerCase(), userId, tenantId]
              )
              console.log(`[mw] set-email: user=${userId} email=${newEmail.trim()}`)
              json(res, 200, { code: 'OK', message: '邮箱绑定成功' })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ═══════════════════════════════════════════════════════════════
        // ── Email Verification Code System (Aliyun DirectMail) ──
        // ═══════════════════════════════════════════════════════════════

        // In-memory code store: email -> { code, purpose, expiresAt, tenantSlug }
        if (!(globalThis as any).__emailCodes) (globalThis as any).__emailCodes = new Map()
        const emailCodes: Map<string, { code: string; purpose: string; expiresAt: number; tenantSlug?: string }> = (globalThis as any).__emailCodes

        // Aliyun DirectMail config
        const DM_ACCESS_KEY_ID = process.env.DM_ACCESS_KEY_ID || ''
        const DM_ACCESS_KEY_SECRET = process.env.DM_ACCESS_KEY_SECRET || ''
        const DM_SENDER = 'noreply@legalcoop.cn'
        // const DM_REGION = 'cn-hangzhou'

        async function sendEmailCode(toEmail: string, code: string): Promise<void> {
          const crypto = await import('node:crypto')
          const https = await import('node:https')

          if (!DM_ACCESS_KEY_ID || !DM_ACCESS_KEY_SECRET) {
            throw new Error('DM email config missing: set DM_ACCESS_KEY_ID and DM_ACCESS_KEY_SECRET')
          }

          // Alibaba Cloud requires RFC3986 encoding (different from standard encodeURIComponent)
          function percentEncode(str: string): string {
            return encodeURIComponent(str)
              .replace(/\+/g, '%20')
              .replace(/\*/g, '%2A')
              .replace(/%7E/g, '~')
          }

          const htmlBody = '<div style="max-width:480px;margin:0 auto;padding:32px;background:#f8fafc;border-radius:12px;font-family:sans-serif">'
            + '<h2 style="color:#4f46e5;margin:0 0 16px">LegalCoop</h2>'
            + '<p style="color:#334155;font-size:15px;margin:0 0 24px">Your verification code:</p>'
            + '<div style="background:#4f46e5;color:white;font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px 24px;border-radius:8px;margin:0 0 24px">' + code + '</div>'
            + '<p style="color:#64748b;font-size:13px;margin:0">Valid for 5 minutes. Ignore if not requested.</p>'
            + '</div>'

          const params: Record<string, string> = {
            Action: 'SingleSendMail',
            AccountName: DM_SENDER,
            ReplyToAddress: 'false',
            AddressType: '1',
            ToAddress: toEmail,
            Subject: 'LegalCoop Verification Code',
            HtmlBody: htmlBody,
            Format: 'JSON',
            Version: '2015-11-23',
            AccessKeyId: DM_ACCESS_KEY_ID,
            SignatureMethod: 'HMAC-SHA1',
            Timestamp: new Date().toISOString().replace(/\.\d{3}Z/, 'Z'),
            SignatureVersion: '1.0',
            SignatureNonce: crypto.randomUUID(),
          }

          // Build signature per Alibaba Cloud spec
          const sortedKeys = Object.keys(params).sort()
          const canonicalized = sortedKeys
            .map(k => `${percentEncode(k)}=${percentEncode(params[k])}`)
            .join('&')
          const stringToSign = `POST&${percentEncode('/')}&${percentEncode(canonicalized)}`
          const signature = crypto.createHmac('sha1', DM_ACCESS_KEY_SECRET + '&')
            .update(stringToSign).digest('base64')

          // Build POST body (use standard encodeURIComponent for body)
          const bodyParams = { ...params, Signature: signature }
          const postBody = Object.entries(bodyParams)
            .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
            .join('&')

          return new Promise((resolve, reject) => {
            const req2 = https.request({
              hostname: 'dm.aliyuncs.com',
              path: '/',
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(postBody) },
            }, (resp) => {
              let data = ''
              resp.on('data', (chunk: Buffer) => data += chunk)
              resp.on('end', () => {
                console.log('[mw] DirectMail response:', data.substring(0, 300))
                if (resp.statusCode === 200) resolve()
                else reject(new Error(`DirectMail error: ${data.substring(0, 300)}`))
              })
            })
            req2.on('error', reject)
            req2.write(postBody)
            req2.end()
          })
        }

        function generateCode(): string {
          return String(Math.floor(100000 + Math.random() * 900000))
        }

        // ── Auth: Send email verification code (POST /api/auth/send-email-code) ──
        if (m === 'POST' && /^\/api\/auth\/send-email-code\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const { email, purpose = 'login', tenantSlug } = body as any
            if (!email?.trim()) return json(res, 400, { code: 'BAD_REQUEST', message: '请输入邮箱地址' })

            // Rate limit: 1 per minute per email
            const cacheKey = `${email.trim().toLowerCase()}_${purpose}`
            const existing = emailCodes.get(cacheKey)
            if (existing && existing.expiresAt > Date.now() && existing.expiresAt - Date.now() > 4 * 60 * 1000) {
              return json(res, 429, { code: 'TOO_FREQUENT', message: '发送太频繁，请稍后再试' })
            }

            // Check email exists in DB
            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              let q = `SELECT tu.user_id FROM tenant_app.tenant_users tu
                        JOIN platform_app.tenants t ON t.id = tu.tenant_id
                        WHERE tu.email = $1 AND tu.status = 'ACTIVE'`
              const params: string[] = [email.trim().toLowerCase()]
              if (tenantSlug) { q += ' AND t.slug = $2'; params.push(tenantSlug) }
              q += ' LIMIT 1'
              const { rows } = await client.query(q, params)
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '该邮箱未绑定任何账号' })

              const code = generateCode()
              emailCodes.set(cacheKey, { code, purpose, expiresAt: Date.now() + 5 * 60 * 1000, tenantSlug })

              // Auto-clear after 5 min
              setTimeout(() => emailCodes.delete(cacheKey), 5 * 60 * 1000)

              try {
                await sendEmailCode(email.trim(), code)
                console.log(`[mw] send-email-code: ${email} purpose=${purpose} code=${code}`)
                json(res, 200, { code: 'OK', message: '验证码已发送到您的邮箱' })
              } catch (emailErr: any) {
                console.error('[mw] send-email-code error:', emailErr.message)
                // Still return OK with code in dev for testing
                json(res, 200, { code: 'OK', message: '验证码已发送到您的邮箱', _devCode: code })
              }
            } catch (err: any) {
              console.error('[mw] send-email-code DB error:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Auth: Email code login (POST /api/auth/email-login) ──
        if (m === 'POST' && /^\/api\/auth\/email-login\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const { email, code: inputCode, tenantSlug } = body as any
            if (!email?.trim() || !inputCode?.trim()) return json(res, 400, { code: 'BAD_REQUEST', message: '请输入邮箱和验证码' })

            const cacheKey = `${email.trim().toLowerCase()}_login`
            const stored = emailCodes.get(cacheKey)
            if (!stored || stored.expiresAt < Date.now()) return json(res, 400, { code: 'EXPIRED', message: '验证码已过期，请重新获取' })
            if (stored.code !== inputCode.trim()) return json(res, 400, { code: 'INVALID', message: '验证码不正确' })

            // Code is valid, delete it
            emailCodes.delete(cacheKey)

            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              let q = `SELECT tu.user_id, tu.login_name, tu.display_name, tu.role_code, tu.status, tu.tenant_id, t.slug, t.name, tu.must_reset_password
                        FROM tenant_app.tenant_users tu
                        JOIN platform_app.tenants t ON t.id = tu.tenant_id
                        WHERE tu.email = $1 AND tu.status = 'ACTIVE'`
              const params: string[] = [email.trim().toLowerCase()]
              if (tenantSlug) { q += ' AND t.slug = $2'; params.push(tenantSlug) }
              q += ' LIMIT 1'
              const { rows } = await client.query(q, params)
              if (!rows.length) {
                try {
                  await writePlatformLoginLog(client, req, {
                    entryType: 'tenant',
                    username: email.trim().toLowerCase(),
                    loginMethod: 'email_code',
                    result: 'FAILED',
                    failReason: '该邮箱未绑定任何账号',
                    tenantId: tenantSlug ? `slug:${tenantSlug}` : null,
                    tenantName: tenantSlug || null,
                  })
                } catch {}
                return json(res, 404, { code: 'NOT_FOUND', message: '该邮箱未绑定任何账号' })
              }

              const user = rows[0]
              // Generate JWT
              const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
              const payload = Buffer.from(JSON.stringify({
                sub: user.user_id, user_id: user.user_id, tenant_id: user.tenant_id,
                role_code: user.role_code, display_name: user.display_name,
                tenant_name: user.name || user.slug || '',
                must_reset_password: !!user.must_reset_password,
                iat: Math.floor(Date.now() / 1e3), exp: Math.floor(Date.now() / 1e3) + 86400,
              })).toString('base64url')
              const accessToken = devSignJwt(header, payload)
              const refreshToken = 'RT-' + genId(32)

              await client.query('UPDATE tenant_app.tenant_users SET last_login_at = NOW() WHERE user_id = $1 AND tenant_id = $2', [user.user_id, user.tenant_id])
              try {
                await writePlatformLoginLog(client, req, {
                  entryType: 'tenant', userId: user.user_id,
                  username: user.login_name || email.trim().toLowerCase(),
                  loginMethod: 'email_code', result: 'SUCCESS',
                  tenantId: user.tenant_id, tenantName: user.name || user.slug || null,
                })
              } catch {}
              console.log(`[mw] email-login: ${email} -> ${user.login_name} tenant=${user.tenant_id}`)
              json(res, 200, { accessToken, refreshToken, mustResetPassword: !!user.must_reset_password })
            } catch (err: any) {
              console.error('[mw] email-login error:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Auth: Send email code for password reset (POST /api/auth/forgot/send-email-code) ──
        if (m === 'POST' && /^\/api\/auth\/forgot\/send-email-code\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const { email, tenantSlug } = body as any
            if (!email?.trim()) return json(res, 400, { code: 'BAD_REQUEST', message: '请输入邮箱地址' })

            const cacheKey = `${email.trim().toLowerCase()}_reset`
            const existing = emailCodes.get(cacheKey)
            if (existing && existing.expiresAt > Date.now() && existing.expiresAt - Date.now() > 4 * 60 * 1000) {
              return json(res, 429, { code: 'TOO_FREQUENT', message: '发送太频繁，请稍后再试' })
            }

            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              let q = `SELECT tu.user_id FROM tenant_app.tenant_users tu
                        JOIN platform_app.tenants t ON t.id = tu.tenant_id
                        WHERE tu.email = $1 AND tu.status = 'ACTIVE'`
              const params: string[] = [email.trim().toLowerCase()]
              if (tenantSlug) { q += ' AND t.slug = $2'; params.push(tenantSlug) }
              q += ' LIMIT 1'
              const { rows } = await client.query(q, params)
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '该邮箱未绑定任何账号' })

              const code = generateCode()
              emailCodes.set(cacheKey, { code, purpose: 'reset', expiresAt: Date.now() + 5 * 60 * 1000, tenantSlug })
              setTimeout(() => emailCodes.delete(cacheKey), 5 * 60 * 1000)

              try {
                await sendEmailCode(email.trim(), code)
                console.log(`[mw] forgot/send-email-code: ${email} code=${code}`)
                json(res, 200, { code: 'OK', message: '验证码已发送到您的邮箱' })
              } catch (emailErr: any) {
                console.error('[mw] forgot/send-email-code error:', emailErr.message)
                json(res, 200, { code: 'OK', message: '验证码已发送到您的邮箱', _devCode: code })
              }
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Auth: Verify email code and reset password (POST /api/auth/forgot/email-reset) ──
        if (m === 'POST' && /^\/api\/auth\/forgot\/email-reset\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const { email, code: inputCode, newPassword, tenantSlug } = body as any
            if (!email?.trim() || !inputCode?.trim() || !newPassword) return json(res, 400, { code: 'BAD_REQUEST', message: '请填写所有字段' })
            if (newPassword.length < 6) return json(res, 400, { code: 'BAD_REQUEST', message: '新密码至少 6 位' })

            const cacheKey = `${email.trim().toLowerCase()}_reset`
            const stored = emailCodes.get(cacheKey)
            if (!stored || stored.expiresAt < Date.now()) return json(res, 400, { code: 'EXPIRED', message: '验证码已过期' })
            if (stored.code !== inputCode.trim()) return json(res, 400, { code: 'INVALID', message: '验证码不正确' })

            emailCodes.delete(cacheKey)

            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              let q = `SELECT tu.user_id, tu.tenant_id FROM tenant_app.tenant_users tu
                        JOIN platform_app.tenants t ON t.id = tu.tenant_id
                        WHERE tu.email = $1`
              const params: string[] = [email.trim().toLowerCase()]
              if (tenantSlug) { q += ' AND t.slug = $2'; params.push(tenantSlug) }
              q += ' LIMIT 1'
              const { rows } = await client.query(q, params)
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '用户不存在' })

              const newHash = bcrypt.hashSync(newPassword, 10)
              await client.query(
                `UPDATE tenant_app.tenant_users
                 SET password_hash = $1,
                     password_changed_at = NOW(),
                     must_reset_password = FALSE,
                     password_reset_required_at = NULL,
                     password_reset_required_by = NULL
                 WHERE user_id = $2 AND tenant_id = $3`,
                [newHash, rows[0].user_id, rows[0].tenant_id]
              )
              console.log(`[mw] forgot/email-reset: user=${rows[0].user_id}`)
              json(res, 200, { code: 'OK', message: '密码重置成功，请使用新密码登录' })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Platform Auth: Login (POST /api/platform/auth/login) ──
        if (m === 'POST' && /^\/api\/platform\/auth\/login\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const { username, password: pwd } = body
            if (!username || !pwd) return json(res, 400, { code: 'BAD_REQUEST', message: 'username and password required' })
            const client = await pool.connect()
            try {
              await client.query("SET LOCAL app.platform_bypass = 'true'")
              const { rows } = await client.query(
                `SELECT pu.id, pu.username, pu.password_hash,
                        COALESCE(pr.role_code, 'platform_admin') AS role
                 FROM platform_app.platform_users pu
                 LEFT JOIN platform_app.platform_roles pr ON pr.id = pu.role_id
                 WHERE pu.login_name = $1`,
                [username],
              )
              if (!rows.length) {
                try {
                  await writePlatformLoginLog(client, req, {
                    entryType: 'platform',
                    username,
                    loginMethod: 'password',
                    result: 'FAILED',
                    failReason: '用户名或密码错误',
                    tenantId: 'PLATFORM',
                    tenantName: '平台控制台',
                  })
                } catch {}
                return json(res, 401, { code: 'UNAUTHORIZED', message: '用户名或密码错误' })
              }
              const user = rows[0]
              const match = bcrypt.compareSync(pwd, user.password_hash)
              if (!match) {
                try {
                  await writePlatformLoginLog(client, req, {
                    entryType: 'platform', userId: user.id, username,
                    loginMethod: 'password', result: 'FAILED', failReason: '用户名或密码错误',
                    tenantId: 'PLATFORM', tenantName: '平台控制台',
                  })
                } catch {}
                return json(res, 401, { code: 'UNAUTHORIZED', message: '用户名或密码错误' })
              }
              const now = Math.floor(Date.now() / 1000)
              const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
              const payload = Buffer.from(JSON.stringify({
                user_id: user.id,
                username: user.username,
                platform_role: user.role,
                entry_type: 'platform',
                login_type: 'password',
                tenant_id: 'PLATFORM',
                tenant_slug: 'platform',
                session_id: 'PS-' + genId(10),
                iat: now,
                exp: now + 3600 * 24,
              })).toString('base64url')
              const accessToken = devSignJwt(header, payload)
              try {
                await writePlatformLoginLog(client, req, {
                  entryType: 'platform', userId: user.id, username: user.username,
                  loginMethod: 'password', result: 'SUCCESS',
                  tenantId: 'PLATFORM', tenantName: '平台控制台',
                })
              } catch {}
              console.log(`[mw] platform-login: ${user.username} role=${user.role}`)
              json(res, 200, {
                code: 'OK',
                accessToken,
                user: { userId: user.id, username: user.username, platformRole: user.role },
                data: { token: accessToken, accessToken, username: user.username, role: user.role },
              })
            } catch (err: any) {
              console.error('[mw] platform-login error:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Preview create bootstrapping APIs ──
        if (m === 'GET' && /^\/api\/cases\/stage-options\/?(\?.*)?$/.test(url)) {
          const fallbackOptions = DEV_PREVIEW_STAGE_OPTIONS.map((item) => ({
            ...item,
            defaultTaskTemplates: Array.isArray(item.defaultTaskTemplates) ? [...item.defaultTaskTemplates] : [],
          }))

          if (isPreviewTenantRequest(req)) {
            return json(res, 200, {
              code: 'OK',
              data: {
                intakeMode: 'STAGE_PROCESS',
                defaultStage: fallbackOptions[0]?.stage || '',
                options: fallbackOptions,
              },
            })
          }

          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const hasTenantStageDict = await hasTable(client, 'tenant_app.stage_dict')
              if (!hasTenantStageDict) {
                console.warn(`[mw] stage-options fallback: tenant_app.stage_dict missing for tenant ${tenantId}`)
                return json(res, 200, {
                  code: 'OK',
                  data: {
                    intakeMode: 'STAGE_PROCESS',
                    defaultStage: fallbackOptions[0]?.stage || '',
                    options: fallbackOptions,
                  },
                })
              }

              let rows: any[] = []
              try {
                const result = await client.query(
                  `SELECT code, name, description
                     FROM tenant_app.stage_dict
                    WHERE tenant_id=$1 AND status='ENABLED'
                    ORDER BY sort_order, code`,
                  [tenantId],
                )
                rows = result.rows || []
              } catch (err: any) {
                if (!isMissingRelationError(err, 'tenant_app.stage_dict') && String(err?.code || '') !== '42703') throw err
                console.warn(`[mw] stage-options fallback: ${err?.message || err}`)
              }

              const options = rows.length
                ? rows.map((row: any) => ({
                    stage: row.code,
                    label: row.name,
                    description: row.description || '',
                    defaultTaskTemplates: [],
                  }))
                : fallbackOptions

              return json(res, 200, {
                code: 'OK',
                data: {
                  intakeMode: 'STAGE_PROCESS',
                  defaultStage: options[0]?.stage || '',
                  options,
                },
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        if (m === 'GET' && /^\/api\/tasks\/my\/summary\/?(\?.*)?$/.test(url) && isPreviewTenantRequest(req)) {
          return json(res, 200, { code: 'OK', data: DEV_PREVIEW_TASK_SUMMARY })
        }

        if (m === 'GET' && /^\/api\/tenant\/dicts\/case-status\/?(\?.*)?$/.test(url) && isPreviewTenantRequest(req)) {
          const root = new URL(url, 'http://localhost')
          const dictType = String(root.searchParams.get('dictType') || '').trim().toUpperCase()
          const items = dictType
            ? DEV_PREVIEW_CASE_STATUS_ITEMS.filter(item => item.dictType === dictType)
            : DEV_PREVIEW_CASE_STATUS_ITEMS
          return json(res, 200, { code: 'OK', data: items })
        }

        // ── JWT guard for ALL /api/tenant/ routes ──
        if (url.startsWith('/api/tenant/')) {
          if (!verifyJwt(req)) {
            json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid or expired token' })
            return
          }
        }

        // ── Tenant Role Permission APIs ──
        // GET /api/tenant/roles/permissions
        if (m === 'GET' && url.startsWith('/api/tenant/roles/permissions')) {
          const tid = extractTenantId(req)
          if (!tid) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
          return void handleGetRolePermissions(req, tid, res)
        }
        // PUT /api/tenant/roles/:roleId/permissions
        const rpMatch = url.match(/^\/api\/tenant\/roles\/([^/]+)\/permissions\/?$/)
        if (m === 'PUT' && rpMatch) return void handleUpdateRolePermissions(req, decodeURIComponent(rpMatch[1]), res)
        // GET /api/tenant/me/permissions
        if (m === 'GET' && url.startsWith('/api/tenant/me/permissions')) {
          const tid = extractTenantId(req)
          const uid = extractUserId(req)
          if (tid && uid) return void handleGetMyPermissions(req, tid, uid, res)
          return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
        }
        // ── Tenant User APIs ──
        // GET /api/tenant/users
        if (m === 'GET' && /^\/api\/tenant\/users\/?(\?.*)?$/.test(url))
          return void handleListTenantUsers(req, res)
        // POST /api/tenant/users
        if (m === 'POST' && /^\/api\/tenant\/users\/?$/.test(url))
          return void handleCreateTenantUser(req, res)
        // PATCH /api/tenant/users/:userId/role
        const urMatch = url.match(/^\/api\/tenant\/users\/([^/]+)\/role\/?$/)
        if (m === 'PATCH' && urMatch) return void handleUpdateUserRole(req, decodeURIComponent(urMatch[1]), res)
        // PATCH /api/tenant/users/:userId/status
        const usMatch = url.match(/^\/api\/tenant\/users\/([^/]+)\/status\/?$/)
        if (m === 'PATCH' && usMatch) return void handleUpdateUserStatus(req, decodeURIComponent(usMatch[1]), res)
        // POST /api/tenant/users/:userId/reset-password
        const rpwMatch = url.match(/^\/api\/tenant\/users\/([^/]+)\/reset-password\/?$/)
        if (m === 'POST' && rpwMatch) return void handleResetTenantUserPassword(req, decodeURIComponent(rpwMatch[1]), res)
        // GET/PUT /api/tenant/users/:userId/permission-overrides
        const poMatch = url.match(/^\/api\/tenant\/users\/([^/]+)\/permission-overrides\/?$/)
        if (m === 'GET' && poMatch) return void handleGetUserPermOverrides(req, decodeURIComponent(poMatch[1]), res)
        if (m === 'PUT' && poMatch) return void handlePutUserPermOverrides(req, decodeURIComponent(poMatch[1]), res)

        // ── Cross-case Task APIs ──
        // GET /api/tenant/my-tasks
        if (m === 'GET' && /^\/api\/tenant\/my-tasks/.test(url)) {
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const assigneeId = extractUserId(req)
              if (!assigneeId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
              const { rows } = await client.query(
                `SELECT t.*, c.case_title as case_title, c.case_no as case_number FROM tenant_app.case_tasks t
                 LEFT JOIN tenant_app.cases c ON c.id = t.case_id
                 WHERE t.tenant_id=$1 AND t.assignee_id = $2 AND t.status NOT IN ('DONE','CANCELLED')
                 ORDER BY CASE WHEN t.status='ASSIGNED' THEN 0 WHEN t.status='REJECTED' THEN 1 WHEN t.status='WORKING' THEN 2 ELSE 3 END,
                 t.due_at ASC NULLS LAST`, [tenantId, assigneeId])
              json(res, 200, { code: 'OK', data: rows.map((r: any) => ({
                taskId: r.id, caseId: r.case_id, caseTitle: r.case_title, caseNumber: r.case_number,
                title: r.title, taskType: r.task_type, status: r.status, priority: r.priority,
                assigneeId: r.assignee_id, assigneeName: r.assignee_name,
                dueAt: r.due_at?.toISOString(), startedAt: r.started_at?.toISOString(),
                completedAt: r.completed_at?.toISOString(), needsReview: r.needs_review || false,
                note: r.note, source: r.source, createdBy: r.created_by, createdByName: r.created_by_name,
                createdAt: r.created_at?.toISOString(), reviewNote: r.review_note,
              }))})
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // GET /api/tenant/tasks-monitor
        if (m === 'GET' && /^\/api\/tenant\/tasks-monitor/.test(url)) {
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const createdBy = extractUserId(req)
              if (!createdBy) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
              const { rows } = await client.query(
                `SELECT t.*, c.case_title as case_title, c.case_no as case_number FROM tenant_app.case_tasks t
                 LEFT JOIN tenant_app.cases c ON c.id = t.case_id
                 WHERE t.tenant_id=$1 AND t.created_by = $2
                 ORDER BY c.id, t.created_at DESC`, [tenantId, createdBy])
              const total = rows.length
              const done = rows.filter((r: any) => r.status === 'DONE').length
              const overdue = rows.filter((r: any) => r.due_at && new Date(r.due_at) < new Date() && !['DONE','CANCELLED'].includes(r.status)).length
              const active = rows.filter((r: any) => !['DONE','CANCELLED'].includes(r.status)).length
              const caseMap: any = {}
              rows.forEach((r: any) => {
                if (!caseMap[r.case_id]) caseMap[r.case_id] = { caseId: r.case_id, caseTitle: r.case_title, caseNumber: r.case_number, tasks: [] }
                caseMap[r.case_id].tasks.push({
                  taskId: r.id, title: r.title, taskType: r.task_type, status: r.status, priority: r.priority,
                  assigneeId: r.assignee_id, assigneeName: r.assignee_name,
                  dueAt: r.due_at?.toISOString(), startedAt: r.started_at?.toISOString(),
                  completedAt: r.completed_at?.toISOString(), createdAt: r.created_at?.toISOString(),
                  needsReview: r.needs_review || false, reviewNote: r.review_note,
                  note: r.note, resultSummary: r.result_summary,
                })
              })
              json(res, 200, { code: 'OK', data: {
                stats: { total, done, active, overdue, completionRate: total ? Math.round(done / total * 100) : 0 },
                cases: Object.values(caseMap),
              }})
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // GET /api/tenant/team-tasks
        if (m === 'GET' && /^\/api\/tenant\/team-tasks/.test(url)) {
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const { rows } = await client.query(
                `SELECT assignee_id, assignee_name, status, COUNT(*) as cnt
                 FROM tenant_app.case_tasks WHERE tenant_id=$1 AND assignee_id IS NOT NULL
                 GROUP BY assignee_id, assignee_name, status ORDER BY assignee_name`, [tenantId])
              const userMap: any = {}
              rows.forEach((r: any) => {
                if (!userMap[r.assignee_id]) userMap[r.assignee_id] = { userId: r.assignee_id, name: r.assignee_name, total: 0, done: 0, active: 0, overdue: 0 }
                const cnt = parseInt(r.cnt)
                userMap[r.assignee_id].total += cnt
                if (r.status === 'DONE') userMap[r.assignee_id].done += cnt
                if (!['DONE','CANCELLED'].includes(r.status)) userMap[r.assignee_id].active += cnt
              })
              json(res, 200, { code: 'OK', data: Object.values(userMap) })
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // ── Notification APIs ──
        // GET /api/tenant/notifications
        if (m === 'GET' && /^\/api\/tenant\/notifications/.test(url)) {
          if (isPreviewTenantRequest(req)) {
            return json(res, 200, { code: 'OK', data: { unread: 0, items: [] } })
          }
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const userId = extractUserId(req)
              if (!userId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
              const { rows } = await client.query(
                `SELECT * FROM tenant_app.notifications WHERE tenant_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 50`, [tenantId, userId])
              const unread = rows.filter((r: any) => !r.is_read).length
              json(res, 200, { code: 'OK', data: {
                unread,
                items: rows.map((r: any) => ({
                  id: r.id, type: r.type, title: r.title, message: r.message,
                  sourceType: r.source_type, sourceId: r.source_id,
                  caseId: r.case_id, caseName: r.case_name, link: r.link,
                  isRead: r.is_read, createdAt: r.created_at?.toISOString(),
                }))
              }})
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // PATCH /api/tenant/notifications/read-all
        if (m === 'PATCH' && /^\/api\/tenant\/notifications\/read-all/.test(url)) {
          if (isPreviewTenantRequest(req)) {
            return json(res, 200, { code: 'OK', data: { success: true } })
          }
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const userId = extractUserId(req)
              if (!userId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
              await client.query(`UPDATE tenant_app.notifications SET is_read=true WHERE tenant_id=$1 AND user_id=$2 AND is_read=false`, [tenantId, userId])
              json(res, 200, { code: 'OK', data: { success: true } })
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        if (m === 'PATCH' && /^\/api\/tenant\/notifications\/[^/]+\/read\/?$/.test(url) && isPreviewTenantRequest(req)) {
          return json(res, 200, { code: 'OK', data: { success: true } })
        }

        if (m === 'GET' && /^\/api\/tenant\/dicts\/matters\/main\/?(\?.*)?$/.test(url) && isPreviewTenantRequest(req)) {
          return json(res, 200, { code: 'OK', data: DEV_PREVIEW_MAIN_MATTERS })
        }

        if (m === 'GET' && /^\/api\/tenant\/dicts\/matters\/sub\/?(\?.*)?$/.test(url) && isPreviewTenantRequest(req)) {
          return json(res, 200, { code: 'OK', data: DEV_PREVIEW_SUB_MATTERS })
        }

        if (m === 'GET' && /^\/api\/tenant\/dicts\/ID_TYPE\/?(\?.*)?$/.test(url)) {
          if (!isPreviewTenantRequest(req) && !verifyJwt(req)) {
            return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid or expired token' })
          }
          return json(res, 200, {
            code: 'OK',
            data: DEV_PREVIEW_ID_TYPES.map((item) => ({ ...item })),
          })
        }

        if (m === 'GET' && /^\/api\/tenant\/dicts\/CLUE_SOURCE_CATEGORY\/?(\?.*)?$/.test(url)) {
          if (!isPreviewTenantRequest(req) && !verifyJwt(req)) {
            return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid or expired token' })
          }
          return json(res, 200, {
            code: 'OK',
            data: DEV_PREVIEW_CLUE_SOURCE_CATEGORIES.map((item) => ({ ...item })),
          })
        }

        // GET /api/tenant/dicts/cause-of-action
        if (m === 'GET' && /^\/api\/tenant\/dicts\/cause-of-action\/?(\?.*)?$/.test(url)) {
          const root = {
            code: 'CONTRACT_DISPUTE',
            name: '合同纠纷',
            parentCode: null,
            level: 1,
            category: 'CIVIL',
            applicableProcedureCodes: ['EXECUTION'],
            sortOrder: 1,
            status: 'ENABLED',
            description: null,
          }
          const child = {
            code: 'CONTRACT_EXECUTION',
            name: '合同执行纠纷',
            parentCode: 'CONTRACT_DISPUTE',
            level: 2,
            category: 'CIVIL',
            applicableProcedureCodes: ['EXECUTION'],
            sortOrder: 2,
            status: 'ENABLED',
            description: null,
          }
          return json(res, 200, {
            code: 'OK',
            data: {
              items: [root, child],
              tree: [{ ...root, children: [child] }],
              total: 2,
            },
          })
        }

        // GET /api/cases/:caseId/subjects (preview fallback)
        const previewCaseSubjectsMatch = url.match(/^\/api\/cases\/([^/]+)\/subjects\/?(\?.*)?$/)
        if (m === 'GET' && previewCaseSubjectsMatch && !url.includes('/subjects/')) {
          const caseId = decodeURIComponent(previewCaseSubjectsMatch[1])
          if (isPreviewCaseId(caseId)) {
            const applicantRole = {
              baseCategoryCode: 'PARTY_CLIENT',
              mainProcedureCode: 'EXECUTION',
              subProcedureCode: null,
              procedureRoleCode: 'APPLICANT',
            }
            const debtorRole = {
              baseCategoryCode: 'PARTY_DEBTOR',
              mainProcedureCode: 'EXECUTION',
              subProcedureCode: null,
              procedureRoleCode: 'DEBTOR',
            }
            return json(res, 200, {
              code: 'OK',
              data: [
                {
                  relationId: 'CSUB-DEMO-APPLICANT',
                  subjectId: 'SUB-DEMO-APPLICANT',
                  roleInCase: 'APPLICANT',
                  name: DEV_PREVIEW_CASE.clientName,
                  subjectKind: 'INDIVIDUAL',
                  idNumber: null,
                  phone: null,
                  address: null,
                  email: null,
                  ...applicantRole,
                  procedureRoles: [applicantRole],
                  procedureRole: applicantRole,
                  relationTags: ['APPLICANT'],
                },
                {
                  relationId: 'CSUB-DEMO-DEBTOR',
                  subjectId: 'SUB-DEMO-DEBTOR',
                  roleInCase: 'DEBTOR',
                  name: '星川贸易有限公司',
                  subjectKind: 'ORGANIZATION',
                  idNumber: null,
                  phone: null,
                  address: null,
                  email: null,
                  ...debtorRole,
                  procedureRoles: [debtorRole],
                  procedureRole: debtorRole,
                  relationTags: ['DEBTOR'],
                },
              ],
            })
          }
        }

        // GET /api/subjects/:id (preview subject profile fallback)
        const previewSubjectDetailMatch = url.match(/^\/api\/subjects\/([^/?]+)\/?(\?.*)?$/)
        if (m === 'GET' && previewSubjectDetailMatch) {
          const subjectId = decodeURIComponent(previewSubjectDetailMatch[1])
          const previewSubjects: Record<string, any> = {
            'SUB-DEMO-APPLICANT': {
              subjectId: 'SUB-DEMO-APPLICANT',
              name: DEV_PREVIEW_CASE.clientName,
              subjectKind: 'INDIVIDUAL',
              idNumber: null,
              phone: null,
              email: null,
              address: null,
              status: 'ACTIVE',
              source: 'CASE_IMPORT',
              createdAt: '2026-04-08T09:00:00.000Z',
              updatedAt: DEV_PREVIEW_CASE.updatedAt,
            },
            'SUB-DEMO-DEBTOR': {
              subjectId: 'SUB-DEMO-DEBTOR',
              name: '星川贸易有限公司',
              subjectKind: 'ORGANIZATION',
              idNumber: null,
              phone: null,
              email: null,
              address: null,
              status: 'ACTIVE',
              source: 'CASE_IMPORT',
              createdAt: '2026-04-08T09:00:00.000Z',
              updatedAt: DEV_PREVIEW_CASE.updatedAt,
            },
          }
          if (previewSubjects[subjectId]) {
            return json(res, 200, { code: 'OK', data: previewSubjects[subjectId] })
          }
        }

        // PATCH /api/tenant/notifications/:id/read
        const nrMatch = url.match(/^\/api\/tenant\/notifications\/([^/]+)\/read\/?$/)
        if (m === 'PATCH' && nrMatch) {
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const userId = extractUserId(req)
              if (!userId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
              await client.query(`UPDATE tenant_app.notifications SET is_read=true WHERE id=$1 AND tenant_id=$2 AND user_id=$3`, [decodeURIComponent(nrMatch[1]), tenantId, userId])
              json(res, 200, { code: 'OK', data: { success: true } })
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // ── Platform APIs ──
        // GET /api/platform/dashboard/summary
        if (m === 'GET' && /^\/api\/platform\/dashboard\/summary\/?$/.test(url))
          return void handlePlatformDashboardSummary(res)
        // GET /api/platform/dashboard/attention-tenants
        if (m === 'GET' && /^\/api\/platform\/dashboard\/attention-tenants\/?$/.test(url))
          return void handlePlatformAttentionTenants(res)
        // GET /api/platform/dashboard/recent-tickets
        if (m === 'GET' && /^\/api\/platform\/dashboard\/recent-tickets\/?$/.test(url))
          return void handlePlatformRecentTickets(res)
        // GET /api/platform/tenants (list)
        if (m === 'GET' && /^\/api\/platform\/tenants\/?(\?.*)?$/.test(url))
          return void handlePlatformTenantList(url, res)
        // POST /api/platform/tenants (create)
        if (m === 'POST' && /^\/api\/platform\/tenants\/?$/.test(url))
          return void handleCreateTenant(req, res)
        // GET /api/platform/tenants/:id/status
        const sm = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/status\/?$/)
        if (sm && (m === 'GET' || m === 'PATCH')) return void handlePlatformTenantStatus(req, m, sm[1], res)
        // GET /api/platform/tenants/:id/profile
        const pm = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/profile\/?$/)
        if (pm && (m === 'GET' || m === 'PATCH')) return void handlePlatformTenantProfile(req, m, pm[1], res)
        // GET/PATCH /api/platform/tenants/:id/plan
        const plm = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/plan\/?$/)
        if (plm && (m === 'GET' || m === 'PATCH')) return void handlePlatformTenantPlan(req, m, plm[1], res)
        // GET /api/platform/tenants/:id/quota-check
        const qcm = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/quota-check\/?$/)
        if (m === 'GET' && qcm) return void handlePlatformTenantQuotaCheck(qcm[1], res)
        // GET /api/platform/tenants/:id/plan-history
        const phm = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/plan-history\/?$/)
        if (m === 'GET' && phm) return void handlePlatformTenantPlanHistory(phm[1], res)
        // GET /api/platform/tenants/:id/usage-summary
        const usm = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/usage-summary\/?$/)
        if (m === 'GET' && usm) return void handlePlatformTenantUsageSummary(usm[1], res)
        // GET /api/platform/tenants/:id/activity-summary
        const asm2 = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/activity-summary\/?$/)
        if (m === 'GET' && asm2) return void handlePlatformTenantActivitySummary(asm2[1], res)
        // GET/POST /api/platform/tenants/:id/support-notes
        const snm = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/support-notes\/?(\?.*)?$/)
        if (snm && (m === 'GET' || m === 'POST')) return void handlePlatformTenantSupportNotes(req, m, snm[1], res)
        // GET /api/platform/tenants/:id (detail) or DELETE
        const dm = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/?(?:\?.*)?$/)
        if (m === 'GET' && dm) return void handlePlatformTenantDetail(dm[1], res)
        if (m === 'DELETE' && dm) return void handleDeleteTenant(dm[1], url, res)
        // POST reset-password
        const rm = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/users\/(U-[A-Z0-9-]+)\/reset-password\/?$/)
        if (m === 'POST' && rm) return void handleResetPassword(rm[1], rm[2], req, res)
        // GET users (enhanced)
        const um = url.match(/^\/api\/platform\/tenants\/(T-[A-Z0-9]+)\/users\/?\??.*$/)
        if (m === 'GET' && um) return void handleListUsers(um[1], res)
        // GET /api/platform/audit-events
        if (m === 'GET' && /^\/api\/platform\/audit-events\/?(\?.*)?$/.test(url))
          return void handlePlatformAuditList(url, res)
        // GET /api/platform/audit-events/:auditId
        const adm = url.match(/^\/api\/platform\/audit-events\/([^/?]+)\/?(\?.*)?$/)
        if (m === 'GET' && adm) return void handlePlatformAuditDetail(decodeURIComponent(adm[1]), res)

        // ── Platform Admins CRUD ──
        if (/^\/api\/platform\/admins\/?(\?.*)?$/.test(url)) {
          if (m === 'GET') return void handlePlatformAdminList(res)
          if (m === 'POST') return void handlePlatformAdminCreate(req, res)
        }
        const admStatus = url.match(/^\/api\/platform\/admins\/([^/]+)\/status\/?$/)
        if (m === 'PATCH' && admStatus) return void handlePlatformAdminStatusUpdate(admStatus[1], req, res)
        const admReset = url.match(/^\/api\/platform\/admins\/([^/]+)\/reset-password\/?$/)
        if (m === 'POST' && admReset) return void handlePlatformAdminResetPassword(admReset[1], req, res)
        const admEmail = url.match(/^\/api\/platform\/admins\/([^/]+)\/email\/?$/)
        if (m === 'PUT' && admEmail) return void handlePlatformAdminEmailUpdate(admEmail[1], req, res)

        // ── Platform Login Logs ──
        if (m === 'GET' && /^\/api\/platform\/login-logs\/?(\?.*)?$/.test(url))
          return void handlePlatformLoginLogs(url, res)

        // ── Platform Tickets CRUD ──
        if (/^\/api\/platform\/tickets\/?(\?.*)?$/.test(url)) {
          if (m === 'GET') return void handlePlatformTicketList(url, res)
          if (m === 'POST') return void handlePlatformTicketCreate(req, res)
        }
        const tkUpdates = url.match(/^\/api\/platform\/tickets\/([^/]+)\/updates\/?(\?.*)?$/)
        if (tkUpdates) {
          if (m === 'GET') return void handlePlatformTicketUpdates(tkUpdates[1], res)
          if (m === 'POST') return void handlePlatformTicketCreateUpdate(tkUpdates[1], req, res)
        }
        const tkDetail = url.match(/^\/api\/platform\/tickets\/([^/]+)\/?$/)
        if (tkDetail) {
          if (m === 'GET') return void handlePlatformTicketDetail(tkDetail[1], res)
          if (m === 'PATCH') return void handlePlatformTicketUpdate(tkDetail[1], req, res)
        }

        // ── Case SEARCH (GET /api/tenant/cases-search) ──
        if (m === 'GET' && /^\/api\/tenant\/cases-search\/?(\?.*)?$/.test(url)) {
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const params = new URLSearchParams(url.split('?')[1] || '')
              const keyword = (params.get('keyword') || '').trim()
              if (!keyword) return json(res, 200, { code: 'OK', data: [] })
              const { rows } = await client.query(
                `SELECT id, case_no, case_title, stage_code, client_name, status, process_stage, close_type
                 FROM tenant_app.cases
                 WHERE tenant_id=$1 AND (case_title ILIKE $2 OR case_no ILIKE $2 OR client_name ILIKE $2)
                 ORDER BY updated_at DESC LIMIT 10`,
                [tenantId, `%${keyword}%`]
              )
              json(res, 200, { code: 'OK', data: rows.map((r: any) => ({
                caseId: r.id,
                caseNo: r.case_no,
                caseName: r.case_title,
                stageCode: r.stage_code,
                clientName: r.client_name,
                status: r.status,
                processStage: r.process_stage || 'PRE_LIT_PREP',
                closeType: r.close_type || null,
              })) })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        // ── Case LIST (GET /api/tenant/cases) ──
        if (m === 'GET' && /^\/api\/tenant\/cases\/?(\?.*)?$/.test(url)) {
          (async () => {
            let client: any = null
            try {
              client = await pool.connect()
              const tenantId = await setTenantContext(client, req)
              const params = new URLSearchParams(url.split('?')[1] || '')
              const pageNo = parseInt(params.get('pageNo') || '1')
              const pageSize = parseInt(params.get('pageSize') || '20')
              const keyword = params.get('keyword') || ''
              const stageCodes = params.get('stageCodes') || ''
              const statusFilter = params.get('status') || ''
              const riskLevel = params.get('riskLevel') || ''
              const offset = (pageNo - 1) * pageSize

              console.log('[case-list] filter params:', { tenantId, statusFilter: statusFilter || '(none)', stageCodes: stageCodes || '(none)', keyword: keyword || '(none)', riskLevel: riskLevel || '(none)' })

              // Extract user info from JWT for member-based filtering
              const userId = extractUserId(req)
              let canViewAll = false
              if (tenantId && userId) {
                // Check if user has case.view.all permission
                const { rows: permRows } = await client.query(
                  `SELECT 1 FROM tenant_app.user_roles ur
                   JOIN tenant_app.role_permissions rp ON rp.role_id = ur.role_id
                   WHERE ur.user_id=$1 AND ur.tenant_id=$2 AND rp.permission_code='case.view.all' LIMIT 1`, [userId, tenantId])
                if (permRows.length) canViewAll = true
                // Also check role_code directly for team_lead
                const { rows: roleRows } = await client.query(
                  "SELECT 1 FROM tenant_app.tenant_users WHERE user_id=$1 AND tenant_id=$2 AND role_code IN ('team_lead','team_admin','TEAM_LEAD') LIMIT 1", [userId, tenantId])
                if (roleRows.length) canViewAll = true
              }

              let where = 'WHERE c.tenant_id = $1'
              const vals: any[] = []
              vals.push(tenantId)
              let idx = 2

              // Member-based filtering: non-admin users only see their cases
              if (!canViewAll && userId) {
                where += ` AND (c.owner_user_id = $${idx} OR c.id IN (SELECT case_id FROM tenant_app.case_members WHERE user_id = $${idx}))`
                vals.push(userId)
                idx++
              }

              if (keyword) {
                where += ` AND (c.case_title ILIKE $${idx} OR c.case_no ILIKE $${idx} OR c.client_name ILIKE $${idx})`
                vals.push(`%${keyword}%`)
                idx++
              }
              if (stageCodes) {
                const codes = stageCodes.split(',')
                where += ` AND c.stage_code = ANY($${idx}::text[])`
                vals.push(codes)
                idx++
              }
              if (statusFilter) {
                // Support lifecycle_status filter
                const validLifecycle = ['INTAKE_REVIEW','IN_PROGRESS','PAUSED','MANDATE_TERMINATED','ARCHIVED']
                if (validLifecycle.includes(statusFilter)) {
                  where += ` AND c.lifecycle_status = $${idx}`
                  vals.push(statusFilter)
                } else {
                  where += ` AND c.status = $${idx}`
                  vals.push(statusFilter)
                }
                idx++
              }
              if (riskLevel) {
                where += ` AND c.risk_level = $${idx}`
                vals.push(riskLevel)
                idx++
              }

              const countQ = `SELECT COUNT(*) FROM tenant_app.cases c ${where}`
              const { rows: cntRows } = await client.query(countQ, vals)
              const total = parseInt(cntRows[0].count)

              const hasTimelineTable = await hasTable(client, 'tenant_app.case_timeline')
              const hasTimelineSummary = hasTimelineTable ? await hasTableColumn(client, 'tenant_app', 'case_timeline', 'summary') : false
              const hasTimelineTitle = hasTimelineTable ? await hasTableColumn(client, 'tenant_app', 'case_timeline', 'title') : false
              const hasTimelineSensitive = hasTimelineTable ? await hasTableColumn(client, 'tenant_app', 'case_timeline', 'sensitive') : false
              const hasTimelineOccurredAt = hasTimelineTable ? await hasTableColumn(client, 'tenant_app', 'case_timeline', 'occurred_at') : false
              const hasTimelineCreatedAt = hasTimelineTable ? await hasTableColumn(client, 'tenant_app', 'case_timeline', 'created_at') : false
              const latestProgressSelect = hasTimelineTable && (hasTimelineSummary || hasTimelineTitle)
                ? `(SELECT ${hasTimelineSummary && hasTimelineTitle
                    ? `COALESCE(NULLIF(BTRIM(ct.summary), ''), NULLIF(BTRIM(ct.title), ''))`
                    : hasTimelineSummary
                      ? `NULLIF(BTRIM(ct.summary), '')`
                      : `NULLIF(BTRIM(ct.title), '')`
                  }
                     FROM tenant_app.case_timeline ct
                    WHERE ct.case_id = c.id AND ct.tenant_id = c.tenant_id${hasTimelineSensitive ? ` AND COALESCE(ct.sensitive, FALSE) = FALSE` : ''}
                    ORDER BY ${[
                      hasTimelineOccurredAt ? 'ct.occurred_at DESC NULLS LAST' : '',
                      hasTimelineCreatedAt ? 'ct.created_at DESC NULLS LAST' : '',
                      'ct.id DESC',
                    ].filter(Boolean).join(', ')}
                    LIMIT 1) AS latest_progress_event`
                : `NULL::text AS latest_progress_event`

              const hasFundTxTable = await hasTable(client, 'tenant_app.case_fund_transactions')
              const hasFundTxStatus = hasFundTxTable ? await hasTableColumn(client, 'tenant_app', 'case_fund_transactions', 'status') : false
              const recoveredAmountSelect = hasFundTxTable
                ? `(SELECT COALESCE(SUM(CASE
                            WHEN LOWER(COALESCE(ft.type, '')) IN ('court_transfer', 'debtor_payment', 'auction_proceed', 'settlement_payment', 'property_offset', 'other_income')${hasFundTxStatus ? ` AND UPPER(COALESCE(ft.status, '')) = 'CONFIRMED'` : ''}
                            THEN ft.amount
                            ELSE 0
                          END), 0)::numeric
                     FROM tenant_app.case_fund_transactions ft
                    WHERE ft.case_id = c.id AND ft.tenant_id = c.tenant_id) AS recovered_amount`
                : `NULL::numeric AS recovered_amount`

              const dataQ = `SELECT c.id, c.case_no, c.case_title, c.stage_code, c.status,
                                    c.risk_level, c.principal_amount, c.client_name,
                                    c.client_visible, c.updated_at, c.owner_user_id,
                                    c.case_type, c.reject_reason, c.filing_court,
                                    c.process_stage, c.close_type, c.lifecycle_status,
                                    COALESCE(to_jsonb(c)->>'case_category', NULL) AS case_category,
                                    (SELECT s.name FROM tenant_app.subjects s JOIN tenant_app.case_subjects cs ON cs.subject_id = s.id
                                     WHERE cs.case_id = c.id AND cs.role_in_case = 'APPLICANT' LIMIT 1) AS applicant_name,
                                    (SELECT COALESCE(jsonb_agg(s.name ORDER BY cs.id), '[]'::jsonb)
                                     FROM tenant_app.subjects s JOIN tenant_app.case_subjects cs ON cs.subject_id = s.id
                                     WHERE cs.case_id = c.id AND cs.role_in_case = 'APPLICANT') AS applicant_names,
                                    (SELECT COUNT(*) FROM tenant_app.case_subjects cs
                                     WHERE cs.case_id = c.id AND cs.role_in_case = 'APPLICANT') AS applicant_count,
                                    (SELECT s.name FROM tenant_app.subjects s JOIN tenant_app.case_subjects cs ON cs.subject_id = s.id
                                     WHERE cs.case_id = c.id AND cs.role_in_case = 'DEBTOR' LIMIT 1) AS respondent_name,
                                    (SELECT COALESCE(jsonb_agg(s.name ORDER BY cs.id), '[]'::jsonb)
                                     FROM tenant_app.subjects s JOIN tenant_app.case_subjects cs ON cs.subject_id = s.id
                                     WHERE cs.case_id = c.id AND cs.role_in_case = 'DEBTOR') AS respondent_names,
                                    (SELECT COUNT(*) FROM tenant_app.case_subjects cs
                                     WHERE cs.case_id = c.id AND cs.role_in_case = 'DEBTOR') AS respondent_count,
                                    ${latestProgressSelect},
                                    ${recoveredAmountSelect},
                                    COALESCE(
                                      (SELECT tu.display_name FROM tenant_app.case_members cm
                                       JOIN tenant_app.tenant_users tu ON tu.user_id = cm.user_id
                                       WHERE cm.case_id = c.id AND LOWER(COALESCE(cm.member_role, '')) IN ('lead','manager','owner')
                                       LIMIT 1),
                                      (SELECT tu.display_name FROM tenant_app.tenant_users tu
                                       WHERE tu.user_id = c.owner_user_id
                                       AND tu.role_code NOT IN ('client_viewer')
                                       LIMIT 1)
                                    ) AS manager_name
                             FROM tenant_app.cases c ${where}
                             ORDER BY c.updated_at DESC LIMIT $${idx} OFFSET $${idx + 1}`
              vals.push(pageSize, offset)
              const { rows } = await client.query(dataQ, vals)
              const currentRelationPartyNamesByCaseId = await loadCurrentRelationPartyNamesByCaseIds(client, tenantId, rows.map((row: any) => String(row.id || '')))

              const items = rows.map((r: any) => ({
                ...(function() {
                  const currentRelationPartyNames = currentRelationPartyNamesByCaseId.get(r.id) || { applicantNames: [], respondentNames: [] }
                  const applicantNames = mergeCasePartyNames(currentRelationPartyNames.applicantNames, r.applicant_names)
                  const respondentNames = mergeCasePartyNames(currentRelationPartyNames.respondentNames, r.respondent_names)
                  return {
                    applicantName: r.applicant_name || applicantNames[0] || null,
                    applicantNames,
                    applicantCount: Math.max(parseInt(r.applicant_count) || 0, applicantNames.length),
                    respondentName: r.respondent_name || respondentNames[0] || null,
                    respondentNames,
                    respondentCount: Math.max(parseInt(r.respondent_count) || 0, respondentNames.length),
                  }
                })(),
                id: r.id, caseNo: r.case_no, caseName: r.case_title,
                stageCode: r.stage_code, status: r.status || 'ACTIVE',
                riskLevel: r.risk_level, principalAmount: String(r.principal_amount || 0),
                owner: r.owner_user_id ? { id: r.owner_user_id, name: r.manager_name || r.owner_user_id } : null,
                clientName: r.client_name, clientVisible: r.client_visible || false,
                updatedAt: r.updated_at?.toISOString() || null,
                caseType: r.case_type || 'exec_full',
                caseCategory: r.case_category || null,
                rejectReason: r.reject_reason || null,
                latestProgress: r.latest_progress_event || null,
                recoveredAmount: r.recovered_amount != null ? String(r.recovered_amount) : null,
                managerLawyer: r.manager_name || null,
                filingCourt: r.filing_court || null,
                processStage: r.process_stage || 'PRE_LIT_PREP',
                closeType: r.close_type || null,
                lifecycleStatus: r.lifecycle_status || 'IN_PROGRESS',
              }))

              json(res, 200, { code: 'OK', data: { pageNo, pageSize, total, items } })
            } catch (err: any) {
              if (isDbOfflineError(err)) {
                return json(res, 200, { code: 'OK', data: { pageNo: 1, pageSize: 20, total: 1, items: [{
                  id: DEV_PREVIEW_CASE.id,
                  caseNo: DEV_PREVIEW_CASE.caseNo,
                  caseName: DEV_PREVIEW_CASE.caseName,
                  stageCode: DEV_PREVIEW_CASE.stageCode,
                  status: DEV_PREVIEW_CASE.status,
                  riskLevel: DEV_PREVIEW_CASE.riskLevel,
                  principalAmount: DEV_PREVIEW_CASE.principalAmount,
                  owner: { id: 'U-1001', name: '王律师' },
                  clientName: DEV_PREVIEW_CASE.clientName,
                  clientVisible: false,
                  updatedAt: DEV_PREVIEW_CASE.updatedAt,
                  caseType: DEV_PREVIEW_CASE.caseType,
                  caseCategory: DEV_PREVIEW_CASE.caseCategory,
                  rejectReason: null,
                  applicantName: '刘某',
                  applicantNames: ['刘某', '刘某配偶'],
                  applicantCount: 2,
                  respondentName: '星川贸易有限公司',
                  respondentNames: ['星川贸易有限公司', '陈某'],
                  respondentCount: 2,
                  latestProgress: '已完成首次财产查控，等待法院反馈',
                  recoveredAmount: '0',
                  managerLawyer: '王律师',
                  filingCourt: DEV_PREVIEW_CASE.filingCourt,
                  processStage: DEV_PREVIEW_CASE.processStage,
                  closeType: null,
                  lifecycleStatus: DEV_PREVIEW_CASE.lifecycleStatus,
                }] } })
              }
              console.error('[mw] case-list:', err.message)
              handleApiError(res, err)
            } finally { client?.release?.() }
          })()
          return
        }

        // ── Case Members APIs ──
        const cmMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/members\/?(\?.*)?$/)
        if (cmMatch) {
          const caseId = decodeURIComponent(cmMatch[1])
          if (m === 'GET') {
            // List case members
            ;(async () => {
              const client = await pool.connect()
              try {
                const tenantId = await setTenantContext(client, req)
                if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
                const { rows } = await client.query(
                  `SELECT cm.user_id, cm.member_role, cm.joined_at,
                          tu.display_name, tu.login_name, tu.role_code
                   FROM tenant_app.case_members cm
                   JOIN tenant_app.tenant_users tu ON tu.user_id = cm.user_id
                   WHERE cm.case_id = $1 AND cm.tenant_id=$2 ORDER BY cm.joined_at ASC`, [caseId, tenantId])
                const members = rows.map((r: any) => ({
                  userId: r.user_id, memberRole: r.member_role, joinedAt: r.joined_at?.toISOString(),
                  displayName: r.display_name, loginName: r.login_name, roleCode: r.role_code,
                }))
                json(res, 200, { code: 'OK', data: members })
              } catch (err: any) { handleApiError(res, err) }
              finally { client.release() }
            })()
            return
          }
          if (m === 'POST') {
            // Add case member
            ;(async () => {
              const body = await parseBody(req)
              const userId = (body.userId || '').trim()
              const memberRole = (body.memberRole || 'participant').trim()
              if (!userId) return json(res, 400, { code: 'BAD_REQUEST', message: 'userId required' })
              const tenantId = extractTenantId(req) || ''
              const client = await pool.connect()
              try {
                await setTenantContext(client, req)
                if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
                await client.query(
                  `INSERT INTO tenant_app.case_members (tenant_id, case_id, user_id, member_role)
                   VALUES ($1, $2, $3, $4) ON CONFLICT (case_id, user_id) DO UPDATE SET member_role = $4`,
                  [tenantId, caseId, userId, memberRole])
                json(res, 200, { code: 'OK', data: { caseId, userId, memberRole, message: '成员已添加' } })
              } catch (err: any) { handleApiError(res, err) }
              finally { client.release() }
            })()
            return
          }
          if (m === 'DELETE') {
            // Remove case member
            ;(async () => {
              const body = await parseBody(req)
              const userId = (body.userId || '').trim()
              if (!userId) return json(res, 400, { code: 'BAD_REQUEST', message: 'userId required' })
              const client = await pool.connect()
              try {
                const tenantId = await setTenantContext(client, req)
                if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
                await client.query('DELETE FROM tenant_app.case_members WHERE case_id=$1 AND user_id=$2 AND tenant_id=$3', [caseId, userId, tenantId])
                json(res, 200, { code: 'OK', data: { caseId, userId, message: '成员已移除' } })
              } catch (err: any) { handleApiError(res, err) }
              finally { client.release() }
            })()
            return
          }
        }

        // ── Case DETAIL (GET /api/tenant/cases/:caseId) ──
        const caseDetailMatch = url.match(/^\/api\/tenant\/cases\/([^/?]+)\/?$/)
        if (m === 'GET' && caseDetailMatch) {
          const caseId = decodeURIComponent(caseDetailMatch[1]);
          (async () => {
            let client: any = null
            try {
              client = await pool.connect()
              const tenantId = await setTenantContext(client, req)
              let rows: any[] = []
              try {
                const result = await client.query(
                  `SELECT c.id, c.case_no, c.case_title, c.stage_code, c.status,
                          c.risk_level, c.case_type, c.principal_amount, c.client_name,
                          c.filing_court, c.client_visible, c.created_at, c.updated_at,
                          COALESCE(to_jsonb(c)->>'case_category', NULL) AS case_category,
                          c.stage_data, c.reject_reason, c.owner_user_id,
                          c.process_stage, c.close_type, c.lifecycle_status,
                          c.manager_lawyer_id,
                          manager_tu.display_name AS manager_name,
                          c.trigger_doc_type, c.trigger_doc_no, c.trigger_doc_date,
                          c.cause_of_action, c.intake_date, c.special_goals,
                          c.related_case_no, c.currency_code,
                          c.procedure_category_l1, c.procedure_category_l2, c.principal_nature,
                          c.creditor_doc_type, c.case_source_status,
                          c.interest_amount, c.penalty_amount, c.execution_basis_no, c.due_diligence_memo
                   FROM tenant_app.cases c
                   LEFT JOIN tenant_app.tenant_users manager_tu ON manager_tu.tenant_id = c.tenant_id AND manager_tu.user_id = c.manager_lawyer_id
                   WHERE c.id = $1 AND c.tenant_id=$2`, [caseId, tenantId])
                rows = result.rows
              } catch (err: any) {
                if (err?.code !== '42703') throw err
                const fallback = await client.query(
                  `SELECT c.id, c.case_no, c.case_title, c.stage_code, c.status,
                          c.risk_level, c.case_type, c.principal_amount, c.client_name,
                          c.filing_court, c.client_visible, c.created_at, c.updated_at,
                          COALESCE(to_jsonb(c)->>'case_category', NULL) AS case_category,
                          c.stage_data, c.reject_reason, c.owner_user_id,
                          c.manager_lawyer_id,
                          manager_tu.display_name AS manager_name
                   FROM tenant_app.cases c
                   LEFT JOIN tenant_app.tenant_users manager_tu ON manager_tu.tenant_id = c.tenant_id AND manager_tu.user_id = c.manager_lawyer_id
                   WHERE c.id = $1 AND c.tenant_id=$2`, [caseId, tenantId])
                rows = fallback.rows.map((row: any) => ({
                  ...row,
                  process_stage: null,
                  close_type: null,
                  lifecycle_status: 'IN_PROGRESS',
                  trigger_doc_type: null,
                  trigger_doc_no: null,
                  trigger_doc_date: null,
                  cause_of_action: null,
                  intake_date: null,
                  special_goals: null,
                  related_case_no: null,
                  currency_code: 'CNY',
                  procedure_category_l1: null,
                  procedure_category_l2: null,
                  principal_nature: null,
                  creditor_doc_type: null,
                  case_source_status: null,
                  interest_amount: null,
                  penalty_amount: null,
                  execution_basis_no: null,
                  due_diligence_memo: null,
                }))
              }
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              const r = rows[0]
              json(res, 200, {
                code: 'OK',
                data: {
                  caseId: r.id, caseNo: r.case_no, caseName: r.case_title,
                  stageCode: r.stage_code, status: r.status || 'ACTIVE',
                  riskLevel: r.risk_level, caseType: r.case_type || 'exec_first',
                  caseCategory: r.case_category || null,
                  principalAmount: String(r.principal_amount || 0),
                  clientName: r.client_name,
                  managerLawyer: r.manager_name || r.manager_lawyer_id || null,
                  managerLawyerId: r.manager_lawyer_id || null,
                  filingCourt: r.filing_court,
                  respondentsCount: 0, assetClueCount: 0, evidenceCount: 0,
                  clientVisible: r.client_visible || false,
                  createdAt: r.created_at?.toISOString() || null,
                  updatedAt: r.updated_at?.toISOString() || null,
                  stageData: r.stage_data, rejectReason: r.reject_reason || null,
                  processStage: r.process_stage || 'PRE_LIT_PREP',
                  closeType: r.close_type || null,
                  lifecycleStatus: r.lifecycle_status || 'IN_PROGRESS',
                  triggerDocType: r.trigger_doc_type || null,
                  triggerDocNo: r.trigger_doc_no || null,
                  triggerDocDate: r.trigger_doc_date || null,
                  causeOfAction: r.cause_of_action || null,
                  intakeDate: r.intake_date || null,
                  specialGoals: r.special_goals || null,
                  relatedCaseNo: r.related_case_no || null,
                  currencyCode: r.currency_code || 'CNY',
                  procedureCategoryL1: r.procedure_category_l1 || null,
                  procedureCategoryL2: r.procedure_category_l2 || null,
                  principalNature: r.principal_nature || null,
                  creditorDocType: r.creditor_doc_type || null,
                  caseSourceStatus: r.case_source_status || null,
                  interestAmount: r.interest_amount != null ? String(r.interest_amount) : null,
                  penaltyAmount: r.penalty_amount != null ? String(r.penalty_amount) : null,
                  executionBasisNo: r.execution_basis_no || null,
                  dueDiligenceMemo: r.due_diligence_memo || null,
                },
              })
            } catch (err: any) {
              if (isDbOfflineError(err) && isPreviewTenantRequest(req) && isPreviewCaseId(caseId)) {
                return json(res, 200, {
                  code: 'OK',
                  data: buildPreviewCaseDetailPayload(caseId),
                })
              }
              console.error('[mw] case-detail:', err.message)
              handleApiError(res, err)
            } finally { client?.release?.() }
          })()
          return
        }

        // ── Case CREATE (POST /api/tenant/cases) ──
        if (m === 'POST' && /^\/api\/tenant\/cases\/?$/.test(url)) {
          (async () => {
            const body = (await parseBody(req)) as any
            const previewTenantId = extractTenantId(req)
            const ownerId = extractUserId(req) || ''
            if (previewTenantId === DEV_PREVIEW_TENANT.tenantId) {
              let caseName = (body.caseName || '').trim()
              const clientName = (body.clientName || '').trim() || '示例委托人'
              const subjects = Array.isArray(body.subjects) ? body.subjects : []
              const sideA = subjects.filter((p: any) => (p.type === 'client' || p.type === 'applicant') && p.name?.trim())
              const sideB = subjects.filter((p: any) => p.type === 'respondent' && p.name?.trim())
              const cause = String(body.causeCode || body.basicInfo?.causeOfAction || '').trim()
              if (!ownerId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
              if (!caseName && sideA.length > 0 && sideB.length > 0 && cause) {
                const formatSide = (arr: any[]) => arr.length === 1 ? arr[0].name.trim() : `${arr[0].name.trim()}等${arr.length}人`
                caseName = `${formatSide(sideA)}与${formatSide(sideB)}${cause}执行案`
              }
              const stageCode = body.stageCode || body.agencyStage || 'PRE_PROCEDURE_NOT_STARTED'
              const riskLevel = body.riskLevel || 'MEDIUM'
              const status = body.status || 'ACTIVE'
              const caseType = body.caseType || body.agencyScope || 'STAGE_PROCESS'
              const filingCourt = body.filingCourt || body.baseInfo?.filingCourt || null
              const principalAmount = body.principalAmount ? (parseFloat(body.principalAmount) || 0) : 0
              const previewCaseId = `CASE-PREVIEW-${genId(6)}`
              const previewCaseNo = `LC-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}`
              const previewPartyCount = subjects.length
              return json(res, 200, {
                code: 'OK',
                data: {
                  caseId: previewCaseId,
                  id: previewCaseId,
                  caseNo: previewCaseNo,
                  caseName: caseName || body.caseName || '示例建档案件',
                  stageCode,
                  status,
                  riskLevel,
                  caseType,
                  agencyScope: body.agencyScope || body.caseType || null,
                  agencyStage: body.agencyStage || null,
                  agencyMatter: body.agencyMatter || null,
                  baseStatus: body.baseStatus || null,
                  principalAmount: String(principalAmount),
                  clientName,
                  managerLawyer: null,
                  filingCourt,
                  respondentsCount: 0,
                  assetClueCount: 0,
                  evidenceCount: 0,
                  clientVisible: false,
                  processStage: body.processStage || null,
                  closeType: null,
                  lifecycleStatus: status === 'PENDING_REVIEW' ? 'INTAKE_REVIEWING' : 'PROCESSING',
                  triggerDocType: null,
                  triggerDocNo: null,
                  triggerDocDate: null,
                  taskCount: 0,
                  partyCount: previewPartyCount,
                  battleCenterReady: true,
                  intakeInitialized: true,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
              })
            }
            let client: PoolClient | null = null
            try {
              client = await pool.connect()
              const db = client as PoolClient
              const tenantId = await setTenantContext(db, req)
              if (!ownerId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
              let caseName = (body.caseName || '').trim()
              const clientName = (body.clientName || '').trim()

              // => Auto Case Name Generator (Secure Backend Replication)
              const subjects = Array.isArray(body.subjects) ? body.subjects : []
              const sideA = subjects.filter((p: any) => (p.type === 'client' || p.type === 'applicant') && p.name?.trim())
              const sideB = subjects.filter((p: any) => p.type === 'respondent' && p.name?.trim())
              const cause = String(body.causeCode || body.basicInfo?.causeOfAction || '').trim()

              if (!caseName && sideA.length > 0 && sideB.length > 0 && cause) {
                const formatSide = (arr: any[]) => arr.length === 1 ? arr[0].name.trim() : `${arr[0].name.trim()}等${arr.length}人`
                const nameA = formatSide(sideA)
                const nameB = formatSide(sideB)
                const typeMap: Record<string, string> = {
                  'lit_first': '诉讼', 'lit_second': '诉讼', 'lit_retrial': '诉讼',
                  'deriv_objection': '衍生诉讼', 'deriv_exec': '衍生诉讼', 'deriv_bankruptcy': '破产',
                  'arb_general': '仲裁', 'arb_retrial': '仲裁',
                  'exec_full': '执行', 'exec_preserve': '保全', 'exec_restore': '恢执',
                  'nonlit_general': '非诉'
                }
                const typePrefix = typeMap[body.caseType as string] || '执行'
                const suffix = typePrefix.endsWith('案') ? typePrefix : typePrefix + '案'
                caseName = `${nameA}与${nameB}${cause}${suffix}`
              }
              // <= End Auto Case Name Generator

              if (!caseName) return json(res, 400, { code: 'BAD_REQUEST', message: 'caseName is required or cannot be generated' })
              if (!clientName) return json(res, 400, { code: 'BAD_REQUEST', message: 'clientName is required' })

              const caseId = 'CASE-' + genId(8)
              const stageCode = body.stageCode || 'INTAKE'
              const riskLevel = body.riskLevel || 'MEDIUM'
              const status = body.status || 'ACTIVE'
              const caseType = body.caseType || 'FULL_PROCESS'
              const filingCourt = body.filingCourt || body.baseInfo?.filingCourt || null
              const principalAmount = body.principalAmount ? (parseFloat(body.principalAmount) || 0) : 0
              const manualCaseNo = String(body.caseNo || body.baseInfo?.caseNo || '').trim()

              await db.query('BEGIN')

              let caseNo = manualCaseNo
              if (manualCaseNo) {
                const duplicateCaseNo = await db.query(
                  'SELECT 1 FROM tenant_app.cases WHERE tenant_id=$1 AND case_no=$2 LIMIT 1',
                  [tenantId, manualCaseNo]
                )
                if (duplicateCaseNo.rows.length > 0) {
                  await db.query('ROLLBACK').catch(() => {})
                  return json(res, 409, { code: 'CONFLICT', message: '案件编号已存在，请更换' })
                }
              } else {
                try {
                  const seqRes = await db.query('SELECT tenant_app.next_case_no($1) AS case_no', [tenantId])
                  caseNo = seqRes.rows[0]?.case_no
                } catch (seqErr: any) {
                  if (seqErr.message.includes('function tenant_app.next_case_no') || seqErr.message.includes('relation "tenant_app.case_number_seq" does not exist')) {
                    await db.query('ROLLBACK').catch(() => {})
                    return json(res, 500, {
                      code: 'CONFIG_ERROR',
                      message: '数据库缺少案件号生成架构 (缺少 V012 / V20260324_8600 迁移)，请联系系统管理员执行迁移脚本。',
                    })
                  }
                  if (seqErr.code === '42501' || seqErr.message.includes('case_number_seq') || seqErr.message.includes('row-level security')) {
                    caseNo = `LC-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}`
                  } else {
                    throw seqErr
                  }
                }
              }

              let stageDataObj: Record<string, any> = {}
              try {
                stageDataObj = body.intakeSnapshot ? JSON.parse(String(body.intakeSnapshot || '{}')) : {}
              } catch {
                stageDataObj = {}
              }
              stageDataObj.sourceLawyerId = body.sourceLawyerId || null
              stageDataObj.leadLawyerId = body.leadLawyerId || null
              stageDataObj.causeCode = body.causeCode || null
              stageDataObj.causeRemark = body.causeRemark || null
              stageDataObj.summary = body.summary || body.baseInfo?.summary || null

              const lifecycleConstraintRes = await db.query(
                `SELECT pg_get_constraintdef(c.oid) AS def
                   FROM pg_constraint c
                   JOIN pg_class rel ON rel.oid = c.conrelid
                   JOIN pg_namespace n ON n.oid = rel.relnamespace
                  WHERE n.nspname = $1 AND rel.relname = $2 AND c.conname = 'chk_lifecycle_status'
                  LIMIT 1`,
                ['tenant_app', 'cases']
              )
              const lifecycleConstraintDef = String(lifecycleConstraintRes.rows[0]?.def || '').toUpperCase()
              const usesLegacyLifecycleConstraint = lifecycleConstraintDef.includes('IN_PROGRESS') || lifecycleConstraintDef.includes('INTAKE_REVIEW') || lifecycleConstraintDef.includes('MANDATE_TERMINATED')
              const lifecycleStatus = status === 'PENDING_REVIEW'
                ? (usesLegacyLifecycleConstraint ? 'INTAKE_REVIEW' : 'INTAKE_REVIEWING')
                : (usesLegacyLifecycleConstraint ? 'IN_PROGRESS' : 'PROCESSING')
              const createAssignments = await resolveCreateCaseAssignments(
                db,
                tenantId,
                extractCurrentTeamIdHint(req),
                ownerId,
                body,
              )
              const effectiveOwnerId = createAssignments.effectiveOwnerId || ownerId

              const hasCaseStageData = await hasTableColumn(db, 'tenant_app', 'cases', 'stage_data')
              const caseStageDataType = hasCaseStageData ? await getTableColumnDataType(db, 'tenant_app', 'cases', 'stage_data') : null
              const caseInsertEntries: Array<{ column: string; value?: any; expression?: string; cast?: string }> = [
                { column: 'id', value: caseId },
                { column: 'tenant_id', value: tenantId },
                { column: 'case_no', value: caseNo },
                { column: 'case_title', value: caseName },
                { column: 'stage_code', value: stageCode },
                { column: 'case_type', value: caseType },
                { column: 'risk_level', value: riskLevel },
                { column: 'client_name', value: clientName },
                { column: 'filing_court', value: filingCourt },
                { column: 'principal_amount', value: principalAmount },
                { column: 'owner_user_id', value: effectiveOwnerId },
                { column: 'client_visible', value: false },
                { column: 'status', value: status },
              ]
              if (hasCaseStageData) {
                caseInsertEntries.push({
                  column: 'stage_data',
                  value: JSON.stringify(stageDataObj),
                  cast: caseStageDataType === 'json' ? 'json' : 'jsonb',
                })
              }

              const causeOfAction = cause ? (body.causeRemark ? `${cause}|${String(body.causeRemark).trim()}` : cause) : null
              const optionalCaseColumns: Array<[string, any]> = [
                ['process_stage', body.processStage || null],
                ['lifecycle_status', lifecycleStatus],
                ['cause_of_action', causeOfAction],
                ['intake_date', body.baseInfo?.intakeDate || null],
                ['case_developer', body.baseInfo?.caseDeveloper || null],
                ['special_goals', body.baseInfo?.specialGoal || null],
                ['related_case_no', body.baseInfo?.relatedCaseNo || null],
                ['applicant_same_as_client', body.applicantSameAsClient === true],
              ]
              for (const [columnName, columnValue] of optionalCaseColumns) {
                if (await hasTableColumn(db, 'tenant_app', 'cases', columnName)) {
                  caseInsertEntries.push({ column: columnName, value: columnValue })
                }
              }
              if (await hasTableColumn(db, 'tenant_app', 'cases', 'created_at')) {
                caseInsertEntries.push({ column: 'created_at', expression: 'NOW()' })
              }
              if (await hasTableColumn(db, 'tenant_app', 'cases', 'updated_at')) {
                caseInsertEntries.push({ column: 'updated_at', expression: 'NOW()' })
              }

              const caseInsertColumns: string[] = []
              const caseInsertPlaceholders: string[] = []
              const caseInsertValues: any[] = []
              for (const entry of caseInsertEntries) {
                caseInsertColumns.push(entry.column)
                if (entry.expression) {
                  caseInsertPlaceholders.push(entry.expression)
                  continue
                }
                caseInsertValues.push(entry.value)
                const placeholderIndex = caseInsertValues.length
                caseInsertPlaceholders.push(entry.cast ? `$${placeholderIndex}::${entry.cast}` : `$${placeholderIndex}`)
              }

              await db.query(
                `INSERT INTO tenant_app.cases (${caseInsertColumns.join(', ')}) VALUES (${caseInsertPlaceholders.join(', ')})`,
                caseInsertValues
              )

              // 1. Insert Members
              if (createAssignments.caseMembers.length > 0) {
                for (const member of createAssignments.caseMembers) {
                  await db.query(
                    `INSERT INTO tenant_app.case_members (tenant_id, case_id, user_id, member_role)
                     VALUES ($1, $2, $3, $4) ON CONFLICT (case_id, user_id) DO UPDATE SET member_role = $4`,
                    [tenantId, caseId, member.userId, normalizeCreateCaseMemberRole(member.role)]
                  )
                }
              }

              // 2. Insert Subjects & Subject Relations
              if (Array.isArray(body.subjects) && body.subjects.length > 0) {
                for (const sub of body.subjects) {
                  const subjectId = 'SUB-' + genId(8)
                  const subKind = sub.type === 'client' ? 'ORGANIZATION' : 'INDIVIDUAL'
                  await db.query(
                    `INSERT INTO tenant_app.subjects (id, tenant_id, name, subject_kind, id_number, address, service_address, phone, email)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                    [subjectId, tenantId, sub.name || '', subKind,
                     sub.idNumber || null, sub.address || null, sub.serviceAddress || null, sub.phone || null, sub.email || null]
                  )
                  // Map client -> APPLICANT or equivalent role
                  let subRole = sub.type ? sub.type.toUpperCase() : 'RELATED'
                  if (subRole === 'CLIENT') subRole = 'APPLICANT'
                  await db.query(
                    `INSERT INTO tenant_app.case_subjects (id, tenant_id, case_id, subject_id, role_in_case)
                     VALUES ($1, $2, $3, $4, $5)`,
                    ['CSUB-' + genId(8), tenantId, caseId, subjectId, subRole]
                  )
                }
              }

              // 3. Insert Legal Basis
              if (body.legalBasis && body.legalBasis.docName) {
                await ensureCaseLegalBasisTable(db)
                await db.query(
                  `INSERT INTO tenant_app.case_legal_basis (id, tenant_id, case_id, doc_name, doc_no, making_court, making_date, effective_date, performance_due_date, judgment_content)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                  ['CLB-' + genId(8), tenantId, caseId, body.legalBasis.docName, body.legalBasis.docNo || null,
                   body.legalBasis.makingCourt || null, body.legalBasis.makingDate || null, body.legalBasis.effectiveDate || null,
                   body.legalBasis.performanceDueDate || null, body.legalBasis.judgmentContent || null]
                )
              }

              // 4. Insert Claim Items (aligned with interest module case_claim_items)
              if (Array.isArray(body.claimItems) && body.claimItems.length > 0) {
                for (let si = 0; si < body.claimItems.length; si++) {
                  const ci = body.claimItems[si]
                  const ciId = 'CI-' + genId(8)
                  const fixedAmt = ci.amountMode === 'FIXED' ? (parseFloat(ci.amount) || 0) : (ci.amountMode === 'FORMULA' ? (parseFloat(ci.formulaAmount) || 0) : 0)
                  await db.query(
                    `INSERT INTO tenant_app.case_claim_items
                      (id, tenant_id, case_id, category, label, amount, currency, amount_mode,
                       base_amount, rate_ref_type, rate_value, start_date, due_date, note, sort_order, created_by)
                     VALUES ($1,$2,$3,$4,$5,$6,'CNY',$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
                    [ciId, tenantId, caseId, ci.category || 'OTHER_MONEY', ci.label || '',
                     fixedAmt, ci.amountMode || 'FIXED',
                     ci.amountMode === 'RATE_CALC' ? (parseFloat(ci.baseAmount) || null) : null,
                     ci.rateRefType || null,
                     ci.rateValue ? parseFloat(ci.rateValue) : null,
                     ci.startDate || null, ci.dueDate || null,
                     ci.note || ci.formulaDesc || null, si, 'system']
                  )
                }
              }
              // Legacy: also insert into case_amount_items for backward compat
              if (Array.isArray(body.amountItems) && body.amountItems.length > 0) {
                for (const amt of body.amountItems) {
                  const amtValue = amt.amount ? parseFloat(amt.amount) : 0
                  const formulaStr = amt.method === 'floating' ? `Base: ${amt.rate}, Start: ${amt.startDate}, Target: ${amt.endDate}` : null
                  await db.query(
                    `INSERT INTO tenant_app.case_amount_items (id, tenant_id, case_id, item_type, amount, calculation_formula, remark)
                     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                    ['CAI-' + genId(8), tenantId, caseId, amt.category || 'OTHER', amtValue, formulaStr, amt.remark || null]
                  )
                }
              }

              // 5. Insert Fee Agreement
              if (body.feeAgreement && body.feeAgreement.feeType) {
                await db.query(
                  `INSERT INTO tenant_app.case_fee_agreements (id, tenant_id, case_id, fee_type, expenses_assumption, remark)
                   VALUES ($1, $2, $3, $4, $5, $6)`,
                  ['CFA-' + genId(8), tenantId, caseId, body.feeAgreement.feeType,
                   `Travel: ${body.feeAgreement.travelExpense}, Court: ${body.feeAgreement.courtFee}`,
                   body.feeAgreement.otherExpenseNote || null]
                )
              }

              // 6. Insert Asset Clues
              if (Array.isArray(body.clues) && body.clues.length > 0) {
                for (const clue of body.clues) {
                   const catMap: Record<string,string> = { '银行账户': 'BANK_ACCOUNT', '房产线索': 'PROPERTY', '车辆线索': 'VEHICLE', '网络资金账户': 'DIGITAL', '到期债权/应收账款': 'RECEIVABLE', '股权/证券': 'EQUITY', '债务人下落': 'OTHER', '联系方式': 'OTHER', '住所/经常活动地': 'OTHER', '工作单位/经营场所': 'OTHER', '收入线索': 'OTHER', '其他线索': 'OTHER' }
                   await db.query(
                     `INSERT INTO tenant_app.asset_clues (id, tenant_id, case_id, clue_type, title, source_type, detail_json, verification_status, summary, created_by)
                      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'PENDING', $8, $9)`,
                     ['CLUE-' + genId(8), tenantId, caseId, catMap[clue.category] || 'OTHER',
                      clue.detail || clue.fileName || '未命名线索', 'PARTY_REPORT',
                      JSON.stringify({ originalCategory: clue.category, summary: clue.detail, originalSource: clue.source, fileId: clue.fileId, fileName: clue.fileName }),
                      clue.detail || null,
                      ownerId]
                   )
                }
              }

              // Audit event
              const eventId = 'AE-' + genId(8)
              const actionCode = status === 'PENDING_REVIEW' ? 'INTAKE_SUBMITTED' : 'CASE_CREATED'
              try {
                await db.query('SAVEPOINT sp_case_create_audit')
                await db.query(
                  `INSERT INTO tenant_app.audit_events
                   (id, tenant_id, actor_user_id, action_code, target_type, target_id,
                    result_code, reason, extra_json, created_at)
                   VALUES ($1,$2,$3,$4,'CASE',$5,'SUCCESS',$6,$7::jsonb,NOW())`,
                  [eventId, tenantId, ownerId, actionCode, caseId,
                    status === 'PENDING_REVIEW' ? '提交收案审核: ' + caseName : '新建案件: ' + caseName,
                    body.intakeSnapshot || '{}']
                )
                await db.query('RELEASE SAVEPOINT sp_case_create_audit')
              } catch (auditErr: any) {
                await db.query('ROLLBACK TO SAVEPOINT sp_case_create_audit').catch(() => {})
                console.warn('[mw] case-create audit skipped:', auditErr.message)
              }

              await db.query('COMMIT')

              console.log(`[mw] case-create: ${caseId} status=${status}`)

              json(res, 200, {
                code: 'OK',
                data: {
                  caseId, caseNo, caseName, stageCode, status, riskLevel, caseType,
                  principalAmount: String(principalAmount),
                  clientName, managerLawyer: null, filingCourt,
                  respondentsCount: 0, assetClueCount: 0, evidenceCount: 0,
                  clientVisible: false,
                  processStage: body.processStage || null,
                  closeType: null,
                  lifecycleStatus,
                  triggerDocType: null, triggerDocNo: null, triggerDocDate: null,
                  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
                },
              })
            } catch (err: any) {
              await client?.query('ROLLBACK').catch(() => {})
              if (isDbOfflineError(err) && previewTenantId === DEV_PREVIEW_TENANT.tenantId) {
                let caseName = (body.caseName || '').trim()
                const clientName = (body.clientName || '').trim() || '示例委托人'
                const subjects = Array.isArray(body.subjects) ? body.subjects : []
                const sideA = subjects.filter((p: any) => (p.type === 'client' || p.type === 'applicant') && p.name?.trim())
                const sideB = subjects.filter((p: any) => p.type === 'respondent' && p.name?.trim())
                const cause = String(body.causeCode || body.basicInfo?.causeOfAction || '').trim()
                if (!caseName && sideA.length > 0 && sideB.length > 0 && cause) {
                  const formatSide = (arr: any[]) => arr.length === 1 ? arr[0].name.trim() : `${arr[0].name.trim()}等${arr.length}人`
                  caseName = `${formatSide(sideA)}与${formatSide(sideB)}${cause}执行案`
                }
                const stageCode = body.stageCode || body.agencyStage || 'PRE_PROCEDURE_NOT_STARTED'
                const riskLevel = body.riskLevel || 'MEDIUM'
                const status = body.status || 'ACTIVE'
                const caseType = body.caseType || body.agencyScope || 'STAGE_PROCESS'
                const filingCourt = body.filingCourt || body.baseInfo?.filingCourt || null
                const principalAmount = body.principalAmount ? (parseFloat(body.principalAmount) || 0) : 0
                const previewCaseId = `CASE-PREVIEW-${genId(6)}`
                const previewCaseNo = `LC-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}`
                const previewCaseName = caseName || body.caseName || '示例建档案件'
                const previewStageCode = stageCode || 'PRE_PROCEDURE_NOT_STARTED'
                const previewPartyCount = Array.isArray(body.subjects) ? body.subjects.length : 0
                return json(res, 200, {
                  code: 'OK',
                  data: {
                    caseId: previewCaseId,
                    id: previewCaseId,
                    caseNo: previewCaseNo,
                    caseName: previewCaseName,
                    stageCode: previewStageCode,
                    status,
                    riskLevel,
                    caseType,
                    agencyScope: body.agencyScope || body.caseType || null,
                    agencyStage: body.agencyStage || null,
                    agencyMatter: body.agencyMatter || null,
                    baseStatus: body.baseStatus || null,
                    principalAmount: String(principalAmount),
                    clientName,
                    managerLawyer: null,
                    filingCourt,
                    respondentsCount: 0,
                    assetClueCount: 0,
                    evidenceCount: 0,
                    clientVisible: false,
                    processStage: body.processStage || null,
                    closeType: null,
                    lifecycleStatus: status === 'PENDING_REVIEW' ? 'INTAKE_REVIEWING' : 'PROCESSING',
                    triggerDocType: null,
                    triggerDocNo: null,
                    triggerDocDate: null,
                    taskCount: 0,
                    partyCount: previewPartyCount,
                    battleCenterReady: true,
                    intakeInitialized: true,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  },
                })
              }
              console.error('[mw] case-create:', err.message)
              handleApiError(res, err)
            } finally { client?.release() }
          })()
          return
        }

        // ── Case update (PATCH /api/tenant/cases/:caseId) ── for approve/reject/resubmit
        const caseUpdateMatch = url.match(/^\/api\/tenant\/cases\/([^/?]+)\/?$/)
        if (m === 'PATCH' && caseUpdateMatch) {
          const caseId = decodeURIComponent(caseUpdateMatch[1]);
          (async () => {
            let client: any = null
            let body: Record<string, any> = {}
            let stage = 'init'
            try {
              stage = 'parseBody'
              body = await parseBody(req)
              stage = 'connect'
              client = await pool.connect()
              stage = 'begin'
              await client.query('BEGIN')
              await client.query("SET LOCAL statement_timeout = '10000ms'")
              await client.query("SET LOCAL lock_timeout = '3000ms'")

              stage = 'setTenantContext'
              const tenantId = await setTenantContext(client, req)
              stage = 'loadCurrentCase'
              const { rows } = await client.query('SELECT id, case_no, case_title, status, stage_code, risk_level, stage_data FROM tenant_app.cases WHERE id=$1 AND tenant_id=$2', [caseId, tenantId])
              if (!rows.length) {
                await client.query('ROLLBACK').catch(() => {})
                return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              }

              stage = 'detectCaseCategorySupport'
              const supportsCaseCategory = await hasTableColumn(client, 'tenant_app', 'cases', 'case_category').catch(() => false)
              let stageDataForUpdate: Record<string, any> | null = null
              const ensureStageDataForUpdate = () => {
                if (stageDataForUpdate) return
                const currentStageData = rows[0]?.stage_data
                stageDataForUpdate = currentStageData && typeof currentStageData === 'object'
                  ? { ...currentStageData }
                  : {}
              }

              const sets: string[] = []
              const vals: any[] = []
              let idx = 1
              if (body.status) { sets.push(`status=$${idx++}`); vals.push(body.status) }
              if (body.stageCode) { sets.push(`stage_code=$${idx++}`); vals.push(body.stageCode) }
              if (body.caseName) { sets.push(`case_title=$${idx++}`); vals.push(body.caseName) }
              if (body.riskLevel) { sets.push(`risk_level=$${idx++}`); vals.push(body.riskLevel) }
              if (body.clientName) { sets.push(`client_name=$${idx++}`); vals.push(body.clientName) }
              if (body.filingCourt) { sets.push(`filing_court=$${idx++}`); vals.push(body.filingCourt) }
              if ('caseCategory' in body) {
                const normalizedCaseCategory = body.caseCategory ? String(body.caseCategory).trim().toUpperCase() : ''
                if (supportsCaseCategory) {
                  sets.push(`case_category=$${idx++}`)
                  vals.push(normalizedCaseCategory || null)
                } else if (normalizedCaseCategory) {
                  sets.push(`stage_data=COALESCE(stage_data, '{}'::jsonb) || $${idx++}::jsonb`)
                  vals.push(JSON.stringify({ caseCategory: normalizedCaseCategory }))
                }
              }
              if ('managerLawyerId' in body) { sets.push(`manager_lawyer_id=$${idx++}`); vals.push(body.managerLawyerId || null) }
              if (body.principalAmount) { sets.push(`principal_amount=$${idx++}`); vals.push(parseFloat(body.principalAmount)) }
              if ('executionBasisNo' in body) {
                sets.push(`execution_basis_no=$${idx++}`)
                vals.push(body.executionBasisNo || null)
                ensureStageDataForUpdate()
                stageDataForUpdate!.executionBasisNo = body.executionBasisNo || null
              }
              if (body.intakeSnapshot) { sets.push(`stage_data=$${idx++}::jsonb`); vals.push(body.intakeSnapshot) }
              if (body.rejectReason) { sets.push(`reject_reason=$${idx++}`); vals.push(body.rejectReason) }
              if (stageDataForUpdate !== null && !body.intakeSnapshot) {
                sets.push(`stage_data=$${idx++}::jsonb`)
                vals.push(JSON.stringify(stageDataForUpdate || {}))
              }
              sets.push('updated_at=NOW()')
              vals.push(caseId)

              vals.push(tenantId)
              stage = 'updateCase'
              await client.query(`UPDATE tenant_app.cases SET ${sets.join(', ')} WHERE id=$${idx} AND tenant_id=$${idx + 1}`, vals)

              // If rejecting, store rejectReason in audit_events
              if (body.status === 'REJECTED' && body.rejectReason) {
                stage = 'insertRejectAudit'
                const { rows: tRows } = await client.query("SELECT tenant_id FROM tenant_app.cases WHERE id=$1 AND tenant_id=$2", [caseId, tenantId])
                const tid = tRows[0]?.tenant_id || 'T-UNKNOWN'
                const eid = 'AE-' + genId(8)
                await client.query(
                  `INSERT INTO tenant_app.audit_events
                   (id, tenant_id, actor_user_id, action_code, target_type, target_id,
                    result_code, reason, extra_json, created_at)
                   VALUES ($1,$2,'system','INTAKE_REJECTED','CASE',$3,'SUCCESS',$4,$5::jsonb,NOW())`,
                  [eid, tid, caseId, body.rejectReason, JSON.stringify({rejectReason: body.rejectReason})]
                )
              }

              let updatedRows: any[] = []
              try {
                stage = 'loadUpdatedCase'
                const updated = await client.query(
                  `SELECT c.id, c.case_no, c.case_title, c.status, c.stage_code, c.risk_level,
                    c.client_name, c.principal_amount, c.filing_court,
                    c.manager_lawyer_id, c.execution_basis_no,
                    c.case_category,
                          manager_tu.display_name AS manager_name,
                    c.stage_data, c.reject_reason, c.process_stage, c.close_type
                   FROM tenant_app.cases c
                   LEFT JOIN tenant_app.tenant_users manager_tu ON manager_tu.tenant_id = c.tenant_id AND manager_tu.user_id = c.manager_lawyer_id
                   WHERE c.id=$1`, [caseId])
                updatedRows = updated.rows
              } catch (err: any) {
                if (err?.code !== '42703') throw err
                const updated = await client.query(
                  `SELECT c.id, c.case_no, c.case_title, c.status, c.stage_code, c.risk_level,
                    c.client_name, c.principal_amount, c.filing_court,
                    c.manager_lawyer_id, c.execution_basis_no,
                          manager_tu.display_name AS manager_name,
                    c.stage_data, c.reject_reason
                   FROM tenant_app.cases c
                   LEFT JOIN tenant_app.tenant_users manager_tu ON manager_tu.tenant_id = c.tenant_id AND manager_tu.user_id = c.manager_lawyer_id
                   WHERE c.id=$1`, [caseId])
                updatedRows = updated.rows.map((row: any) => ({
                  ...row,
                  case_category: null,
                  process_stage: null,
                  close_type: null,
                }))
              }
              const r = updatedRows[0]
              stage = 'commit'
              await client.query('COMMIT')
              console.log(`[mw] case-update: ${caseId} -> status=${r.status} stage=${r.stage_code}`)
              json(res, 200, {
                code: 'OK',
                data: {
                  caseId: r.id, caseNo: r.case_no, caseName: r.case_title,
                  status: r.status, stageCode: r.stage_code, riskLevel: r.risk_level,
                  caseCategory: r.case_category || null,
                  clientName: r.client_name, principalAmount: r.principal_amount,
                  managerLawyer: r.manager_name || r.manager_lawyer_id || null,
                  managerLawyerId: r.manager_lawyer_id || null,
                  filingCourt: r.filing_court,
                  stageData: r.stage_data, rejectReason: r.reject_reason,
                  processStage: r.process_stage || 'PRE_LIT_PREP',
                  closeType: r.close_type || null,
                  executionBasisNo: r.execution_basis_no || null,
                },
              })
            } catch (err: any) {
              await client?.query?.('ROLLBACK').catch(() => {})

              if (caseId === DEV_PREVIEW_CASE.id && (isDbOfflineError(err) || stage === 'connect')) {
                if (typeof body.caseName === 'string' && body.caseName.trim()) {
                  DEV_PREVIEW_CASE.caseName = body.caseName.trim()
                }
                if (typeof body.stageCode === 'string' && body.stageCode.trim()) {
                  DEV_PREVIEW_CASE.stageCode = body.stageCode.trim().toUpperCase()
                }
                if (typeof body.status === 'string' && body.status.trim()) {
                  DEV_PREVIEW_CASE.status = body.status.trim().toUpperCase()
                }
                if (typeof body.riskLevel === 'string' && body.riskLevel.trim()) {
                  DEV_PREVIEW_CASE.riskLevel = body.riskLevel.trim().toUpperCase()
                }
                if (typeof body.clientName === 'string' && body.clientName.trim()) {
                  DEV_PREVIEW_CASE.clientName = body.clientName.trim()
                }
                if (typeof body.filingCourt === 'string' && body.filingCourt.trim()) {
                  DEV_PREVIEW_CASE.filingCourt = body.filingCourt.trim()
                }
                if (body.principalAmount != null && body.principalAmount !== '') {
                  DEV_PREVIEW_CASE.principalAmount = String(body.principalAmount)
                }

                if ('caseCategory' in body) {
                  const normalizedCaseCategory = body.caseCategory ? String(body.caseCategory).trim().toUpperCase() : ''
                  if (normalizedCaseCategory) {
                    DEV_PREVIEW_CASE.caseCategory = normalizedCaseCategory
                    const previewCaseTypeByCategory: Record<string, string> = {
                      EXECUTION: 'exec_full',
                      LITIGATION: 'lit_first',
                      LITIGATION_EXECUTION: 'exec_full',
                      ARBITRATION: 'arb_general',
                      BANKRUPTCY: 'deriv_bankruptcy',
                      NONLITIGATION: 'nonlit_general',
                    }
                    DEV_PREVIEW_CASE.caseType = previewCaseTypeByCategory[normalizedCaseCategory] || DEV_PREVIEW_CASE.caseType
                  }
                }

                DEV_PREVIEW_CASE.updatedAt = new Date().toISOString()

                return json(res, 200, {
                  code: 'OK',
                  data: {
                    caseId: DEV_PREVIEW_CASE.id,
                    caseNo: DEV_PREVIEW_CASE.caseNo,
                    caseName: DEV_PREVIEW_CASE.caseName,
                    status: DEV_PREVIEW_CASE.status,
                    stageCode: DEV_PREVIEW_CASE.stageCode,
                    riskLevel: DEV_PREVIEW_CASE.riskLevel,
                    caseType: DEV_PREVIEW_CASE.caseType,
                    caseCategory: DEV_PREVIEW_CASE.caseCategory,
                    clientName: DEV_PREVIEW_CASE.clientName,
                    principalAmount: DEV_PREVIEW_CASE.principalAmount,
                    managerLawyer: '王律师',
                    managerLawyerId: 'U-1001',
                    filingCourt: DEV_PREVIEW_CASE.filingCourt,
                    stageData: {},
                    rejectReason: null,
                    processStage: DEV_PREVIEW_CASE.processStage,
                    closeType: null,
                    updatedAt: DEV_PREVIEW_CASE.updatedAt,
                  },
                })
              }

              const baseMessage = err?.message || (typeof err === 'string' ? err : 'Case update failed')
              const errMessage = `${baseMessage} [stage:${stage}]`
              const normalizedErr = {
                ...(err && typeof err === 'object' ? err : {}),
                message: errMessage,
              }
              console.error('[mw] case-update:', errMessage, err)
              handleApiError(res, normalizedErr)
            } finally { client?.release?.() }
          })()
          return
        }

        // ── Case DELETE (DELETE /api/tenant/cases/:caseId) ── physical delete, team_lead only
        const caseDeleteMatch = url.match(/^\/api\/tenant\/cases\/([^/?]+)\/?$/)
        if (m === 'DELETE' && caseDeleteMatch) {
          const caseId = decodeURIComponent(caseDeleteMatch[1]);
          (async () => {
            // Parse & verify JWT from Authorization header
            const jwtPayload: any = verifyJwt(req) || {}
            if (!jwtPayload.user_id) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid or expired token' })
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const adminRoles = ['team_lead', 'team_admin', 'TEAM_LEAD', 'TEAM_ADMIN']
              if (!adminRoles.includes(jwtPayload.role_code || '')) {
                return json(res, 403, { code: 'FORBIDDEN', message: '仅团队管理员可以删除案件' })
              }
              const { rows } = await client.query(
                'SELECT id, tenant_id, case_no, case_title FROM tenant_app.cases WHERE id=$1 AND tenant_id=$2', [caseId, tenantId])
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '案件不存在' })
              const caseInfo = rows[0]

              await client.query('BEGIN')
              try {
                // Delete all related data (table names from ensure-schema.sql)
                await client.query('DELETE FROM tenant_app.case_collaborations WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.case_lifecycle_transitions WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.case_stage_transitions WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.case_tasks WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.case_members WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.case_events WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.case_subjects WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.documents WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.evidences WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.asset_clues WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.investigation_tracks WHERE case_id=$1', [caseId])
                await client.query('DELETE FROM tenant_app.notifications WHERE related_id=$1 AND related_type=$2', [caseId, 'CASE'])
                await client.query('DELETE FROM tenant_app.cases WHERE id=$1', [caseId])
                const eid = 'AE-' + genId(8)
                await client.query(
                  `INSERT INTO tenant_app.audit_events
                   (id, tenant_id, actor_user_id, action_code, target_type, target_id,
                    result_code, reason, extra_json, created_at)
                   VALUES ($1,$2,$3,'CASE_DELETED','CASE',$4,'SUCCESS','物理删除',$5::jsonb,NOW())`,
                  [eid, caseInfo.tenant_id, jwtPayload.user_id, caseId,
                   JSON.stringify({ caseNo: caseInfo.case_no, caseTitle: caseInfo.case_title })]
                )
                await client.query('COMMIT')
                console.log(`[mw] case-delete: ${caseId} (${caseInfo.case_no}) by ${jwtPayload.user_id}`)
                json(res, 200, { code: 'OK', data: { deleted: true, caseNo: caseInfo.case_no } })
              } catch (txErr: any) {
                await client.query('ROLLBACK')
                throw txErr
              }
            } catch (err: any) {
              console.error('[mw] case-delete:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Case Stage Transition (POST /api/tenant/cases/:caseId/stage-transition) ──
        const stageTransMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/stage-transition\/?$/)
        if (m === 'POST' && stageTransMatch) {
          const caseId = decodeURIComponent(stageTransMatch[1]);
          (async () => {
            const body = await parseBody(req)
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const operatorId = extractUserId(req) || ''
              if (!operatorId) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })

              // ── 权限闸门: 仅 team_lead / team_admin 可流转阶段 ──
              const jwtPayload = verifyJwt(req)
              if (!jwtPayload) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid or expired token' })
              const jwtRole = jwtPayload.role_code || ''
              const stageTransRoles = ['team_lead', 'team_admin', 'TEAM_LEAD', 'TEAM_ADMIN']
              if (!stageTransRoles.includes(jwtRole)) {
                return json(res, 403, { code: 'FORBIDDEN', message: '仅团队主管/管理员可执行阶段流转' })
              }

              const toStage = (body.toStage || '').trim()
              const closeType = (body.closeType || '').trim() || null
              const triggerDocType = (body.triggerDocType || '').trim()
              const triggerDocNo = (body.triggerDocNo || '').trim()
              const triggerDocDate = (body.triggerDocDate || '').trim()
              const remark = (body.remark || '').trim() || null

              // ── Validate required fields ──
              if (!toStage) return json(res, 400, { code: 'BAD_REQUEST', message: 'toStage is required' })
              if (!triggerDocType) return json(res, 400, { code: 'BAD_REQUEST', message: 'triggerDocType (触发文书类型) is required' })
              if (!triggerDocNo) return json(res, 400, { code: 'BAD_REQUEST', message: 'triggerDocNo (触发文书编号) is required' })
              if (!triggerDocDate) return json(res, 400, { code: 'BAD_REQUEST', message: 'triggerDocDate (触发文书日期) is required' })

              const validStages = ['PRE_LIT_PREP', 'PRE_EXEC_REVIEW', 'APPLY_EXEC', 'FIRST_EXEC', 'RESUME_EXEC', 'CLOSED']
              if (!validStages.includes(toStage)) return json(res, 422, { code: 'INVALID_STAGE', message: `无效目标阶段: ${toStage}` })

              const validCloseTypes = ['TERMINATED_CLOSE', 'END_EXEC_CLOSE', 'NON_EXEC_CLOSE', 'REJECT_APP_CLOSE', 'DISMISS_CASE_CLOSE', 'EXEC_DONE_CLOSE', 'SETTLED_CLOSE']
              if (toStage === 'CLOSED') {
                if (!closeType) return json(res, 422, { code: 'CLOSE_TYPE_REQUIRED', message: '结案时必须指定 closeType' })
                if (!validCloseTypes.includes(closeType)) return json(res, 422, { code: 'INVALID_CLOSE_TYPE', message: `无效结案子类型: ${closeType}` })
              }
              if (toStage !== 'CLOSED' && closeType) return json(res, 422, { code: 'CLOSE_TYPE_NOT_ALLOWED', message: '非结案阶段不允许指定 closeType' })

              // ── Fetch current case ──
              const { rows: caseRows } = await client.query(
                'SELECT id, tenant_id, process_stage, close_type, stage_code FROM tenant_app.cases WHERE id=$1 AND tenant_id=$2',
                [caseId, tenantId])
              if (!caseRows.length) return json(res, 404, { code: 'NOT_FOUND', message: '案件不存在' })
              const cs = caseRows[0]
              const fromStage: string = cs.process_stage || 'PRE_LIT_PREP'

              // ── State machine validation ──
              // 结案触发文书按 close_type 细化
              const CLOSE_TYPE_DOC_MAP: Record<string, string> = {
                TERMINATED_CLOSE:    '终本裁定书',
                END_EXEC_CLOSE:      '终结执行裁定书',
                NON_EXEC_CLOSE:      '不予执行裁定书',
                REJECT_APP_CLOSE:    '驳回申请裁定书',
                DISMISS_CASE_CLOSE:  '撤销案件裁定书',
                EXEC_DONE_CLOSE:     '执毕结案通知书',
                SETTLED_CLOSE:       '和解协议',
              }
              const TRANSITIONS: Record<string, { to: string; requiredDoc: string | null; fromCloseType?: string }[]> = {
                'PRE_LIT_PREP': [
                  { to: 'PRE_EXEC_REVIEW', requiredDoc: '立案通知书' },
                ],
                'PRE_EXEC_REVIEW': [
                  { to: 'APPLY_EXEC', requiredDoc: '生效法律文书' },
                ],
                'APPLY_EXEC': [
                  { to: 'FIRST_EXEC', requiredDoc: '执字号立案通知书' },
                ],
                'FIRST_EXEC': [
                  { to: 'CLOSED', requiredDoc: null },  // doc resolved by closeType
                ],
                'RESUME_EXEC': [
                  { to: 'CLOSED', requiredDoc: null },  // doc resolved by closeType
                ],
                'CLOSED': [
                  { to: 'RESUME_EXEC', requiredDoc: '执恢号立案通知书', fromCloseType: 'TERMINATED_CLOSE' },
                ],
              }

              const allowed = TRANSITIONS[fromStage] || []
              const rule = allowed.find(r => r.to === toStage)
              if (!rule) {
                return json(res, 422, {
                  code: 'TRANSITION_DENIED',
                  message: `不允许从 ${fromStage} 跳转到 ${toStage}`,
                  allowedTransitions: allowed.map(r => r.to),
                })
              }

              // For CLOSED -> RESUME_EXEC, must be TERMINATED_CLOSE
              if (rule.fromCloseType && cs.close_type !== rule.fromCloseType) {
                return json(res, 422, {
                  code: 'CLOSE_TYPE_MISMATCH',
                  message: `仅 ${rule.fromCloseType} 结案类型可恢复执行，当前: ${cs.close_type}`,
                })
              }

              // Validate trigger document type
              const expectedDoc = rule.requiredDoc || (closeType ? CLOSE_TYPE_DOC_MAP[closeType] : null)
              if (!expectedDoc) {
                return json(res, 422, {
                  code: 'TRIGGER_DOC_MISMATCH',
                  message: `无法确定 ${fromStage} → ${toStage} 所需触发文书（closeType=${closeType}）`,
                })
              }
              if (triggerDocType !== expectedDoc) {
                return json(res, 422, {
                  code: 'TRIGGER_DOC_MISMATCH',
                  message: `${fromStage} → ${toStage}` + (closeType ? ` (${closeType})` : '') + ` 需要触发文书类型: "${expectedDoc}"，实际: "${triggerDocType}"`,
                })
              }

              // ── Execute transition in transaction ──
              await client.query('BEGIN')
              try {
                // Update cases table
                await client.query(
                  `UPDATE tenant_app.cases
                   SET process_stage = $1,
                       close_type = $2,
                       trigger_doc_type = $3,
                       trigger_doc_no = $4,
                       trigger_doc_date = $5,
                       updated_at = NOW()
                   WHERE id = $6 AND tenant_id = $7`,
                  [toStage, toStage === 'CLOSED' ? closeType : null,
                   triggerDocType, triggerDocNo, triggerDocDate, caseId, tenantId])

                // Also sync stage_code for backward compat
                const stageCodeMap: Record<string, string> = {
                  PRE_LIT_PREP: 'INTAKE',
                  PRE_EXEC_REVIEW: 'INVESTIGATE',
                  APPLY_EXEC: 'EXECUTE',
                  FIRST_EXEC: 'ENFORCE',
                  RESUME_EXEC: 'RESUMED_EXEC',
                  CLOSED: 'CLOSED',
                }
                await client.query(
                  'UPDATE tenant_app.cases SET stage_code = $1 WHERE id = $2 AND tenant_id = $3',
                  [stageCodeMap[toStage] || toStage, caseId, tenantId])

                // Insert transition history
                const transId = 'STR-' + genId(8)
                await client.query(
                  `INSERT INTO tenant_app.case_stage_transitions
                   (id, tenant_id, case_id, from_stage, to_stage, close_type,
                    trigger_doc_type, trigger_doc_no, trigger_doc_date,
                    operator_id, remark, created_at)
                   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())`,
                  [transId, tenantId, caseId, fromStage, toStage, closeType,
                   triggerDocType, triggerDocNo, triggerDocDate, operatorId, remark])

                // Audit event
                const eid = 'AE-' + genId(8)
                await client.query(
                  `INSERT INTO tenant_app.audit_events
                   (id, tenant_id, actor_user_id, action_code, target_type, target_id,
                    result_code, reason, extra_json, created_at)
                   VALUES ($1,$2,$3,'CASE_STAGE_TRANSITION','CASE',$4,'SUCCESS',$5,$6::jsonb,NOW())`,
                  [eid, tenantId, operatorId, caseId,
                   `阶段流转: ${fromStage} → ${toStage}` + (closeType ? ` (${closeType})` : ''),
                   JSON.stringify({ fromStage, toStage, closeType, triggerDocType, triggerDocNo, triggerDocDate, remark })])

                await client.query('COMMIT')

                console.log(`[mw] stage-transition: ${caseId} ${fromStage} -> ${toStage} doc=${triggerDocType}`)
                json(res, 200, {
                  code: 'OK',
                  data: {
                    caseId,
                    fromStage,
                    toStage,
                    closeType: toStage === 'CLOSED' ? closeType : null,
                    triggerDocType, triggerDocNo, triggerDocDate,
                    transitionId: transId,
                  },
                })
              } catch (txErr: any) {
                await client.query('ROLLBACK')
                throw txErr
              }
            } catch (err: any) {
              console.error('[mw] stage-transition:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Case Lifecycle Transition (POST /api/tenant/cases/:caseId/lifecycle-transition) ──
        const lifecycleTransMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/lifecycle-transition\/?$/)
        if (m === 'POST' && lifecycleTransMatch) {
          const caseId = decodeURIComponent(lifecycleTransMatch[1]);
          (async () => {
            const body = await parseBody(req)
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const jwtPayload = extractJwtPayload(req)
              if (!jwtPayload?.user_id) return json(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid token' })
              const operatorId = jwtPayload.user_id
              const roleCode = (jwtPayload.role_code || '').toUpperCase()

              // Permission check
              const hasPermission = ['TEAM_LEAD', 'TEAM_ADMIN'].includes(roleCode)
              if (!hasPermission) return json(res, 403, { code: 'FORBIDDEN', message: '无权限执行此操作，需要团队主管/管理员角色' })

              const toStatus = (body.toStatus || '').trim()
              const reason = (body.reason || '').trim()
              const remark = (body.remark || '').trim() || null

              if (!toStatus) return json(res, 400, { code: 'BAD_REQUEST', message: '请选择目标状态' })

              const VALID_STATUSES = ['INTAKE_REVIEW', 'IN_PROGRESS', 'PAUSED', 'MANDATE_TERMINATED', 'ARCHIVED']
              if (!VALID_STATUSES.includes(toStatus)) return json(res, 422, { code: 'INVALID_STATUS', message: '目标状态无效' })

              // PAUSED / MANDATE_TERMINATED / ARCHIVED 必须填 reason
              const REASON_LABELS: Record<string, string> = { PAUSED: '请填写暂停原因', MANDATE_TERMINATED: '请填写解除委托原因', ARCHIVED: '请填写归档原因' }
              if (['PAUSED', 'MANDATE_TERMINATED', 'ARCHIVED'].includes(toStatus) && !reason) {
                return json(res, 400, { code: 'BAD_REQUEST', message: REASON_LABELS[toStatus] || '请填写流转原因' })
              }

              // Fetch current case
              const { rows: caseRows } = await client.query(
                'SELECT id, tenant_id, lifecycle_status FROM tenant_app.cases WHERE id=$1 AND tenant_id=$2', [caseId, tenantId])
              if (!caseRows.length) return json(res, 404, { code: 'NOT_FOUND', message: '案件不存在' })
              const currentStatus: string = caseRows[0].lifecycle_status

              // State machine validation
              const TRANSITIONS: Record<string, string[]> = {
                'INTAKE_REVIEW': ['IN_PROGRESS', 'MANDATE_TERMINATED'],
                'IN_PROGRESS': ['PAUSED', 'MANDATE_TERMINATED', 'ARCHIVED'],
                'PAUSED': ['IN_PROGRESS', 'MANDATE_TERMINATED', 'ARCHIVED'],
                'MANDATE_TERMINATED': ['ARCHIVED'],
                'ARCHIVED': [],
              }
              const allowed = TRANSITIONS[currentStatus] || []
              if (!allowed.includes(toStatus)) {
                console.log(`[mw] lifecycle transition denied: ${currentStatus} -> ${toStatus}, allowed: ${allowed.join(',')}`);
                return json(res, 422, {
                  code: 'TRANSITION_DENIED',
                  message: '当前状态不允许流转到目标状态',
                  allowedTransitions: allowed,
                })
              }

              // Execute in transaction
              await client.query('BEGIN')
              try {
                // Update lifecycle_status
                await client.query(
                  'UPDATE tenant_app.cases SET lifecycle_status=$1, updated_at=NOW() WHERE id=$2 AND tenant_id=$3',
                  [toStatus, caseId, tenantId])

                // Also sync legacy status field for backward compat
                const statusMap: Record<string, string> = {
                  INTAKE_REVIEW: 'PENDING_REVIEW', IN_PROGRESS: 'ACTIVE',
                  PAUSED: 'ACTIVE', MANDATE_TERMINATED: 'CLOSED', ARCHIVED: 'CLOSED',
                }
                await client.query(
                  'UPDATE tenant_app.cases SET status=$1 WHERE id=$2 AND tenant_id=$3',
                  [statusMap[toStatus] || 'ACTIVE', caseId, tenantId])

                // Insert lifecycle transition record
                const transId = 'LT-' + genId(8)
                await client.query(
                  `INSERT INTO tenant_app.case_lifecycle_transitions
                   (id, tenant_id, case_id, from_status, to_status, reason, remark, operator_id, created_at)
                   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())`,
                  [transId, tenantId, caseId, currentStatus, toStatus, reason || null, remark, operatorId])

                // Audit event
                const eid = 'AE-' + genId(8)
                await client.query(
                  `INSERT INTO tenant_app.audit_events
                   (id, tenant_id, actor_user_id, action_code, target_type, target_id,
                    result_code, reason, extra_json, created_at)
                   VALUES ($1,$2,$3,'LIFECYCLE_TRANSITION','CASE',$4,'SUCCESS',$5,$6::jsonb,NOW())`,
                  [eid, tenantId, operatorId, caseId,
                   `生命周期流转: ${currentStatus} → ${toStatus}`,
                   JSON.stringify({ fromStatus: currentStatus, toStatus, reason, remark })])

                await client.query('COMMIT')

                console.log(`[mw] lifecycle-transition: ${caseId} ${currentStatus} -> ${toStatus}`)
                json(res, 200, {
                  code: 'OK',
                  data: {
                    caseId, fromStatus: currentStatus, toStatus,
                    reason: reason || null, remark,
                    transitionId: transId,
                  },
                })
              } catch (txErr: any) {
                await client.query('ROLLBACK')
                throw txErr
              }
            } catch (err: any) {
              console.error('[mw] lifecycle-transition:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Case Lifecycle Transition History (GET /api/tenant/cases/:caseId/lifecycle-transitions) ──
        const lifecycleHistMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/lifecycle-transitions\/?(\?.*)?$/)
        if (m === 'GET' && lifecycleHistMatch) {
          const caseId = decodeURIComponent(lifecycleHistMatch[1]);
          (async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const { rows: caseCheck } = await client.query(
                'SELECT id FROM tenant_app.cases WHERE id=$1 AND tenant_id=$2', [caseId, tenantId])
              if (!caseCheck.length) return json(res, 404, { code: 'NOT_FOUND', message: '案件不存在' })

              const { rows } = await client.query(
                `SELECT t.id, t.from_status, t.to_status, t.reason, t.remark,
                        t.operator_id, t.created_at,
                        tu.display_name AS operator_name
                 FROM tenant_app.case_lifecycle_transitions t
                 LEFT JOIN tenant_app.tenant_users tu ON tu.user_id = t.operator_id AND tu.tenant_id = t.tenant_id
                 WHERE t.case_id = $1 AND t.tenant_id = $2
                 ORDER BY t.created_at ASC`, [caseId, tenantId])
              json(res, 200, {
                code: 'OK',
                data: { items: rows.map((r: any) => ({
                  id: r.id,
                  fromStatus: r.from_status,
                  toStatus: r.to_status,
                  reason: r.reason,
                  remark: r.remark,
                  operatorId: r.operator_id,
                  operatorName: r.operator_name || r.operator_id,
                  createdAt: r.created_at?.toISOString(),
                })) },
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── Graph Workbench (GET /api/tenant/cases/:caseId/graph/workbench) ──
        const wbMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/graph\/workbench\/?(\?.*)?$/)
        if (m === 'GET' && wbMatch) {
          const caseId = decodeURIComponent(wbMatch[1]);
          (async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)

              // 1. Fetch case (correct column: case_title)
              const { rows: caseRows } = await client.query(
                `SELECT id, case_no, case_title, stage_code, lifecycle_status,
                        principal_amount, case_type, client_visible,
                        stage_data
                 FROM tenant_app.cases WHERE id=$1 AND tenant_id=$2`, [caseId, tenantId])
              if (!caseRows.length) return json(res, 404, { code: 'NOT_FOUND', message: '案件不存在' })
              const c = caseRows[0]

              // 2. Subjects: Primary = case_subjects JOIN subjects
              let subjects: any[] = []
              let subjectsFromCaseSubjects = false
              let subjectsFromSnapshotFallback = false

              try {
                const { rows } = await client.query(`
                  SELECT s.id, s.name, s.subject_kind, s.id_no_masked, s.mobile_masked,
                         s.risk_level, s.status, s.source_type,
                         cs.role_in_case
                  FROM tenant_app.subjects s
                  JOIN tenant_app.case_subjects cs ON cs.subject_id = s.id
                  WHERE cs.case_id = $1 AND cs.tenant_id = $2
                  ORDER BY CASE cs.role_in_case
                    WHEN 'CLIENT' THEN 1
                    WHEN 'APPLICANT' THEN 2
                    WHEN 'RESPONDENT' THEN 3
                    WHEN 'DEBTOR' THEN 3
                    ELSE 4 END, s.created_at
                `, [caseId, tenantId])
                if (rows.length > 0) {
                  subjects = rows
                  subjectsFromCaseSubjects = true
                }
              } catch { /* case_subjects may not exist */ }

              // 2b. Fallback: stage_data.subjects (no intake_snapshot column)
              if (!subjects.length) {
                try {
                  const sd = c.stage_data
                    ? (typeof c.stage_data === 'string' ? JSON.parse(c.stage_data) : c.stage_data) : null
                  if (sd && Array.isArray(sd.subjects) && sd.subjects.length) {
                    subjects = sd.subjects.map((s: any, i: number) => ({
                      id: s.id || `snap-sub-${i}`,
                      name: s.name || s.subjectName || '未命名主体',
                      subject_kind: s.subjectType || s.type || 'NATURAL_PERSON',
                      id_no_masked: s.idNumber || s.idNo || null,
                      mobile_masked: s.phone || s.mobile || null,
                      risk_level: s.riskLevel || null,
                      status: s.status || 'ACTIVE',
                      source_type: 'SNAPSHOT',
                      role_in_case: s.role || s.roleInCase || 'OTHER',
                    }))
                    subjectsFromSnapshotFallback = true
                  }
                } catch { /* stage_data fallback parse error */ }
              }

              // 3. Relations (correct column names)
              let relations: any[] = []
              try {
                const { rows } = await client.query(`
                  SELECT id, source_subject_id, target_subject_id, relation_type,
                         strength_code, score_code
                  FROM tenant_app.subject_relations
                  WHERE case_id = $1 AND tenant_id = $2
                  ORDER BY created_at
                `, [caseId, tenantId])
                relations = rows
              } catch { /* table may not exist */ }

              // 4. Clues (correct table: asset_clues)
              let clues: any[] = []
              try {
                const { rows } = await client.query(`
                  SELECT ac.id, ac.clue_type, ac.title, ac.verification_status,
                         ac.linked_subject_id, ac.detail_json, ac.evidence_level,
                         s.name AS subject_name
                  FROM tenant_app.asset_clues ac
                  LEFT JOIN tenant_app.subjects s ON s.id = ac.linked_subject_id
                  WHERE ac.case_id = $1 AND ac.tenant_id = $2
                  ORDER BY ac.created_at DESC
                `, [caseId, tenantId])
                clues = rows
              } catch { /* table may not exist */ }

              // 5. Legal Basis
              let legalBases: any[] = []
              let legalBasisFromStructured = false
              let legalBasisFromSnapshotFallback = false

              // Priority 1: stage_data.legalBasis
              try {
                const sd = c.stage_data
                  ? (typeof c.stage_data === 'string' ? JSON.parse(c.stage_data) : c.stage_data) : null
                if (sd && sd.legalBasis && (sd.legalBasis.docType || sd.legalBasis.docNo)) {
                  legalBases = [{
                    id: 'lb-sd-1', docName: sd.legalBasis.docType || '执行依据',
                    docNo: sd.legalBasis.docNo || '', issuingAuthority: sd.legalBasis.court || '',
                    issueDate: sd.legalBasis.issueDate || null, effectiveDate: sd.legalBasis.effectiveDate || null,
                    deadlineDate: sd.legalBasis.deadlineDate || null, rulingText: sd.legalBasis.rulingText || null,
                  }]
                  legalBasisFromStructured = true
                }
              } catch { /* stage_data parse error */ }

              // (intake_snapshot column does not exist; stage_data.legalBasis is the only source)

              // 6. Build output helpers
              const roleNorm = (r: string) => r === 'DEBTOR' ? 'RESPONDENT' : (r || 'OTHER')
              const kindLabel = (k: string) => {
                if (!k || k === 'NATURAL_PERSON' || k === 'PERSON') return '自然人'
                if (k === 'LEGAL_PERSON' || k === 'ORGANIZATION' || k === 'COMPANY') return '企业'
                return k
              }
              const roleLabelFn = (r: string) => {
                const map: Record<string, string> = { CLIENT: '委托人', APPLICANT: '申请执行人', RESPONDENT: '被执行人', DEBTOR: '被执行人' }
                return map[r] || '其他主体'
              }

              const relCountMap = new Map<string, number>()
              const clueCountMap = new Map<string, number>()
              for (const r of relations) {
                relCountMap.set(r.source_subject_id, (relCountMap.get(r.source_subject_id) || 0) + 1)
                relCountMap.set(r.target_subject_id, (relCountMap.get(r.target_subject_id) || 0) + 1)
              }
              for (const cl of clues) {
                if (cl.linked_subject_id) clueCountMap.set(cl.linked_subject_id, (clueCountMap.get(cl.linked_subject_id) || 0) + 1)
              }

              // 7. Build structured output
              const caseMeta = {
                caseId: c.id, caseName: c.case_title || '', caseNo: c.case_no || '',
                stageCode: c.stage_code || '', lifecycleStatus: c.lifecycle_status || 'IN_PROGRESS',
                riskLevel: 'MEDIUM', principalAmount: String(c.principal_amount || '0'),
                caseType: c.case_type || '', clientName: null,
              }

              const subjectNodes = subjects.map((s: any) => ({
                id: s.id, name: s.name,
                subjectKind: s.subject_kind || 'NATURAL_PERSON',
                subjectKindLabel: kindLabel(s.subject_kind),
                role: roleNorm(s.role_in_case),
                roleLabel: roleLabelFn(roleNorm(s.role_in_case)),
                idNoMasked: s.id_no_masked || null,
                mobileMasked: s.mobile_masked || null,
                riskLevel: s.risk_level || null,
                status: s.status || 'ACTIVE',
                relationsCount: relCountMap.get(s.id) || 0,
                cluesCount: clueCountMap.get(s.id) || 0,
              }))

              const summary = {
                uniqueSubjectCount: subjectNodes.length,
                roleEntryCount: subjectNodes.length,
                legalBasisCount: legalBases.length,
                relationCount: relations.length,
                clueCount: clues.length,
                currentStageLabel: caseMeta.lifecycleStatus,
              }

              const nodes = [
                { id: '__case__', type: 'CASE', label: caseMeta.caseName, meta: caseMeta },
                ...subjectNodes.map((s: any) => ({ id: s.id, type: 'SUBJECT', label: s.name, meta: s })),
                ...legalBases.map((lb: any) => ({ id: lb.id, type: 'LEGAL_BASIS', label: lb.docName, meta: lb })),
              ]

              const edges: any[] = []
              for (const s of subjectNodes) {
                const r = s.role
                let edgeType = 'AFFILIATED'
                if (r === 'CLIENT') edgeType = 'ENTRUSTS'
                else if (r === 'APPLICANT') edgeType = 'APPLIES_FOR_ENFORCEMENT'
                else if (r === 'RESPONDENT') edgeType = 'RESPONDENT_OF'
                edges.push({ id: `auto-${s.id}`, sourceId: s.id, targetId: '__case__', type: edgeType, auto: true })
              }
              for (const lb of legalBases) {
                edges.push({ id: `auto-lb-${lb.id}`, sourceId: lb.id, targetId: '__case__', type: 'BASED_ON', auto: true })
              }
              for (const r of relations) {
                edges.push({ id: r.id, sourceId: r.source_subject_id, targetId: r.target_subject_id, type: r.relation_type || 'AFFILIATED', strengthCode: r.strength_code || 'E1', auto: false })
              }

              const clueNodes = clues.map((cl: any) => ({
                id: cl.id, type: cl.clue_type || 'OTHER', title: cl.title || '',
                verificationStatus: cl.verification_status || 'PENDING',
                evidenceLevel: cl.evidence_level || 'E2',
                linkedSubjectId: cl.linked_subject_id || null,
                subjectName: cl.subject_name || null,
                detailJson: cl.detail_json || {},
              }))

              const sourceFlags = {
                subjectsFromCaseSubjects, subjectsFromSnapshotFallback,
                legalBasisFromStructured, legalBasisFromSnapshotFallback,
              }

              json(res, 200, { code: 'OK', data: { caseMeta, summary, nodes, edges, clues: clueNodes, sourceFlags } })
            } catch (err: any) {
              console.error('[mw] graph-workbench error:', err.message)
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // =====================================================================
        // ── Bank Statement APIs ──
        // =====================================================================

        // ── GET /api/tenant/cases/:caseId/statement-accounts ──
        const stmtAcctMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/statement-accounts\/?(\?.*)?$/)
        if (m === 'GET' && stmtAcctMatch) {
          const caseId = decodeURIComponent(stmtAcctMatch[1]);
          (async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const { rows } = await client.query(`
                SELECT id, subject_id, account_name, bank_name, account_no_suffix,
                       account_type, source, is_key_focus, remark, created_at, updated_at
                FROM tenant_app.case_statement_accounts
                WHERE case_id = $1 AND tenant_id = $2
                ORDER BY created_at DESC
              `, [caseId, tenantId])
              json(res, 200, {
                code: 'OK',
                data: {
                  items: rows.map((r: any) => ({
                    id: r.id, subjectId: r.subject_id, accountName: r.account_name, bankName: r.bank_name,
                    accountNoSuffix: r.account_no_suffix, accountType: r.account_type, source: r.source,
                    isKeyFocus: r.is_key_focus, remark: r.remark, createdAt: r.created_at, updatedAt: r.updated_at
                  }))
                }
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── POST /api/tenant/cases/:caseId/statement-accounts ──
        if (m === 'POST' && stmtAcctMatch) {
          const caseId = decodeURIComponent(stmtAcctMatch[1]);
          (async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const body = await parseBody(req)
              const { subjectId, accountName, bankName, accountNoSuffix, accountType, source, isKeyFocus, remark } = body
              if (!accountName) return json(res, 400, { code: 'INVALID_PARAM', message: '户名不能为空' })

              const { rows } = await client.query(`
                INSERT INTO tenant_app.case_statement_accounts
                (tenant_id, case_id, subject_id, account_name, bank_name, account_no_suffix, account_type, source, is_key_focus, remark)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                RETURNING *
              `, [tenantId, caseId, subjectId || null, accountName, bankName || null, accountNoSuffix || null, accountType || 'PERSONAL', source || 'OTHER', isKeyFocus || false, remark || null])

              const r = rows[0]
              json(res, 200, {
                code: 'OK',
                data: {
                  id: r.id, subjectId: r.subject_id, accountName: r.account_name, bankName: r.bank_name,
                  accountNoSuffix: r.account_no_suffix, accountType: r.account_type, source: r.source,
                  isKeyFocus: r.is_key_focus, remark: r.remark, createdAt: r.created_at
                }
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── GET /api/tenant/cases/:caseId/statement-batches ──
        const stmtBatchMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/statement-batches\/?(\?.*)?$/)
        if (m === 'GET' && stmtBatchMatch) {
          const caseId = decodeURIComponent(stmtBatchMatch[1]);
          (async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const { rows } = await client.query(`
                SELECT b.id, b.account_id, b.batch_name, b.date_from, b.date_to,
                       b.source_type, b.source_file_id, b.total_rows, b.total_in_amount, b.total_out_amount,
                       b.parse_status, b.review_status, b.remark, b.created_at,
                       a.account_name, a.bank_name, a.account_no_suffix
                FROM tenant_app.case_statement_batches b
                JOIN tenant_app.case_statement_accounts a ON a.id = b.account_id
                WHERE b.case_id = $1 AND b.tenant_id = $2
                ORDER BY b.created_at DESC
              `, [caseId, tenantId])
              json(res, 200, {
                code: 'OK',
                data: {
                  items: rows.map((r: any) => ({
                    id: r.id, accountId: r.account_id, batchName: r.batch_name, dateFrom: r.date_from, dateTo: r.date_to,
                    sourceType: r.source_type, sourceFileId: r.source_file_id, totalRows: r.total_rows,
                    totalInAmount: r.total_in_amount, totalOutAmount: r.total_out_amount,
                    parseStatus: r.parse_status, reviewStatus: r.review_status, remark: r.remark, createdAt: r.created_at,
                    accountInfo: { name: r.account_name, bank: r.bank_name, suffix: r.account_no_suffix }
                  }))
                }
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── POST /api/tenant/cases/:caseId/statement-batches ──
        if (m === 'POST' && stmtBatchMatch) {
          const caseId = decodeURIComponent(stmtBatchMatch[1]);
          (async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const body = await parseBody(req)
              const { accountId, batchName, dateFrom, dateTo, sourceType, sourceFileId, remark } = body
              if (!accountId || !batchName) return json(res, 400, { code: 'INVALID_PARAM', message: '必须指定账户和批次名称' })

              const { rows } = await client.query(`
                INSERT INTO tenant_app.case_statement_batches
                (tenant_id, case_id, account_id, batch_name, date_from, date_to, source_type, source_file_id, parse_status, remark)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'COMPLETED', $9)
                RETURNING *
              `, [tenantId, caseId, accountId, batchName, dateFrom || null, dateTo || null, sourceType || 'OTHER', sourceFileId || null, remark || null])

              const r = rows[0]
              json(res, 200, { code: 'OK', data: { id: r.id } })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── GET /api/tenant/cases/:caseId/statement-entries ──
        const stmtEntriesMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/statement-entries\/?(\?.*)?$/)
        if (m === 'GET' && stmtEntriesMatch) {
          const caseId = decodeURIComponent(stmtEntriesMatch[1])
          const parsedUrl = new URL(req.url || '', `http://${req.headers.host}`)
          const accountId = parsedUrl.searchParams.get('accountId')
          const isSuspicious = parsedUrl.searchParams.get('isSuspicious')
          const keyword = parsedUrl.searchParams.get('keyword')
          
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              let sql = `
                SELECT e.id, e.batch_id, e.account_id, e.txn_date, e.txn_time, e.direction, e.amount, e.balance,
                       e.counterpart_name, e.counterpart_account, e.counterpart_bank, e.summary, e.channel,
                       e.reference_no, e.purpose_tag, e.is_suspicious, e.linked_clue_id, e.linked_evidence_extract_id,
                       e.annotation_text, e.remark, e.created_at,
                       a.account_name, a.bank_name, a.account_no_suffix
                FROM tenant_app.case_statement_entries e
                JOIN tenant_app.case_statement_accounts a ON a.id = e.account_id
                WHERE e.case_id = $1 AND e.tenant_id = $2
              `
              const params: any[] = [caseId, tenantId]
              let pid = 3

              if (accountId) { sql += ` AND e.account_id = $${pid++}`; params.push(accountId) }
              if (isSuspicious === 'true') { sql += ` AND e.is_suspicious = true` }
              if (keyword) {
                sql += ` AND (e.counterpart_name ILIKE $${pid} OR e.summary ILIKE $${pid})`
                params.push(`%${keyword}%`)
                pid++
              }

              sql += ` ORDER BY e.txn_date DESC, e.txn_time DESC LIMIT 1000`

              const { rows } = await client.query(sql, params)
              json(res, 200, {
                code: 'OK',
                data: {
                  items: rows.map((r: any) => ({
                    id: r.id, batchId: r.batch_id, accountId: r.account_id, txnDate: r.txn_date, txnTime: r.txn_time,
                    direction: r.direction, amount: r.amount, balance: r.balance, counterpartName: r.counterpart_name,
                    counterpartAccount: r.counterpart_account, counterpartBank: r.counterpart_bank, summary: r.summary,
                    channel: r.channel, referenceNo: r.reference_no, purposeTag: r.purpose_tag,
                    isSuspicious: r.is_suspicious, linkedClueId: r.linked_clue_id, linkedEvidenceExtractId: r.linked_evidence_extract_id,
                    annotationText: r.annotation_text, remark: r.remark, createdAt: r.created_at,
                    accountInfo: { name: r.account_name, bank: r.bank_name, suffix: r.account_no_suffix }
                  }))
                }
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── POST /api/tenant/cases/:caseId/statement-entries (Import) ──
        if (m === 'POST' && stmtEntriesMatch) {
          const caseId = decodeURIComponent(stmtEntriesMatch[1]);
          (async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const body = await parseBody(req)
              const { batchId, accountId, entries } = body
              if (!batchId || !accountId || !Array.isArray(entries)) return json(res, 400, { code: 'INVALID_PARAM', message: '参数格式不正确' })

              if (entries.length === 0) return json(res, 200, { code: 'OK' })

              // Use unnest for bulk insert
              const txnDates = [], txnTimes = [], dirs = [], amounts = [], balances = []
              const cpNames = [], cpAccounts = [], cpBanks = [], summaries = [], remarks = []

              for (const e of entries) {
                txnDates.push(e.txnDate || null)
                txnTimes.push(e.txnTime || null)
                dirs.push(e.direction === 'OUT' ? 'OUT' : 'IN')
                amounts.push(parseFloat(e.amount) || 0)
                balances.push(e.balance ? parseFloat(e.balance) : null)
                cpNames.push(e.counterpartName || null)
                cpAccounts.push(e.counterpartAccount || null)
                cpBanks.push(e.counterpartBank || null)
                summaries.push(e.summary || null)
                remarks.push(e.remark || null)
              }

              await client.query(`
                INSERT INTO tenant_app.case_statement_entries
                (tenant_id, case_id, batch_id, account_id, txn_date, txn_time, direction, amount, balance,
                 counterpart_name, counterpart_account, counterpart_bank, summary, remark)
                SELECT $1, $2, $3, $4, d, t, dir, amt, bal, cn, ca, cb, sum, rem
                FROM unnest($5::date[], $6::time[], $7::varchar[], $8::numeric[], $9::numeric[],
                            $10::varchar[], $11::varchar[], $12::varchar[], $13::text[], $14::text[])
                AS tmp(d, t, dir, amt, bal, cn, ca, cb, sum, rem)
              `, [tenantId, caseId, batchId, accountId, txnDates, txnTimes, dirs, amounts, balances, cpNames, cpAccounts, cpBanks, summaries, remarks])

              json(res, 200, { code: 'OK', data: { imported: entries.length } })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── PUT /api/tenant/cases/:caseId/statement-entries/:id/actions ──
        const stmtEntryActionMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/statement-entries\/([^/]+)\/actions\/?$/)
        if (m === 'PUT' && stmtEntryActionMatch) {
          const caseId = decodeURIComponent(stmtEntryActionMatch[1])
          const entryId = decodeURIComponent(stmtEntryActionMatch[2]);
          (async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const body = await parseBody(req)
              const { action, payload } = body as any // action: 'TOGGLE_SUSPICIOUS', 'SET_ANNOTATION', 'BIND_CLUE'

              if (action === 'TOGGLE_SUSPICIOUS') {
                const { rows } = await client.query(`
                  UPDATE tenant_app.case_statement_entries SET is_suspicious = $1
                  WHERE id = $2 AND case_id = $3 AND tenant_id = $4 RETURNING is_suspicious
                `, [payload.isSuspicious === true, entryId, caseId, tenantId])
                json(res, 200, { code: 'OK', data: { isSuspicious: rows[0]?.is_suspicious } })
              } else if (action === 'BIND_CLUE') {
                const { rows } = await client.query(`
                  UPDATE tenant_app.case_statement_entries SET linked_clue_id = $1
                  WHERE id = $2 AND case_id = $3 AND tenant_id = $4 RETURNING linked_clue_id
                `, [payload.clueId || null, entryId, caseId, tenantId])
                json(res, 200, { code: 'OK', data: { linkedClueId: rows[0]?.linked_clue_id } })
              } else if (action === 'SET_ANNOTATION') {
                const { rows } = await client.query(`
                  UPDATE tenant_app.case_statement_entries SET annotation_text = $1
                  WHERE id = $2 AND case_id = $3 AND tenant_id = $4 RETURNING annotation_text
                `, [payload.text || null, entryId, caseId, tenantId])
                json(res, 200, { code: 'OK', data: { annotationText: rows[0]?.annotation_text } })
              } else {
                json(res, 400, { code: 'INVALID_ACTION', message: '未知操作' })
              }
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }


        // ── Case Stage Transition History (GET /api/tenant/cases/:caseId/stage-transitions) ──
        const stageHistMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/stage-transitions\/?(\?.*)?$/)
        if (m === 'GET' && stageHistMatch) {
          const caseId = decodeURIComponent(stageHistMatch[1]);
          (async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              // Verify case belongs to tenant
              const { rows: caseCheck } = await client.query(
                'SELECT id FROM tenant_app.cases WHERE id=$1 AND tenant_id=$2', [caseId, tenantId])
              if (!caseCheck.length) return json(res, 404, { code: 'NOT_FOUND', message: '案件不存在' })

              const { rows } = await client.query(
                `SELECT t.id, t.from_stage, t.to_stage, t.close_type,
                        t.trigger_doc_type, t.trigger_doc_no, t.trigger_doc_date,
                        t.operator_id, t.remark, t.created_at,
                        tu.display_name AS operator_name
                 FROM tenant_app.case_stage_transitions t
                 LEFT JOIN tenant_app.tenant_users tu ON tu.user_id = t.operator_id AND tu.tenant_id = t.tenant_id
                 WHERE t.case_id = $1 AND t.tenant_id = $2
                 ORDER BY t.created_at ASC`, [caseId, tenantId])
              json(res, 200, {
                code: 'OK',
                data: rows.map((r: any) => ({
                  id: r.id,
                  fromStage: r.from_stage,
                  toStage: r.to_stage,
                  closeType: r.close_type,
                  triggerDocType: r.trigger_doc_type,
                  triggerDocNo: r.trigger_doc_no,
                  triggerDocDate: r.trigger_doc_date,
                  operatorId: r.operator_id,
                  operatorName: r.operator_name || r.operator_id,
                  remark: r.remark,
                  createdAt: r.created_at?.toISOString(),
                })),
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally { client.release() }
          })()
          return
        }

        // ── In-memory file store for preview ──
        const fileStore: Record<string, { data: Buffer; contentType: string; fileName: string }> = (globalThis as any).__fileStore || ((globalThis as any).__fileStore = {})

        // ── File presign-upload (POST /api/tenant/files/presign-upload) ──
        if (m === 'POST' && /^\/api\/tenant\/files\/presign-upload\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            const fileId = 'FILE-' + genId(8)
            const objectKey = `uploads/${fileId}/${body.fileName || 'file'}`
            // Pre-register the file with metadata
            fileStore[fileId] = { data: Buffer.alloc(0), contentType: body.contentType || 'application/octet-stream', fileName: body.fileName || 'file' }
            console.log(`[mw] presign-upload: fileId=${fileId} name=${body.fileName} type=${body.contentType}`)
            json(res, 200, {
              code: 'OK',
              data: {
                fileId,
                objectKey,
                uploadUrl: `/api/tenant/files/${fileId}/upload-target`,
                expireAt: new Date(Date.now() + 3600000).toISOString(),
              },
            })
          })()
          return
        }

        // ── File upload target (PUT /api/tenant/files/:fileId/upload-target) ──
        const uploadMatch = url.match(/^\/api\/tenant\/files\/([^/]+)\/upload-target\/?$/)
        if (m === 'PUT' && uploadMatch) {
          // Save uploaded file bytes to memory for preview
          const fid = uploadMatch[1]
          const chunks: Buffer[] = []
          req.on('data', (c: Buffer) => chunks.push(c))
          req.on('end', () => {
            const buf = Buffer.concat(chunks)
            // Detect content type from request header or stored metadata
            const ct = req.headers['content-type'] || fileStore[fid]?.contentType || 'application/octet-stream'
            if (fileStore[fid]) {
              fileStore[fid].data = buf
              fileStore[fid].contentType = ct
            } else {
              fileStore[fid] = { data: buf, contentType: ct, fileName: 'uploaded-file' }
            }
            console.log(`[mw] file-upload: fileId=${fid} size=${buf.length} type=${ct}`)
            json(res, 200, { code: 'OK', data: { etag: 'mock-etag-' + genId(6), size: buf.length } })
          })
          return
        }

        // ── File complete (POST /api/tenant/files/complete) ──
        if (m === 'POST' && /^\/api\/tenant\/files\/complete\/?$/.test(url)) {
          (async () => {
            const body = await parseBody(req)
            console.log(`[mw] file-complete: fileId=${body.fileId}`)
            json(res, 200, { code: 'OK', data: { fileId: body.fileId, status: 'COMPLETE' } })
          })()
          return
        }

        // ── File presign-download (GET /api/tenant/files/:fileId/presign-download) ──
        const dlMatch = url.match(/^\/api\/tenant\/files\/([^/]+)\/presign-download\/?$/)
        if (m === 'GET' && dlMatch) {
          const fileId = decodeURIComponent(dlMatch[1])
          console.log(`[mw] presign-download: fileId=${fileId}`)
          json(res, 200, {
            code: 'OK',
            data: {
              downloadUrl: `/api/tenant/files/${fileId}/download`,
              expireAt: new Date(Date.now() + 3600000).toISOString(),
            },
          })
          return
        }

        // ── File download / preview (GET /api/tenant/files/:fileId/download) ──
        const mockDlMatch = url.match(/^\/api\/tenant\/files\/([^/]+)\/download\/?$/)
        if (m === 'GET' && mockDlMatch) {
          const fid = mockDlMatch[1]
          const stored = fileStore[fid]
          if (stored && stored.data.length > 0) {
            // Serve real uploaded file with correct Content-Type
            const safeName = encodeURIComponent(stored.fileName)
            res.writeHead(200, {
              'Content-Type': stored.contentType,
              'Content-Length': String(stored.data.length),
              'Content-Disposition': `inline; filename*=UTF-8''${safeName}`,
            })
            res.end(stored.data)
          } else {
            // No stored file — return placeholder
            res.writeHead(200, { 'Content-Type': 'text/plain' })
            res.end('File not found in memory: ' + fid)
          }
          return
        }

        // ── 6.3.2 canonical: upload-intent (dev mock) ──
        if (m === 'POST' && /^\/api\/tenant\/files\/upload-intent\/?$/.test(url)) {
          ;(async () => {
            const body = await parseBody(req)
            if (!body.fileName) return json(res, 400, { code: 'INVALID_REQUEST', message: 'fileName is required' })
            if (!body.fileType) return json(res, 400, { code: 'INVALID_REQUEST', message: 'fileType is required' })
            const ALLOWED = ['EVIDENCE','DOCUMENT','ATTACHMENT','TEMPLATE','REPORT']
            if (!ALLOWED.includes(body.fileType)) return json(res, 400, { code: 'INVALID_FILE_TYPE', message: `fileType must be one of: ${ALLOWED.join(', ')}` })
            const fileId = 'FILE-' + genId(8)
            const objectKey = `tenants/dev-tenant/files/${fileId}/${body.fileName}`
            fileStore[fileId] = { data: Buffer.alloc(0), contentType: body.contentType || 'application/octet-stream', fileName: body.fileName }
            json(res, 200, { code: 'OK', data: { fileId, objectKey, uploadUrl: `/api/tenant/files/${fileId}/upload-target`, expireAt: new Date(Date.now() + 3600000).toISOString(), xTenantId: 'dev-tenant' } })
          })()
          return
        }

        // ── 6.3.2 canonical: upload-complete (dev mock) ──
        if (m === 'POST' && /^\/api\/tenant\/files\/upload-complete\/?$/.test(url)) {
          ;(async () => {
            const body = await parseBody(req)
            const fileId = body.fileId
            if (!fileId) return json(res, 400, { code: 'INVALID_REQUEST', message: 'fileId is required' })
            json(res, 200, { code: 'OK', data: { fileId, status: 'ACTIVE', objectKey: `tenants/dev-tenant/files/${fileId}/file`, sha256: body.sha256 || null, fileSize: body.fileSize || 0, scanStatus: 'PENDING' } })
          })()
          return
        }

        // ── 6.3.2 canonical: download-intent (dev mock) ──
        if (m === 'POST' && /^\/api\/tenant\/files\/download-intent\/?$/.test(url)) {
          ;(async () => {
            const body = await parseBody(req)
            const fileId = body.fileId
            if (!fileId) return json(res, 400, { code: 'INVALID_REQUEST', message: 'fileId is required' })
            const stored = fileStore[fileId]
            json(res, 200, { code: 'OK', data: { downloadUrl: `/api/tenant/files/${fileId}/download`, expireAt: new Date(Date.now() + 300000).toISOString(), fileName: stored?.fileName || 'file', sha256: null } })
          })()
          return
        }

        // ── 6.3.2: DELETE /api/tenant/files/:fileId (dev mock soft-delete) ──
        const fileDeleteDevMatch = url.match(/^\/api\/tenant\/files\/([^/]+)\/?$/)
        if (m === 'DELETE' && fileDeleteDevMatch) {
          const fileId = decodeURIComponent(fileDeleteDevMatch[1])
          delete fileStore[fileId]
          json(res, 200, { code: 'OK', data: { fileId, status: 'VOIDED', deletedAt: new Date().toISOString(), retainedUntil: new Date(Date.now() + 7776000000).toISOString() } })
          return
        }

        // ── 6.3.2: GET /api/tenant/files (dev mock list) ──
        if (m === 'GET' && /^\/api\/tenant\/files\/?(\?.*)?$/.test(url) && !url.match(/^\/api\/tenant\/files\/[^/?]/)) {
          const items = Object.entries(fileStore).map(([id, f]) => ({
            fileId: id, fileName: f.fileName, contentType: f.contentType, fileSize: f.data.length,
            fileType: 'ATTACHMENT', status: 'ACTIVE', scanStatus: 'PENDING',
            createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
          }))
          json(res, 200, { code: 'OK', data: { items, total: items.length, page: 1, pageSize: 20 } })
          return
        }

        // ── 6.3.2: GET /api/tenant/files/:fileId (dev mock detail) ──
        const fileDetailDevMatch = url.match(/^\/api\/tenant\/files\/([^/]+)\/?(\?.*)?$/)
        if (m === 'GET' && fileDetailDevMatch && !url.includes('/presign-download') && !url.includes('/download')) {
          const fileId = decodeURIComponent(fileDetailDevMatch[1])
          const stored = fileStore[fileId]
          if (!stored) return json(res, 404, { code: 'NOT_FOUND', message: 'File not found' })
          json(res, 200, { code: 'OK', data: { fileId, fileName: stored.fileName, contentType: stored.contentType, fileSize: stored.data.length, fileType: 'ATTACHMENT', status: 'ACTIVE', scanStatus: 'PENDING', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } })
          return
        }

        // ── Documents LIST (GET /api/tenant/cases/:caseId/documents) ──
        const docListMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/documents\/?(\?.*)?$/)
        if (m === 'GET' && docListMatch && !url.includes('/documents/')) {
          const caseId = decodeURIComponent(docListMatch[1])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              const { rows } = await client.query(
                `SELECT id, title, document_type, source, category, status, summary,
                        file_id, file_name, file_content_type, file_size, version,
                        created_by, created_at, updated_at
                 FROM tenant_app.documents WHERE case_id=$1 AND tenant_id=$2 ORDER BY category, created_at DESC`, [caseId, tenantId])
              const items = rows.map((r: any) => ({
                documentId: r.id, title: r.title, documentType: r.document_type,
                source: r.source, category: r.category, status: r.status,
                summary: r.summary, fileId: r.file_id, fileName: r.file_name,
                fileContentType: r.file_content_type, fileSize: r.file_size,
                version: r.version, createdBy: r.created_by,
                createdAt: r.created_at?.toISOString(), updatedAt: r.updated_at?.toISOString(),
              }))
              console.log(`[mw] doc-list: caseId=${caseId}, found=${items.length}`)
              json(res, 200, { code: 'OK', data: items })
            } catch (err: any) {
              console.error(`[mw] doc-list ERROR:`, err.message)
              handleApiError(res, err)
            }
            finally { client.release() }
          })()
          return
        }
        // ── Documents DETAIL (GET /api/tenant/cases/:caseId/documents/:docId) ──
        const docDetailMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/documents\/([^/?]+)\/?$/)
        if (m === 'GET' && docDetailMatch) {
          const caseId = decodeURIComponent(docDetailMatch[1])
          const docId = decodeURIComponent(docDetailMatch[2])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              const { rows } = await client.query(
                `SELECT id, case_id, title, document_type, source, category, status, summary,
                        file_id, file_name, file_content_type, file_size, version,
                        created_by, created_at, updated_at
                 FROM tenant_app.documents WHERE id=$1 AND case_id=$2 AND tenant_id=$3`, [docId, caseId, tenantId])
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND', message: '文书不存在' })
              const r = rows[0]
              json(res, 200, { code: 'OK', data: {
                documentId: r.id, caseId: r.case_id, title: r.title,
                documentType: r.document_type, source: r.source, category: r.category,
                status: r.status, summary: r.summary, fileId: r.file_id, fileName: r.file_name,
                fileContentType: r.file_content_type, fileSize: r.file_size, version: r.version,
                sensitivityLevel: 'NORMAL', createdBy: r.created_by,
                createdAt: r.created_at?.toISOString(), updatedAt: r.updated_at?.toISOString(),
              }})
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }
        // ── Documents CREATE (POST /api/tenant/cases/:caseId/documents) ──
        const docCreateMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/documents\/?$/)
        if (m === 'POST' && docCreateMatch) {
          (async () => {
            const body = await parseBody(req)
            const caseId = decodeURIComponent(docCreateMatch[1])
            const docId = 'DOC-' + genId(8)
            const userId = extractUserId(req) || 'system'
            const source = body.source || 'SELF_DRAFTED'
            const initialStatus = source === 'COURT_RECEIVED' ? 'FILED' : 'DRAFT'
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const title = String(body.title || '').trim()
              if (!title) return json(res, 400, { code: 'BAD_REQUEST', message: 'title is required' })
              if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                return json(res, 403, { code: 'CASE_NOT_OWNED', message: '案件不属于当前租户' })
              }
              await client.query(
                `INSERT INTO tenant_app.documents
                 (id, tenant_id, case_id, title, document_type, source, category, status, summary, file_id, file_name, file_content_type, file_size, created_by)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
                [docId, tenantId, caseId, title, body.documentType || 'OTHER',
                 source, body.category || 'other', initialStatus,
                 body.summary || null, body.fileId || null, body.fileName || null,
                 body.fileContentType || null, body.fileSize || 0, userId])
              json(res, 200, { code: 'OK', data: {
                documentId: docId, title, documentType: body.documentType,
                source, category: body.category, status: initialStatus, caseId,
                createdBy: userId, createdAt: new Date().toISOString(),
              }})
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }
        // ── Documents STATUS update (PATCH /api/tenant/cases/:caseId/documents/:docId/status) ──
        const docStatusMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/documents\/([^/]+)\/status\/?$/)
        if (m === 'PATCH' && docStatusMatch) {
          (async () => {
            const body = await parseBody(req)
            const caseId = decodeURIComponent(docStatusMatch[1])
            const docId = decodeURIComponent(docStatusMatch[2])
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              await client.query('UPDATE tenant_app.documents SET status=$1, updated_at=NOW() WHERE id=$2 AND case_id=$3 AND tenant_id=$4', [body.status, docId, caseId, tenantId])
              json(res, 200, { code: 'OK', data: { documentId: docId, status: body.status } })
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // ══════ EVIDENCES (DB-backed) ══════

        // ── Evidence LIST (GET /api/tenant/cases/:caseId/evidences) ──
        const evListMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/evidences\/?(\\?.*)?$/)
        if (m === 'GET' && evListMatch && !url.includes('/evidences/')) {
          const caseId = decodeURIComponent(evListMatch[1])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              const { rows } = await client.query(
                `SELECT id, title, evidence_type, source, category, status, summary,
                        file_id, file_name, file_content_type, file_size, evidence_no,
                        subject_id, clue_id, sensitivity_level, version,
                        created_by, created_at, updated_at, verified_by, verified_at
                 FROM tenant_app.evidences WHERE case_id=$1 AND tenant_id=$2 ORDER BY category, created_at DESC`, [caseId, tenantId])
              const items = rows.map((r: any) => ({
                evidenceId: r.id, title: r.title, evidenceType: r.evidence_type,
                source: r.source || 'LAWYER_COLLECTED', category: r.category || 'written',
                status: r.status, summary: r.summary,
                fileId: r.file_id, fileName: r.file_name,
                fileContentType: r.file_content_type, fileSize: r.file_size,
                evidenceNo: r.evidence_no, subjectId: r.subject_id, clueId: r.clue_id,
                sensitivityLevel: r.sensitivity_level, version: r.version,
                createdBy: r.created_by, createdAt: r.created_at?.toISOString(),
                updatedAt: r.updated_at?.toISOString(),
                verifiedBy: r.verified_by, verifiedAt: r.verified_at?.toISOString(),
              }))
              json(res, 200, { code: 'OK', data: items })
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // ── Evidence CREATE (POST /api/tenant/cases/:caseId/evidences) ──
        const evCreateMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/evidences\/?$/)
        if (m === 'POST' && evCreateMatch) {
          (async () => {
            const body = await parseBody(req)
            const caseId = decodeURIComponent(evCreateMatch[1])
            const evId = 'EV-' + genId(8)
            const tenantId = extractTenantId(req) || ''
            const userId = extractUserId(req) || 'system'
            const client = await pool.connect()
            try {
              await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              // Auto-generate evidence number
              const { rows: countRows } = await client.query(
                'SELECT COUNT(*) as cnt FROM tenant_app.evidences WHERE case_id=$1 AND tenant_id=$2', [caseId, tenantId])
              const seqNo = (parseInt(countRows[0]?.cnt || '0') + 1).toString().padStart(3, '0')
              const caseShort = caseId.slice(-4)
              const evidenceNo = `EV-${caseShort}-${seqNo}`
              await client.query(
                `INSERT INTO tenant_app.evidences
                 (id, tenant_id, case_id, title, evidence_type, source, category, status, summary,
                  file_id, file_name, file_content_type, file_size, evidence_no,
                  subject_id, clue_id, sensitivity_level, version, created_by, created_at, updated_at)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,'COLLECTED',$8,$9,$10,$11,$12,$13,$14,$15,'NORMAL',1,$16,NOW(),NOW())`,
                [evId, tenantId, caseId, body.title || 'Untitled', body.evidenceType || 'OTHER',
                 body.source || 'LAWYER_COLLECTED', body.category || 'written',
                 body.summary || null, body.fileId || null, body.fileName || null,
                 body.fileContentType || null, body.fileSize || 0, evidenceNo,
                 body.subjectId || null, body.clueId || null, userId])
              json(res, 200, { code: 'OK', data: {
                evidenceId: evId, title: body.title, evidenceType: body.evidenceType,
                source: body.source, category: body.category, status: 'COLLECTED',
                evidenceNo, createdBy: userId, createdAt: new Date().toISOString(),
              }})
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // ── Evidence STATUS update (PATCH /api/tenant/cases/:caseId/evidences/:evId/status) ──
        const evStatusMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/evidences\/([^/]+)\/status\/?$/)
        if (m === 'PATCH' && evStatusMatch) {
          (async () => {
            const body = await parseBody(req)
            const caseId = decodeURIComponent(evStatusMatch[1])
            const evId = decodeURIComponent(evStatusMatch[2])
            const newStatus = body.status || 'COLLECTED'
            const userId = extractUserId(req) || 'system'
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              if (newStatus === 'VERIFIED') {
                await client.query(
                  `UPDATE tenant_app.evidences SET status=$1, verified_by=$2, verified_at=NOW(), updated_at=NOW() WHERE id=$3 AND case_id=$4 AND tenant_id=$5`,
                  [newStatus, userId, evId, caseId, tenantId])
              } else {
                await client.query(
                  `UPDATE tenant_app.evidences SET status=$1, updated_at=NOW() WHERE id=$2 AND case_id=$3 AND tenant_id=$4`,
                  [newStatus, evId, caseId, tenantId])
              }
              json(res, 200, { code: 'OK', data: { evidenceId: evId, status: newStatus } })
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // ── Evidence DETAIL (GET /api/tenant/cases/:caseId/evidences/:evId) ──
        const evDetailMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/evidences\/([^/]+)\/?$/)
        if (m === 'GET' && evDetailMatch) {
          (async () => {
            const caseId = decodeURIComponent(evDetailMatch[1])
            const evId = decodeURIComponent(evDetailMatch[2])
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              const { rows } = await client.query(
                `SELECT * FROM tenant_app.evidences WHERE id=$1 AND case_id=$2 AND tenant_id=$3`, [evId, caseId, tenantId])
              if (!rows.length) return json(res, 404, { code: 'NOT_FOUND' })
              const r = rows[0]
              json(res, 200, { code: 'OK', data: {
                evidenceId: r.id, title: r.title, evidenceType: r.evidence_type,
                source: r.source, category: r.category, status: r.status,
                summary: r.summary, fileId: r.file_id, fileName: r.file_name,
                fileContentType: r.file_content_type, fileSize: r.file_size,
                evidenceNo: r.evidence_no, subjectId: r.subject_id, clueId: r.clue_id,
                sensitivityLevel: r.sensitivity_level, version: r.version,
                createdBy: r.created_by, createdAt: r.created_at?.toISOString(),
                verifiedBy: r.verified_by, verifiedAt: r.verified_at?.toISOString(),
              }})
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // ══════ CLUES (DB-backed) ══════

        // ── Clue LIST ──
        const clueListMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/clues\/?(\\?.*)?$/)
        if (m === 'GET' && clueListMatch && !url.includes('/clues/')) {
          const caseId = decodeURIComponent(clueListMatch[1])
          ;(async () => {
            let client: any = null
            try {
              client = await pool.connect()
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              const { rows } = await client.query(
                `SELECT id, clue_type, title, verification_status, amount, currency,
                        source_type, score_code, summary, clue_no, linked_subject_id,
                        detail_json, evidence_level, created_by, created_at, updated_at,
                        verified_by, verified_at
                 FROM tenant_app.asset_clues WHERE case_id=$1 AND tenant_id=$2 ORDER BY clue_type, created_at DESC`, [caseId, tenantId])
              json(res, 200, { code: 'OK', data: rows.map((r: any) => ({
                clueId: r.id, clueType: r.clue_type, title: r.title,
                status: r.verification_status || 'NEW', amount: r.amount,
                currency: r.currency || 'CNY', source: r.source_type || 'LAWYER_FOUND',
                scoreCode: r.score_code || 'B', summary: r.summary,
                clueNo: r.clue_no, linkedSubjectId: r.linked_subject_id,
                detailJson: r.detail_json, evidenceLevel: r.evidence_level,
                createdBy: r.created_by, createdAt: r.created_at?.toISOString(),
                verifiedBy: r.verified_by, verifiedAt: r.verified_at?.toISOString(),
              }))})
            } catch (err: any) {
              if (isDbOfflineError(err) && caseId === DEV_PREVIEW_CASE.id) return json(res, 200, { code: 'OK', data: getPreviewClues(caseId) })
              handleApiError(res, err)
            }
            finally { client?.release?.() }
          })()
          return
        }

        // ── Clue CREATE ──
        const clueCreateMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/clues\/?$/)
        if (m === 'POST' && clueCreateMatch) {
          (async () => {
            const body = await parseBody(req)
            const caseId = decodeURIComponent(clueCreateMatch[1])
            const clueId = 'CLUE-' + genId(8)
            const tenantId = extractTenantId(req) || ''
            const userId = extractUserId(req) || 'system'
            let client: any = null
            try {
              client = await pool.connect()
              await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              const { rows: countRows } = await client.query('SELECT COUNT(*) as cnt FROM tenant_app.asset_clues WHERE case_id=$1 AND tenant_id=$2', [caseId, tenantId])
              const seqNo = (parseInt(countRows[0]?.cnt || '0') + 1).toString().padStart(3, '0')
              const clueNo = `CL-${caseId.slice(-4)}-${seqNo}`
              await client.query(
                `INSERT INTO tenant_app.asset_clues
                 (id, tenant_id, case_id, clue_type, title, verification_status, amount, currency,
                  source_type, score_code, summary, clue_no, linked_subject_id, detail_json,
                  evidence_level, created_by, created_at, updated_at)
                 VALUES ($1,$2,$3,$4,$5,'NEW',$6,$7,$8,$9,$10,$11,$12,$13,'LOW',$14,NOW(),NOW())`,
                [clueId, tenantId, caseId, body.clueType || 'OTHER',
                 body.title || 'Untitled', body.amount || null, body.currency || 'CNY',
                 body.source || 'LAWYER_FOUND', body.scoreCode || 'B',
                 body.summary || null, clueNo, body.linkedSubjectId || null,
                 JSON.stringify(body.detailJson || {}), userId])
              json(res, 200, { code: 'OK', data: { clueId, title: body.title, clueNo, status: 'NEW' } })
            } catch (err: any) {
              if (isDbOfflineError(err) && caseId === DEV_PREVIEW_CASE.id) {
                const clueNo = `CL-${String(devPreviewState.clues.length + 1).padStart(4, '0')}`
                devPreviewState.clues.unshift({
                  clueId,
                  clueType: body.clueType || 'OTHER',
                  title: body.title || 'Untitled',
                  status: 'NEW',
                  amount: body.amount ? Number(body.amount) : 0,
                  currency: body.currency || 'CNY',
                  source: body.source || 'LAWYER_FOUND',
                  scoreCode: body.scoreCode || 'B',
                  summary: body.summary || '',
                  clueNo,
                  linkedSubjectId: body.linkedSubjectId || '',
                  detailJson: body.detailJson || ({} as any),
                  evidenceLevel: 'LOW',
                  createdBy: userId,
                  createdAt: new Date().toISOString(),
                  verifiedBy: '',
                  verifiedAt: '',
                })
                return json(res, 200, { code: 'OK', data: { clueId, title: body.title, clueNo, status: 'NEW' } })
              }
              handleApiError(res, err)
            }
            finally { client?.release?.() }
          })()
          return
        }

        // ── Clue PATCH (status update) ──
        const cluePatchMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/clues\/([^/]+)\/?$/)
        if (m === 'PATCH' && cluePatchMatch) {
          (async () => {
            const body = await parseBody(req)
            const caseId = decodeURIComponent(cluePatchMatch[1])
            const clueId = decodeURIComponent(cluePatchMatch[2])
            const userId = extractUserId(req) || 'system'
            let client: any = null
            try {
              client = await pool.connect()
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              // Status update
              if (body.status) {
                const newStatus = body.status
                const needsVerify = ['CONFIRMED','VERIFIED','FROZEN','SEIZED','DISPOSED','RECOVERED'].includes(newStatus)
                if (needsVerify) {
                  await client.query('UPDATE tenant_app.asset_clues SET verification_status=$1, verified_by=$2, verified_at=NOW(), updated_at=NOW() WHERE id=$3 AND case_id=$4 AND tenant_id=$5',
                    [newStatus, userId, clueId, caseId, tenantId])
                } else {
                  await client.query('UPDATE tenant_app.asset_clues SET verification_status=$1, updated_at=NOW() WHERE id=$2 AND case_id=$3 AND tenant_id=$4',
                    [newStatus, clueId, caseId, tenantId])
                }
              }
              // DetailJson update (for attachments, execution details, etc.)
              if (body.detailJson) {
                await client.query('UPDATE tenant_app.asset_clues SET detail_json=$1, updated_at=NOW() WHERE id=$2 AND case_id=$3 AND tenant_id=$4',
                  [JSON.stringify(body.detailJson), clueId, caseId, tenantId])
              }
              json(res, 200, { code: 'OK', data: { clueId, status: body.status || 'OK' } })
            } catch (err: any) {
              if (isDbOfflineError(err) && caseId === DEV_PREVIEW_CASE.id) {
                const target = devPreviewState.clues.find((item) => item.clueId === clueId)
                if (target) {
                  if (body.status) {
                    target.status = body.status
                    if (['CONFIRMED', 'VERIFIED', 'FROZEN', 'SEIZED', 'DISPOSED', 'RECOVERED'].includes(body.status)) {
                      target.verifiedBy = userId
                      target.verifiedAt = new Date().toISOString()
                    }
                  }
                  if (body.detailJson) (target as any).detailJson = body.detailJson
                }
                return json(res, 200, { code: 'OK', data: { clueId, status: body.status || 'OK' } })
              }
              handleApiError(res, err)
            }
            finally { client?.release?.() }
          })()
          return
        }

        // ══════ TRACKS (DB-backed) ══════

        // ── Track LIST ──
        const trackListMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/tracks\/?(\\?.*)?$/)
        if (m === 'GET' && trackListMatch && !url.includes('/tracks/')) {
          const caseId = decodeURIComponent(trackListMatch[1])
          ;(async () => {
            let client: any = null
            try {
              client = await pool.connect()
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              const { rows } = await client.query(
                `SELECT id, type, title, note, status, result, result_amount,
                        operator, related_clue_id, file_id, file_name,
                        occurred_at, created_by, created_at
                 FROM tenant_app.investigation_tracks WHERE case_id=$1 AND tenant_id=$2 ORDER BY created_at DESC`, [caseId, tenantId])
              json(res, 200, { code: 'OK', data: rows.map((r: any) => ({
                trackId: r.id, type: r.type, title: r.title, note: r.note,
                status: r.status || 'OPEN', result: r.result || 'PENDING',
                resultAmount: r.result_amount, operator: r.operator || r.created_by,
                relatedClueId: r.related_clue_id, fileId: r.file_id, fileName: r.file_name,
                occurredAt: r.occurred_at?.toISOString(), createdAt: r.created_at?.toISOString(),
              }))})
            } catch (err: any) {
              if (isDbOfflineError(err) && caseId === DEV_PREVIEW_CASE.id) return json(res, 200, { code: 'OK', data: getPreviewTracks(caseId) })
              handleApiError(res, err)
            }
            finally { client?.release?.() }
          })()
          return
        }

        // ── Track CREATE ──
        const trackCreateMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/tracks\/?$/)
        if (m === 'POST' && trackCreateMatch) {
          (async () => {
            const body = await parseBody(req)
            const caseId = decodeURIComponent(trackCreateMatch[1])
            const trackId = 'TRK-' + genId(8)
            const tenantId = extractTenantId(req) || ''
            const userId = extractUserId(req) || 'system'
            let client: any = null
            try {
              client = await pool.connect()
              await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              await client.query(
                `INSERT INTO tenant_app.investigation_tracks
                 (id, tenant_id, case_id, type, title, note, status, result, result_amount,
                  operator, related_clue_id, occurred_at, created_by, created_at, updated_at)
                 VALUES ($1,$2,$3,$4,$5,$6,'OPEN',$7,$8,$9,$10,$11,$12,NOW(),NOW())`,
                [trackId, tenantId, caseId, body.type || 'OTHER',
                 body.title || 'Track', body.note || null,
                 body.result || 'PENDING', body.resultAmount || null,
                 userId, body.relatedClueId || null,
                 body.occurredAt || null, userId])
              json(res, 200, { code: 'OK', data: { trackId, title: body.title } })
            } catch (err: any) {
              if (isDbOfflineError(err) && caseId === DEV_PREVIEW_CASE.id) {
                devPreviewState.tracks.unshift({
                  trackId,
                  type: body.type || 'OTHER',
                  title: body.title || 'Track',
                  note: body.note || '',
                  status: 'OPEN',
                  result: body.result || 'PENDING',
                  resultAmount: body.resultAmount ? Number(body.resultAmount) : 0,
                  operator: userId,
                  relatedClueId: body.relatedClueId || '',
                  occurredAt: body.occurredAt || new Date().toISOString(),
                  createdAt: new Date().toISOString(),
                })
                return json(res, 200, { code: 'OK', data: { trackId, title: body.title } })
              }
              handleApiError(res, err)
            }
            finally { client?.release?.() }
          })()
          return
        }

        // ══════ COLLABORATIONS (DB-backed) ══════

        // ── Collab LIST ──
        const collabListMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/collaborations\/?(\?.*)?$/)
        if (m === 'GET' && collabListMatch) {
          const caseId = decodeURIComponent(collabListMatch[1])
          const params = new URLSearchParams(collabListMatch[2]?.replace('?','') || '')
          const category = params.get('category')
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              let sql = `SELECT id as "collabId", category, type, title, contact_name as "contactName", contact_org as "contactOrg", contact_phone as "contactPhone", occurred_at as "occurredAt", content, result_status as "resultStatus", result_note as "resultNote", next_date as "nextDate", related_clue_id as "relatedClueId", detail_json as "detailJson", created_by as "createdBy", created_at as "createdAt" FROM tenant_app.case_collaborations WHERE case_id=$1`
              const sqlParams: any[] = [caseId]
              if (category) { sql += ` AND category=$2`; sqlParams.push(category) }
              sql += ` ORDER BY occurred_at DESC`
              const { rows } = await client.query(sql, sqlParams)
              json(res, 200, { code: 'OK', data: rows })
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // ── Collab CREATE ──
        const collabCreateMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/collaborations\/?$/)
        if (m === 'POST' && collabCreateMatch) {
          const caseId = decodeURIComponent(collabCreateMatch[1])
          ;(async () => {
            const body = await parseBody(req)
            const collabId = 'COL-' + Math.random().toString(36).substring(2, 10).toUpperCase()
            const client = await pool.connect()
            try {
              const tid = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tid))) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              await client.query(
                `INSERT INTO tenant_app.case_collaborations (id, tenant_id, case_id, category, type, title, contact_name, contact_org, contact_phone, occurred_at, content, result_status, result_note, next_date, related_clue_id, detail_json, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
                [collabId, tid, caseId, body.category, body.type||null, body.title, body.contactName||null, body.contactOrg||null, body.contactPhone||null, body.occurredAt||new Date().toISOString(), body.content||null, body.resultStatus||'COMPLETED', body.resultNote||null, body.nextDate||null, body.relatedClueId||null, JSON.stringify(body.detailJson||{}), 'admin']
              )
              json(res, 200, { code: 'OK', data: { collabId, category: body.category } })
            } catch (err: any) { handleApiError(res, err) }
            finally { client.release() }
          })()
          return
        }

        // ══════ CASE DETAIL ADJACENT DIRECT-RUN ENDPOINTS ══════

        const battleCenterMatch = url.match(/^\/api\/cases\/([^/]+)\/battle-center\/?$/)
        if (m === 'GET' && battleCenterMatch) {
          const caseId = decodeURIComponent(battleCenterMatch[1])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const currentUserId = extractUserId(req)
              const caseRow = await queryCaseWorkbenchRow(client, caseId, tenantId)
              if (!caseRow) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })

              const [respondentRows, evidenceRows, taskCounts, clueRows] = await Promise.all([
                queryOptionalRows(
                  client,
                  `SELECT COUNT(*)::int AS cnt
                     FROM tenant_app.case_subjects
                    WHERE case_id = $1 AND tenant_id = $2 AND UPPER(COALESCE(role_in_case, '')) IN ('DEBTOR', 'RESPONDENT')`,
                  [caseId, tenantId],
                ),
                queryOptionalRows(
                  client,
                  `SELECT COUNT(*)::int AS cnt FROM tenant_app.evidences WHERE case_id = $1 AND tenant_id = $2`,
                  [caseId, tenantId],
                ),
                queryCaseTaskCounts(client, caseId, tenantId),
                queryCaseClueRows(client, caseId, tenantId),
              ])

              const respondentsCount = Number(respondentRows[0]?.cnt || 0)
              const evidenceCount = Number(evidenceRows[0]?.cnt || 0)
              const assetClueCount = clueRows.length
              const managerUserId = String(caseRow.manager_lawyer_id || caseRow.owner_user_id || '').trim() || null
              const teamMembers = await listCaseTeamMembers(client, caseId, tenantId, currentUserId, managerUserId)
              const managerName = teamMembers.find((member) => member.role === 'MANAGER')?.name || null

              const blockages = []
              if (taskCounts.overdueTasks > 0) {
                blockages.push({
                  id: `overdue-${caseId}`,
                  level: 'HIGH',
                  type: 'TASK',
                  title: `存在 ${taskCounts.overdueTasks} 项逾期任务`,
                })
              }
              if (assetClueCount === 0) {
                blockages.push({
                  id: `clue-${caseId}`,
                  level: 'MEDIUM',
                  type: 'CLUE',
                  title: '尚未建立资产线索',
                })
              }

              return json(res, 200, {
                code: 'OK',
                data: {
                  caseInfo: {
                    caseId: caseRow.id,
                    caseNo: caseRow.case_no,
                    caseName: caseRow.case_title,
                    clientName: caseRow.client_name || null,
                    caseType: caseRow.case_type || 'exec_full',
                    status: caseRow.status || 'ACTIVE',
                    riskLevel: caseRow.risk_level || 'NORMAL',
                    principalAmount: String(caseRow.principal_amount ?? 0),
                    managerLawyer: managerName,
                    filingCourt: caseRow.filing_court || null,
                    updatedAt: caseRow.updated_at?.toISOString?.() || new Date().toISOString(),
                    createdAt: caseRow.created_at?.toISOString?.() || null,
                    processEntryStage: getBusinessStageLabel(caseRow.stage_code),
                    closeRule: String(caseRow.case_type || '').trim() === 'exec_single' ? 'ITEM_COMPLETION' : 'STAGE_PROGRESSION',
                  },
                  currentStage: {
                    code: canonicalBusinessStage(caseRow.stage_code),
                    label: getBusinessStageLabel(caseRow.stage_code),
                  },
                  kpi: {
                    respondentsCount,
                    assetClueCount,
                    evidenceCount,
                    todayEvents: 0,
                    openTasks: taskCounts.openTasks,
                    overdueTasks: taskCounts.overdueTasks,
                  },
                  teamMembers,
                  visibleModules: [
                    { code: 'clues', label: '线索调查' },
                    { code: 'evidence', label: '证据材料' },
                    { code: 'tasks', label: '任务预警' },
                    { code: 'files', label: '法律文书' },
                    { code: 'funds', label: '案款费用' },
                    { code: 'archive', label: '归档复盘' },
                  ],
                  moduleLayout: {
                    left: ['clues', 'evidence'],
                    center: ['tasks', 'files'],
                    right: ['funds', 'archive'],
                  },
                  moduleStatusConfig: {
                    tasksHotOverdue: 1,
                    minClues: 1,
                    minEvidence: 1,
                  },
                  blockages,
                  actions: [],
                  situationNote: null,
                  nextDeadline: null,
                },
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        const caseApprovalsMatch = url.match(/^\/api\/cases\/([^/]+)\/approvals\/?$/)
        if (m === 'GET' && caseApprovalsMatch) {
          const caseId = decodeURIComponent(caseApprovalsMatch[1])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const rows = await queryOptionalRows(
                client,
                `SELECT id, case_id, task_id, action_type, title, status,
                        submit_reason, approve_comment, reject_reason,
                        created_at, updated_at
                   FROM tenant_app.workflow_approvals
                  WHERE case_id = $1 AND tenant_id = $2
                  ORDER BY created_at DESC`,
                [caseId, tenantId],
              )
              return json(res, 200, {
                code: 'OK',
                data: rows.map((row: any) => ({
                  approvalId: row.id,
                  caseId: row.case_id,
                  taskId: row.task_id || '',
                  taskTitle: '',
                  taskStatus: '',
                  actionType: row.action_type || 'UNKNOWN',
                  actionLabel: row.title || row.action_type || '',
                  title: row.title || '',
                  status: row.status || 'PENDING',
                  submitReason: row.submit_reason || null,
                  approveComment: row.approve_comment || null,
                  rejectReason: row.reject_reason || null,
                  createdAt: row.created_at?.toISOString?.() || new Date().toISOString(),
                  updatedAt: row.updated_at?.toISOString?.() || row.created_at?.toISOString?.() || new Date().toISOString(),
                })),
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        const workflowSummaryMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/workflow-summary\/?$/)
        if (m === 'GET' && workflowSummaryMatch) {
          const caseId = decodeURIComponent(workflowSummaryMatch[1])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              }
              return json(res, 200, { code: 'OK', data: await listWorkflowSummaryItems(client, caseId, tenantId) })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        const investigationBranchesMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/investigation-branches\/?(\?.*)?$/)
        if (m === 'GET' && investigationBranchesMatch) {
          const caseId = decodeURIComponent(investigationBranchesMatch[1])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              }
              return json(res, 200, { code: 'OK', data: await buildInvestigationBranchData(client, caseId, tenantId) })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        const panoramaMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/panorama\/?$/)
        if (m === 'GET' && panoramaMatch) {
          const caseId = decodeURIComponent(panoramaMatch[1])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              }

              const [proceedings, investigationData] = await Promise.all([
                listPanoramaProceedings(client, caseId, tenantId),
                buildInvestigationBranchData(client, caseId, tenantId),
              ])

              const warnings: Array<Record<string, any>> = []
              for (const item of proceedings) {
                if (item.status === 'ACTIVE' && item.progress != null && item.progress < 30 && item.filedAt) {
                  const daysSinceFiled = Math.floor((Date.now() - new Date(item.filedAt).getTime()) / 86400000)
                  if (daysSinceFiled > 60) {
                    warnings.push({
                      level: 'yellow',
                      type: 'proceeding_stale',
                      message: `${item.title || item.proceedingNo || '程序分支'}：立案${daysSinceFiled}天，进度仅${item.progress}%`,
                      proceedingId: item.id,
                    })
                  }
                }
              }
              for (const item of investigationData.branches) {
                if (item.status === 'INVESTIGATING' && item.createdAt) {
                  const daysSinceCreated = Math.floor((Date.now() - new Date(item.createdAt).getTime()) / 86400000)
                  if (daysSinceCreated > 30 && Number(item.evidenceCount || 0) === 0) {
                    warnings.push({
                      level: 'yellow',
                      type: 'investigation_no_evidence',
                      message: `${item.title || item.clueNo || '线索'}：调查${daysSinceCreated}天，尚无证据`,
                      clueId: item.id,
                    })
                  }
                }
              }

              return json(res, 200, {
                code: 'OK',
                data: {
                  proceedings: {
                    items: proceedings,
                    summary: {
                      total: proceedings.length,
                      active: proceedings.filter((item) => item.status === 'ACTIVE').length,
                      completed: proceedings.filter((item) => item.status === 'COMPLETED' || !!item.closedAt).length,
                      avgProgress: proceedings.length
                        ? Math.round(proceedings.reduce((sum, item) => sum + Number(item.progress || 0), 0) / proceedings.length)
                        : 0,
                    },
                  },
                  investigation: {
                    items: investigationData.branches.map((item) => ({
                      id: item.id,
                      clueNo: item.clueNo,
                      title: item.title,
                      clueType: item.clueType,
                      status: item.status,
                      subjectName: item.subjectName,
                      amount: item.amount,
                      source: item.source,
                      summary: item.summary,
                      evidenceCount: item.evidenceCount,
                      linkedAssetCount: item.linkedAssetCount,
                      createdAt: item.createdAt,
                    })),
                    summary: investigationData.summary,
                  },
                  warnings,
                },
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        const stageGuidanceMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/stage-guidance\/?(\?.*)?$/)
        if (m === 'GET' && stageGuidanceMatch) {
          const caseId = decodeURIComponent(stageGuidanceMatch[1])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const caseRow = await queryCaseStageGuidanceRow(client, caseId, tenantId)
              if (!caseRow) return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })

              const currentStage = canonicalBusinessStage(caseRow.stage_code)
              const nextStage = getNextBusinessStage(currentStage)
              const stageData = parseJsonSafe<Record<string, any> | null>(caseRow.stage_data, null)
              const recommendations = await queryOptionalRows(
                client,
                `SELECT id, stage_code, case_type_pattern, title, description, priority,
                        source_type, usage_count, success_rate, status, created_by, created_at, updated_at
                   FROM tenant_app.experience_items
                  WHERE tenant_id = $1 AND stage_code = $2 AND COALESCE(status, 'ENABLED') = 'ENABLED'
                  ORDER BY CASE priority WHEN 'HIGH' THEN 0 WHEN 'MEDIUM' THEN 1 ELSE 2 END, updated_at DESC
                  LIMIT 12`,
                [tenantId, currentStage],
              )

              return json(res, 200, {
                code: 'OK',
                data: {
                  currentStage,
                  nextStage,
                  taskProgress: null,
                  matterProgress: null,
                  collabGateProgress: null,
                  recommendations: recommendations.map((row: any) => ({
                    id: row.id,
                    stageCode: row.stage_code || currentStage,
                    caseTypePattern: row.case_type_pattern || String(caseRow.case_type || '*'),
                    tagPattern: [],
                    title: row.title || '',
                    description: row.description || '',
                    priority: row.priority || 'MEDIUM',
                    sourceType: row.source_type || 'MANUAL',
                    usageCount: Number(row.usage_count || 0),
                    successRate: Number(row.success_rate || 0),
                    status: row.status || 'ENABLED',
                    createdBy: row.created_by || null,
                    createdAt: row.created_at?.toISOString?.() || new Date().toISOString(),
                    updatedAt: row.updated_at?.toISOString?.() || row.created_at?.toISOString?.() || new Date().toISOString(),
                  })),
                  matterRecalc: stageData?.matterRecalc || stageData?.matter_recalc || null,
                },
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        const timelineListMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/timeline\/?(\?.*)?$/)
        if (m === 'GET' && timelineListMatch) {
          const caseId = decodeURIComponent(timelineListMatch[1])
          const params = new URLSearchParams(url.split('?')[1] || '')
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              }
              return json(res, 200, {
                code: 'OK',
                data: await listCaseTimelineEvents(client, caseId, tenantId, {
                  type: params.get('type') || '',
                  page: Number(params.get('page') || 1),
                  size: Number(params.get('size') || 100),
                }),
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        const timelineDetailMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/timeline\/([^/?]+)\/?(\?.*)?$/)
        if (m === 'GET' && timelineDetailMatch) {
          const caseId = decodeURIComponent(timelineDetailMatch[1])
          const eventId = decodeURIComponent(timelineDetailMatch[2])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              }
              const detail = await getCaseTimelineEventDetail(client, caseId, tenantId, eventId)
              if (!detail) return json(res, 404, { code: 'NOT_FOUND', message: 'Timeline event not found' })
              return json(res, 200, { code: 'OK', data: detail })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        const caseTasksMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/tasks(?:\/([^/?]+))?\/?(\?.*)?$/)
        if (caseTasksMatch) {
          const caseId = decodeURIComponent(caseTasksMatch[1])
          const taskId = caseTasksMatch[2] ? decodeURIComponent(caseTasksMatch[2]) : null

          if (m === 'GET' && !taskId) {
            const params = new URLSearchParams(url.split('?')[1] || '')
            ;(async () => {
              const client = await pool.connect()
              try {
                const tenantId = await setTenantContext(client, req)
                if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                  return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
                }
                const data = await listCaseTaskRows(client, caseId, tenantId, params.get('status') || undefined)
                return json(res, 200, { code: 'OK', data })
              } catch (err: any) {
                handleApiError(res, err)
              } finally {
                client.release()
              }
            })()
            return
          }

          if (m === 'POST' && !taskId) {
            ;(async () => {
              const client = await pool.connect()
              try {
                const tenantId = await setTenantContext(client, req)
                if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                  return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
                }

                if (!(await hasTable(client, 'tenant_app.case_tasks'))) {
                  return json(res, 500, { code: 'CONFIG_ERROR', message: 'tenant_app.case_tasks 缺失，无法创建任务' })
                }

                const body = await parseBody(req)
                if (!String((body as any).title || '').trim()) {
                  return json(res, 400, { code: 'BAD_REQUEST', message: 'title is required' })
                }

                const columns = await listExistingColumns(client, 'tenant_app', 'case_tasks', [
                  'id',
                  'tenant_id',
                  'case_id',
                  'title',
                  'task_type',
                  'status',
                  'priority',
                  'assignee_id',
                  'assignee_name',
                  'due_at',
                  'due_date',
                  'note',
                  'source',
                  'created_by',
                  'created_by_name',
                  'needs_review',
                  'reviewer_id',
                  'reviewer_name',
                  'related_type',
                  'related_id',
                  'stage_code',
                  'assigned_at',
                ])

                const createdBy = extractUserId(req) || 'system'
                const payload = extractJwtPayload(req) || {}
                const taskInsertColumns: string[] = []
                const taskInsertValues: any[] = []
                const taskPlaceholders: string[] = []
                let idx = 1

                const push = (columnName: string, value: any) => {
                  if (!columns.has(columnName)) return
                  taskInsertColumns.push(columnName)
                  taskInsertValues.push(value)
                  taskPlaceholders.push(`$${idx}`)
                  idx += 1
                }

                const createdTaskId = `TASK-${genId(10)}`
                push('id', createdTaskId)
                push('tenant_id', tenantId)
                push('case_id', caseId)
                push('title', String((body as any).title || '').trim())
                push('task_type', String((body as any).taskType || 'CASE_EXECUTION'))
                push('status', 'PENDING')
                push('priority', normalizeTaskPriority((body as any).priority))
                push('assignee_id', (body as any).assigneeId || null)
                push('assignee_name', (body as any).assigneeName || null)
                if (columns.has('due_at')) push('due_at', (body as any).dueAt || null)
                else if (columns.has('due_date')) push('due_date', (body as any).dueAt ? String((body as any).dueAt).slice(0, 10) : null)
                push('note', (body as any).note || null)
                push('source', (body as any).source || 'MANUAL')
                push('created_by', createdBy)
                push('created_by_name', payload?.display_name || null)
                push('needs_review', !!(body as any).needsReview)
                push('reviewer_id', (body as any).reviewerId || null)
                push('reviewer_name', (body as any).reviewerName || null)
                push('related_type', (body as any).relatedType || null)
                push('related_id', (body as any).relatedId || null)
                push('stage_code', (body as any).stageCode || null)
                push('assigned_at', (body as any).assigneeId ? new Date().toISOString() : null)

                const { rows } = await client.query(
                  `INSERT INTO tenant_app.case_tasks (${taskInsertColumns.join(', ')})
                   VALUES (${taskPlaceholders.join(', ')})
                   RETURNING id`,
                  taskInsertValues,
                )
                const persistedTaskId = String(rows[0]?.id || createdTaskId)

                await insertCaseTimelineEvent(client, req, tenantId, {
                  eventId: `TL-${genId(10)}`,
                  caseId,
                  type: 'TASK_CREATED',
                  title: `创建任务: ${String((body as any).title || '').trim()}`,
                  summary: (body as any).note || String((body as any).title || '').trim(),
                  sourceType: 'TASK',
                  sourceId: persistedTaskId,
                  extra: {
                    status: 'PENDING',
                    priority: normalizeTaskPriority((body as any).priority),
                  },
                }).catch(() => false)

                const taskRow = await getCaseTaskRowById(client, caseId, tenantId, persistedTaskId)
                return json(res, 201, { code: 'OK', data: taskRow || { taskId: persistedTaskId, caseId, title: String((body as any).title || '').trim(), status: 'PENDING' } })
              } catch (err: any) {
                handleApiError(res, err)
              } finally {
                client.release()
              }
            })()
            return
          }

          if (m === 'PATCH' && taskId) {
            ;(async () => {
              const client = await pool.connect()
              try {
                const tenantId = await setTenantContext(client, req)
                if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                  return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
                }
                if (!(await hasTable(client, 'tenant_app.case_tasks'))) {
                  return json(res, 500, { code: 'CONFIG_ERROR', message: 'tenant_app.case_tasks 缺失，无法更新任务' })
                }

                const body = await parseBody(req)
                const columns = await listExistingColumns(client, 'tenant_app', 'case_tasks', [
                  'status',
                  'assignee_id',
                  'assignee_name',
                  'due_at',
                  'due_date',
                  'note',
                  'priority',
                  'result_summary',
                  'review_note',
                  'needs_review',
                  'started_at',
                  'submitted_at',
                  'completed_at',
                  'assigned_at',
                  'updated_at',
                ])

                const sets: string[] = []
                const values: any[] = [taskId, caseId, tenantId]
                let idx = 4

                const setIfDefined = (columnName: string, value: any) => {
                  if (!columns.has(columnName) || value === undefined) return
                  sets.push(`${columnName} = $${idx}`)
                  values.push(value)
                  idx += 1
                }

                const nextStatus = (body as any).status ? normalizeTaskStatus((body as any).status) : ''
                setIfDefined('status', nextStatus || undefined)
                setIfDefined('assignee_id', (body as any).assigneeId)
                setIfDefined('assignee_name', (body as any).assigneeName)
                if ((body as any).dueAt !== undefined) {
                  if (columns.has('due_at')) setIfDefined('due_at', (body as any).dueAt || null)
                  else if (columns.has('due_date')) setIfDefined('due_date', (body as any).dueAt ? String((body as any).dueAt).slice(0, 10) : null)
                }
                setIfDefined('note', (body as any).note)
                if ((body as any).priority !== undefined) setIfDefined('priority', normalizeTaskPriority((body as any).priority))
                setIfDefined('result_summary', (body as any).resultSummary)
                setIfDefined('review_note', (body as any).reviewNote)
                if ((body as any).needsReview !== undefined) setIfDefined('needs_review', !!(body as any).needsReview)

                if (nextStatus && ['ASSIGNED', 'PENDING_ACCEPT'].includes(nextStatus) && columns.has('assigned_at')) {
                  sets.push(`assigned_at = COALESCE(assigned_at, NOW())`)
                }
                if (nextStatus && ['WORKING', 'IN_PROGRESS'].includes(nextStatus) && columns.has('started_at')) {
                  sets.push(`started_at = COALESCE(started_at, NOW())`)
                }
                if (nextStatus && ['SUBMITTED', 'REVIEW', 'PENDING_REVIEW'].includes(nextStatus) && columns.has('submitted_at')) {
                  sets.push(`submitted_at = NOW()`)
                }
                if (nextStatus && ['DONE', 'COMPLETED'].includes(nextStatus) && columns.has('completed_at')) {
                  sets.push(`completed_at = NOW()`)
                }
                if (columns.has('updated_at')) sets.push(`updated_at = NOW()`)

                if (!sets.length) {
                  return json(res, 400, { code: 'BAD_REQUEST', message: 'No fields to update' })
                }

                await client.query(
                  `UPDATE tenant_app.case_tasks SET ${sets.join(', ')} WHERE id = $1 AND case_id = $2 AND tenant_id = $3`,
                  values,
                )

                if (nextStatus) {
                  await insertCaseTimelineEvent(client, req, tenantId, {
                    eventId: `TL-${genId(10)}`,
                    caseId,
                    type: ['DONE', 'COMPLETED'].includes(nextStatus) ? 'TASK_COMPLETED' : 'TASK_UPDATED',
                    title: `任务状态变更: ${nextStatus}`,
                    summary: (body as any).resultSummary || (body as any).reviewNote || nextStatus,
                    sourceType: 'TASK',
                    sourceId: taskId,
                    extra: {
                      status: nextStatus,
                      reviewNote: (body as any).reviewNote || null,
                    },
                  }).catch(() => false)
                }

                const taskRow = await getCaseTaskRowById(client, caseId, tenantId, taskId)
                return json(res, 200, { code: 'OK', data: taskRow || { taskId, updated: true } })
              } catch (err: any) {
                handleApiError(res, err)
              } finally {
                client.release()
              }
            })()
            return
          }
        }

        const caseAlertsMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/alerts(?:\/([^/?]+))?\/?(\?.*)?$/)
        if (caseAlertsMatch) {
          const caseId = decodeURIComponent(caseAlertsMatch[1])
          const alertId = caseAlertsMatch[2] ? decodeURIComponent(caseAlertsMatch[2]) : null

          if (m === 'GET' && !alertId) {
            ;(async () => {
              const client = await pool.connect()
              try {
                const tenantId = await setTenantContext(client, req)
                if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                  return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
                }
                return json(res, 200, { code: 'OK', data: await listCaseAlertRows(client, caseId, tenantId) })
              } catch (err: any) {
                handleApiError(res, err)
              } finally {
                client.release()
              }
            })()
            return
          }

          if (m === 'POST' && !alertId) {
            ;(async () => {
              const client = await pool.connect()
              try {
                const tenantId = await setTenantContext(client, req)
                if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                  return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
                }
                if (!(await hasTable(client, 'tenant_app.case_alerts'))) {
                  return json(res, 500, { code: 'CONFIG_ERROR', message: 'tenant_app.case_alerts 缺失，无法创建提醒' })
                }

                const body = await parseBody(req)
                if (!String((body as any).title || '').trim()) {
                  return json(res, 400, { code: 'BAD_REQUEST', message: 'title is required' })
                }

                const columns = await listExistingColumns(client, 'tenant_app', 'case_alerts', [
                  'id',
                  'tenant_id',
                  'case_id',
                  'alert_type',
                  'severity',
                  'title',
                  'message',
                  'source_type',
                  'source_id',
                  'triggered_at',
                  'status',
                ])

                const alertInsertColumns: string[] = []
                const alertInsertValues: any[] = []
                const alertPlaceholders: string[] = []
                let idx = 1

                const push = (columnName: string, value: any) => {
                  if (!columns.has(columnName)) return
                  alertInsertColumns.push(columnName)
                  alertInsertValues.push(value)
                  alertPlaceholders.push(`$${idx}`)
                  idx += 1
                }

                const createdAlertId = `ALERT-${genId(10)}`
                push('id', createdAlertId)
                push('tenant_id', tenantId)
                push('case_id', caseId)
                push('alert_type', (body as any).alertType || 'custom')
                push('severity', String((body as any).severity || 'MEDIUM').toUpperCase())
                push('title', String((body as any).title || '').trim())
                push('message', (body as any).message || null)
                push('source_type', (body as any).sourceType || null)
                push('source_id', (body as any).sourceId || null)
                push('triggered_at', new Date().toISOString())
                push('status', 'ACTIVE')

                const { rows } = await client.query(
                  `INSERT INTO tenant_app.case_alerts (${alertInsertColumns.join(', ')})
                   VALUES (${alertPlaceholders.join(', ')})
                   RETURNING id`,
                  alertInsertValues,
                )
                const persistedAlertId = String(rows[0]?.id || createdAlertId)

                await insertCaseTimelineEvent(client, req, tenantId, {
                  eventId: `TL-${genId(10)}`,
                  caseId,
                  type: 'ALERT_CREATED',
                  title: String((body as any).title || '').trim(),
                  summary: (body as any).message || String((body as any).alertType || 'custom'),
                  sourceType: 'ALERT',
                  sourceId: persistedAlertId,
                  extra: {
                    severity: String((body as any).severity || 'MEDIUM').toUpperCase(),
                    alertType: (body as any).alertType || 'custom',
                  },
                }).catch(() => false)

                const alerts = await listCaseAlertRows(client, caseId, tenantId)
                const createdAlert = alerts.find((item) => item.alertId === persistedAlertId)
                return json(res, 201, { code: 'OK', data: createdAlert || { alertId: persistedAlertId, caseId, title: String((body as any).title || '').trim(), status: 'ACTIVE' } })
              } catch (err: any) {
                handleApiError(res, err)
              } finally {
                client.release()
              }
            })()
            return
          }

          if (m === 'PATCH' && alertId) {
            ;(async () => {
              const client = await pool.connect()
              try {
                const tenantId = await setTenantContext(client, req)
                if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                  return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
                }
                if (!(await hasTable(client, 'tenant_app.case_alerts'))) {
                  return json(res, 500, { code: 'CONFIG_ERROR', message: 'tenant_app.case_alerts 缺失，无法更新提醒' })
                }

                const body = await parseBody(req)
                const nextStatus = String((body as any).status || 'DISMISSED').trim().toUpperCase()
                const columns = await listExistingColumns(client, 'tenant_app', 'case_alerts', ['updated_at'])
                const setSql = columns.has('updated_at')
                  ? `status = $4, updated_at = NOW()`
                  : `status = $4`
                await client.query(
                  `UPDATE tenant_app.case_alerts SET ${setSql} WHERE id = $1 AND case_id = $2 AND tenant_id = $3`,
                  [alertId, caseId, tenantId, nextStatus],
                )

                await insertCaseTimelineEvent(client, req, tenantId, {
                  eventId: `TL-${genId(10)}`,
                  caseId,
                  type: 'ALERT_UPDATED',
                  title: `提醒状态变更: ${nextStatus}`,
                  summary: nextStatus,
                  sourceType: 'ALERT',
                  sourceId: alertId,
                  extra: { status: nextStatus },
                }).catch(() => false)

                return json(res, 200, { code: 'OK', data: { alertId, status: nextStatus } })
              } catch (err: any) {
                handleApiError(res, err)
              } finally {
                client.release()
              }
            })()
            return
          }
        }

        const fundsSummaryMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/funds\/summary\/?(\?.*)?$/)
        if (m === 'GET' && fundsSummaryMatch) {
          const caseId = decodeURIComponent(fundsSummaryMatch[1])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              }
              return json(res, 200, { code: 'OK', data: await queryCaseFundSummary(client, caseId, tenantId) })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        const milestonesMatch = url.match(/^\/api\/tenant\/cases\/([^/]+)\/milestones\/?(\?.*)?$/)
        if (m === 'POST' && milestonesMatch) {
          const caseId = decodeURIComponent(milestonesMatch[1])
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              if (!(await requireCaseInTenant(client, caseId, tenantId))) {
                return json(res, 404, { code: 'NOT_FOUND', message: 'Case not found' })
              }

              const body = await parseBody(req)
              const title = String((body as any).title || '').trim()
              const content = String((body as any).content || '').trim()
              const category = String((body as any).category || 'GENERAL').trim().toUpperCase()
              if (!title) {
                return json(res, 400, { code: 'BAD_REQUEST', message: 'title is required' })
              }

              const payload = extractJwtPayload(req) || {}
              const eventId = `MILESTONE-${genId(10)}`
              const event = {
                eventId,
                caseId,
                type: 'MILESTONE',
                title,
                summary: content || title,
                sourceType: 'MILESTONE',
                sourceId: eventId,
                operatorId: payload?.user_id || payload?.sub || '',
                operatorName: payload?.display_name || '',
                occurredAt: new Date().toISOString(),
                sensitive: false,
                extra: {
                  category,
                  content: content || null,
                },
                category,
                content: content || null,
              }

              let persisted = false
              try {
                persisted = await insertCaseTimelineEvent(client, req, tenantId, event)
              } catch (err: any) {
                if (!isSchemaMissingError(err)) throw err
              }

              if (!persisted) {
                persisted = await appendTimelineMilestoneToCaseStageData(client, caseId, tenantId, event)
              }

              return json(res, 201, {
                code: 'OK',
                data: {
                  eventId,
                  persisted,
                },
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        if (m === 'GET' && /^\/api\/tasks\/my\/summary\/?(\?.*)?$/.test(url)) {
          ;(async () => {
            const client = await pool.connect()
            try {
              const tenantId = await setTenantContext(client, req)
              const userId = extractUserId(req)
              if (!userId) {
                return json(res, 401, { code: 'UNAUTHORIZED', message: 'Missing user context' })
              }

              let todayTodo = 0
              let weekDue = 0
              let overdue = 0
              let pendingApproval = 0
              let returnedForFix = 0

              try {
                const { rows } = await client.query(
                  `SELECT COUNT(*) FILTER (
                            WHERE due_date::date = CURRENT_DATE
                              AND COALESCE(status, 'PENDING') NOT IN ('COMPLETED', 'CANCELLED')
                          ) AS today_todo,
                          COUNT(*) FILTER (
                            WHERE due_date >= CURRENT_DATE
                              AND due_date <= CURRENT_DATE + INTERVAL '7 days'
                              AND COALESCE(status, 'PENDING') NOT IN ('COMPLETED', 'CANCELLED')
                          ) AS week_due,
                          COUNT(*) FILTER (
                            WHERE due_date < CURRENT_DATE
                              AND COALESCE(status, 'PENDING') NOT IN ('COMPLETED', 'CANCELLED')
                          ) AS overdue,
                          COUNT(*) FILTER (WHERE COALESCE(status, 'PENDING') = 'RETURNED') AS returned
                     FROM tenant_app.case_tasks
                    WHERE tenant_id = $1 AND (assignee_id = $2 OR created_by = $2)`,
                  [tenantId, userId],
                )
                const row = rows[0] || {}
                todayTodo = Number(row.today_todo || 0)
                weekDue = Number(row.week_due || 0)
                overdue = Number(row.overdue || 0)
                returnedForFix = Number(row.returned || 0)
              } catch (err: any) {
                if (!isSchemaMissingError(err)) throw err
              }

              try {
                const { rows } = await client.query(
                  `SELECT COUNT(*)::int AS cnt
                     FROM tenant_app.workflow_approvals
                    WHERE tenant_id = $1
                      AND COALESCE(status, 'PENDING') = 'PENDING'
                      AND (approver_id = $2 OR submitted_by = $2)`,
                  [tenantId, userId],
                )
                pendingApproval = Number(rows[0]?.cnt || 0)
              } catch (err: any) {
                if (!isSchemaMissingError(err)) throw err
              }

              return json(res, 200, {
                code: 'OK',
                data: {
                  todayTodo,
                  weekDue,
                  overdue,
                  pendingApproval,
                  returnedForFix,
                  totalReminder: todayTodo + overdue + pendingApproval + returnedForFix,
                },
              })
            } catch (err: any) {
              handleApiError(res, err)
            } finally {
              client.release()
            }
          })()
          return
        }

        next()
      })
      // Register legacy tab mock handlers after secure middleware.
      // This guarantees /api/tenant/* first passes tenant-isolated handlers above.
      registerTabMocks(server)
    },
  }
}

export default defineConfig({
  plugins: [vue(), platformApiMiddleware()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: API_PROXY_TARGET,
        changeOrigin: true,
      },
    },
  },
})
