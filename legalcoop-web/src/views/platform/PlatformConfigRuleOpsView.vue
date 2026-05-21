<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  platformConfigOpsApi,
  platformDictConfigApi,
  platformRuleOpsApi,
  platformWorkflowConfigApi,
  type PlatformCauseOfActionDictItem,
  type PlatformConfigAuditEvent,
  type PlatformConfigReleaseJob,
  type PlatformPrincipalNatureDictItem,
  type PlatformProcedureCategoryDictItem,
  type PlatformRuleOpsExportSnapshot,
  type PlatformRuleOpsCommitResult,
  type PlatformRuleOpsImportBatch,
  type PlatformRuleOpsImportValidation,
  type PlatformWorkflowConfigVersion,
} from '../../api/platform'
import { readPlatformRole } from '../../utils/platformAuth'

type CapabilityState = 'READY' | 'ATTENTION' | 'PLANNED'
type QueueTone = 'neutral' | 'warn' | 'danger'

interface CapabilityRow {
  code: string
  title: string
  owner: string
  status: CapabilityState
  metric: string
  summary: string
  boundary: string
  secondary?: string
  to?: string
  actionLabel?: string
  actionType?: 'route' | 'toggle-tech' | 'none'
  searchText: string
}

interface QueueItem {
  id: string
  title: string
  note: string
  tone: QueueTone
  to?: string
}

interface TechBoundaryGroup {
  title: string
  note: string
  entries: string[]
}

const router = useRouter()

const TECH_ROLES = ['platform_admin', 'platform_config_editor', 'platform_config_approver'] as const

function formatDateTime(value?: string | null) {
  if (!value) return '未同步'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

function statusClass(status: CapabilityState) {
  if (status === 'READY') return 'status-chip status-chip--ready'
  if (status === 'ATTENTION') return 'status-chip status-chip--attention'
  return 'status-chip status-chip--planned'
}

function queueToneClass(tone: QueueTone) {
  if (tone === 'danger') return 'queue-dot queue-dot--danger'
  if (tone === 'warn') return 'queue-dot queue-dot--warn'
  return 'queue-dot queue-dot--neutral'
}

const capabilityStatusLabel: Record<CapabilityState, string> = {
  READY: '已接入',
  ATTENTION: '待处理',
  PLANNED: '待接线',
}

const currentRole = ref(readPlatformRole())
const techMode = ref(false)
const loading = ref(false)
const lastLoadedAt = ref('')
const loadError = ref('')

const canUseOps = computed(() => TECH_ROLES.includes(currentRole.value as (typeof TECH_ROLES)[number]))
const roleLabel = computed(() => {
  if (currentRole.value === 'platform_admin') return '平台管理员'
  if (currentRole.value === 'platform_config_editor') return '平台配置编辑'
  if (currentRole.value === 'platform_config_approver') return '平台配置审核'
  if (currentRole.value === 'platform_auditor') return '平台审计'
  return currentRole.value || '未识别角色'
})

const filters = reactive({
  status: 'ALL' as CapabilityState | 'ALL',
  keyword: '',
})

const procedureCategories = ref<PlatformProcedureCategoryDictItem[]>([])
const causeOfActions = ref<PlatformCauseOfActionDictItem[]>([])
const principalNatures = ref<PlatformPrincipalNatureDictItem[]>([])
const workflows = ref<PlatformWorkflowConfigVersion[]>([])
const releases = ref<PlatformConfigReleaseJob[]>([])
const audits = ref<PlatformConfigAuditEvent[]>([])

const domainErrors = reactive({
  dict: '',
  workflow: '',
  release: '',
})

const exportPayloadText = ref('')
const importPayloadText = ref('')
const workbenchLoading = ref(false)
const workbenchMessage = ref('')
const workbenchError = ref('')
const importMode = ref('UPSERT_SAFE')
const batchLookupId = ref('')
const validatedImport = ref<PlatformRuleOpsImportValidation | null>(null)
const batchDetail = ref<PlatformRuleOpsImportBatch | null>(null)

const movedCapabilities = [
  '阶段展示配置与阶段中文文案维护',
  '业务字段 Schema 与任务模板治理',
  '阶段适用事项与流转规则治理',
  'JSON 导出、Validate、Commit、confirmToken',
  '导入批次查询与技术排查信息',
] as const

const sharedReadSurfaces = [
  'tenant 字典页和业务页继续共用同一套平台 GET 读面。',
  '普通租户在字典页只能查看平台结果，不能再编辑核心字典。',
  '前端 DEFAULT fallback 已移除，业务页与字典页读取同一平台真源。',
] as const

const tenantBlockedOps = [
  { name: '导出', endpoint: '/api/tenant/dicts/export', result: '403 PLATFORM_RULE_GOVERNED' },
  { name: 'Validate', endpoint: '/api/tenant/dicts/import/validate', result: '403 PLATFORM_RULE_GOVERNED' },
  { name: 'Commit', endpoint: '/api/tenant/dicts/import/commit', result: '403 PLATFORM_RULE_GOVERNED' },
  { name: '批次查询', endpoint: '/api/tenant/dicts/import/batches/:id', result: '403 PLATFORM_RULE_GOVERNED' },
] as const

function resetFilters() {
  filters.status = 'ALL'
  filters.keyword = ''
}

function openCenter(to?: string) {
  if (!to) return
  router.push(to)
}

function clearDomainErrors() {
  domainErrors.dict = ''
  domainErrors.workflow = ''
  domainErrors.release = ''
}

function clearWorkbenchFeedback() {
  workbenchMessage.value = ''
  workbenchError.value = ''
}

function parseWorkbenchPayload(): PlatformRuleOpsExportSnapshot | Record<string, unknown> {
  try {
    return JSON.parse(importPayloadText.value) as PlatformRuleOpsExportSnapshot | Record<string, unknown>
  } catch {
    throw new Error('导入 JSON 解析失败，请先修正格式后再执行 Validate。')
  }
}

function summarizePreview(preview?: { sections?: Record<string, number>; totalItems?: number } | null) {
  const sections = preview?.sections || {}
  const totalItems = Number(preview?.totalItems || 0)
  return `程序分类 ${sections.procedureCategories || 0} / 案由 ${sections.causeOfActions || 0} / 标的性质 ${sections.principalNatures || 0} / 工作流版本 ${sections.workflowTemplateVersions || 0} / 合计 ${totalItems}`
}

function summarizeBatchResult(result?: PlatformRuleOpsCommitResult | null) {
  if (!result) return [] as string[]

  const lines: string[] = []
  if (result.summary) lines.push(`快照摘要：${summarizePreview(result.summary)}`)

  const pushSection = (label: string, section?: { processed?: number; inserted?: number; updated?: number } | null) => {
    if (!section) return
    lines.push(`${label}：处理 ${Number(section.processed || 0)} / 新增 ${Number(section.inserted || 0)} / 更新 ${Number(section.updated || 0)}`)
  }

  pushSection('程序分类', result.procedureCategories)
  pushSection('案由', result.causeOfActions)
  pushSection('标的性质', result.principalNatures)

  if (result.workflowTemplateVersions) {
    const workflow = result.workflowTemplateVersions
    lines.push(
      `工作流版本：处理 ${Number(workflow.processed || 0)} / 新增 ${Number(workflow.inserted || 0)} / 更新 ${Number(workflow.updated || 0)} / 激活 ${Number(workflow.activated || 0)} / 保留活动版本 ${Number(workflow.preservedActive || 0)}`,
    )
  }

  return lines
}

async function handleExportSnapshot() {
  if (!canUseOps.value) return
  workbenchLoading.value = true
  clearWorkbenchFeedback()
  try {
    const snapshot = await platformRuleOpsApi.exportSnapshot()
    exportPayloadText.value = JSON.stringify(snapshot, null, 2)
    if (!importPayloadText.value.trim()) importPayloadText.value = exportPayloadText.value
    workbenchMessage.value = '已生成平台规则运维快照。'
  } catch (err: any) {
    workbenchError.value = err?.response?.data?.message || err?.message || '导出快照失败'
  } finally {
    workbenchLoading.value = false
  }
}

async function handleValidateImport() {
  if (!canUseOps.value) return
  if (!importPayloadText.value.trim()) {
    workbenchError.value = '请先粘贴导入 JSON。'
    return
  }
  workbenchLoading.value = true
  clearWorkbenchFeedback()
  try {
    const payload = parseWorkbenchPayload()
    const result = await platformRuleOpsApi.validateImport({ payload, mode: importMode.value })
    validatedImport.value = result
    batchLookupId.value = result.batchId
    batchDetail.value = null
    workbenchMessage.value = result.canCommit ? 'Validate 通过，已生成 confirmToken。' : 'Validate 完成，但存在阻断问题。'
  } catch (err: any) {
    workbenchError.value = err?.response?.data?.message || err?.message || 'Validate 失败'
  } finally {
    workbenchLoading.value = false
  }
}

async function handleCommitImport() {
  if (!canUseOps.value) return
  if (!validatedImport.value) {
    workbenchError.value = '请先执行 Validate。'
    return
  }
  if (!validatedImport.value.canCommit) {
    workbenchError.value = '当前批次存在阻断问题，不能执行 Commit。'
    return
  }
  workbenchLoading.value = true
  clearWorkbenchFeedback()
  try {
    const committed = await platformRuleOpsApi.commitImport({
      batchId: validatedImport.value.batchId,
      confirmToken: validatedImport.value.confirmToken,
      payloadHash: validatedImport.value.payloadHash,
    })
    batchDetail.value = committed
    batchLookupId.value = committed.batchId
    workbenchMessage.value = 'Commit 完成，平台规则快照已写入。'
    await loadOpsSnapshot()
  } catch (err: any) {
    workbenchError.value = err?.response?.data?.message || err?.message || 'Commit 失败'
  } finally {
    workbenchLoading.value = false
  }
}

async function handleLoadBatch() {
  if (!canUseOps.value) return
  if (!batchLookupId.value.trim()) {
    workbenchError.value = '请输入 batchId。'
    return
  }
  workbenchLoading.value = true
  clearWorkbenchFeedback()
  try {
    batchDetail.value = await platformRuleOpsApi.getImportBatch(batchLookupId.value.trim())
    workbenchMessage.value = '已加载导入批次详情。'
  } catch (err: any) {
    workbenchError.value = err?.response?.data?.message || err?.message || '批次查询失败'
  } finally {
    workbenchLoading.value = false
  }
}

async function loadOpsSnapshot() {
  if (!canUseOps.value) return
  loading.value = true
  loadError.value = ''
  clearDomainErrors()

  const [dictResult, workflowResult, releaseResult] = await Promise.allSettled([
    Promise.all([
      platformDictConfigApi.listProcedureCategories(),
      platformDictConfigApi.listCauseOfActions(),
      platformDictConfigApi.listPrincipalNatures(),
    ]),
    platformWorkflowConfigApi.list(),
    Promise.all([
      platformConfigOpsApi.listReleases({ domain: 'workflow' }),
      platformConfigOpsApi.listAudits({ domain: 'workflow' }),
    ]),
  ])

  const failedDomains: string[] = []

  if (dictResult.status === 'fulfilled') {
    const [procedureRows, causeRows, principalRows] = dictResult.value
    procedureCategories.value = procedureRows
    causeOfActions.value = causeRows
    principalNatures.value = principalRows
  } else {
    domainErrors.dict = dictResult.reason?.response?.data?.message || dictResult.reason?.message || '平台字典中心同步失败'
    failedDomains.push('字典中心')
  }

  if (workflowResult.status === 'fulfilled') {
    workflows.value = workflowResult.value
  } else {
    domainErrors.workflow = workflowResult.reason?.response?.data?.message || workflowResult.reason?.message || '工作流中心同步失败'
    failedDomains.push('工作流中心')
  }

  if (releaseResult.status === 'fulfilled') {
    const [releaseRows, auditRows] = releaseResult.value
    releases.value = releaseRows.filter(item => item.domain === 'workflow')
    audits.value = auditRows.filter(item => item.domain === 'workflow')
  } else {
    domainErrors.release = releaseResult.reason?.response?.data?.message || releaseResult.reason?.message || '发布审计中心同步失败'
    failedDomains.push('发布审计中心')
  }

  lastLoadedAt.value = new Date().toISOString()
  loadError.value = failedDomains.length ? `部分能力域同步失败：${failedDomains.join('、')}` : ''
  loading.value = false
}

const dictStats = computed(() => {
  const enabled =
    procedureCategories.value.filter(item => item.status === 'ENABLED').length +
    causeOfActions.value.filter(item => item.status === 'ENABLED').length +
    principalNatures.value.filter(item => item.status === 'ENABLED').length

  return {
    total: procedureCategories.value.length + causeOfActions.value.length + principalNatures.value.length,
    enabled,
    procedure: procedureCategories.value.length,
    cause: causeOfActions.value.length,
    principal: principalNatures.value.length,
  }
})

const workflowStats = computed(() => {
  const stats = { total: workflows.value.length, draft: 0, pending: 0, active: 0, archived: 0 }
  for (const item of workflows.value) {
    if (item.status === 'DRAFT') stats.draft += 1
    else if (item.status === 'PENDING_REVIEW') stats.pending += 1
    else if (item.status === 'ACTIVE') stats.active += 1
    else if (item.status === 'ARCHIVED') stats.archived += 1
  }
  return stats
})

const releaseStats = computed(() => {
  const scheduled = releases.value.filter(item => item.status === 'SCHEDULED').length
  const failed = releases.value.filter(item => item.status === 'FAILED').length
  const done = releases.value.filter(item => item.status === 'DONE').length
  return {
    total: releases.value.length,
    scheduled,
    failed,
    done,
    audits: audits.value.length,
  }
})

const capabilityRows = computed<CapabilityRow[]>(() => {
  const dictStatus: CapabilityState = domainErrors.dict ? 'ATTENTION' : 'READY'
  const workflowStatus: CapabilityState = domainErrors.workflow || workflowStats.value.pending > 0 || workflowStats.value.draft > 0 ? 'ATTENTION' : 'READY'
  const releaseStatus: CapabilityState = domainErrors.release || releaseStats.value.scheduled > 0 || releaseStats.value.failed > 0 ? 'ATTENTION' : 'READY'

  return [
    {
      code: 'dict-center',
      title: '基础字典治理',
      owner: '平台配置中心',
      status: dictStatus,
      metric: canUseOps.value ? `${dictStats.value.total} 项基础字典` : '治理角色可见',
      summary: canUseOps.value
        ? `程序分类 ${dictStats.value.procedure} / 案由 ${dictStats.value.cause} / 标的性质 ${dictStats.value.principal}`
        : '当前角色仅浏览边界说明，不同步技术指标。',
      boundary: 'tenant 只读展示平台内置结果，不再承载核心字典写入口。',
      secondary: domainErrors.dict || `当前已启用 ${dictStats.value.enabled} 项。`,
      to: '/platform/config/dicts',
      actionLabel: '进入字典中心',
      actionType: 'route',
      searchText: '基础字典治理 平台配置中心 程序分类 案由 标的性质 平台真源 只读 tenant',
    },
    {
      code: 'workflow-center',
      title: '工作流模板治理',
      owner: '平台工作流中心',
      status: workflowStatus,
      metric: canUseOps.value ? `${workflowStats.value.total} 套模板` : '治理角色可见',
      summary: canUseOps.value
        ? `草稿 ${workflowStats.value.draft} / 待审批 ${workflowStats.value.pending} / 已发布 ${workflowStats.value.active}`
        : '阶段规则、任务模板和阶段适用事项集中在平台治理。',
      boundary: '阶段展示、业务字段、任务模板、阶段适用事项和流转规则都在平台维护。',
      secondary: domainErrors.workflow || 'tenant 页只保留结果视图，不再保留治理表单。',
      to: '/platform/config/workflows',
      actionLabel: '进入工作流中心',
      actionType: 'route',
      searchText: '工作流 模板 阶段治理 任务模板 阶段适用事项 流转规则 平台维护',
    },
    {
      code: 'release-audit',
      title: '发布与审计',
      owner: '平台发布审计中心',
      status: releaseStatus,
      metric: canUseOps.value ? `${releaseStats.value.total} 条发布记录` : '治理角色可见',
      summary: canUseOps.value
        ? `待执行 ${releaseStats.value.scheduled} / 失败 ${releaseStats.value.failed} / 审计事件 ${releaseStats.value.audits}`
        : '发布与审批链路继续留在平台，不回流 tenant。',
      boundary: '所有平台工作流配置的发布、取消和审计都在平台中心闭环。',
      secondary: domainErrors.release || `最近已完成 ${releaseStats.value.done} 条发布任务。`,
      to: '/platform/config/releases',
      actionLabel: '进入发布审计中心',
      actionType: 'route',
      searchText: '发布 审计 平台 配置 工作流 任务 调度 取消',
    },
    {
      code: 'import-export',
      title: '导入导出运维承接',
      owner: '平台规则运维',
      status: 'READY',
      metric: 'export / validate / commit / batch 已接线',
      summary: '平台技术模式下可以直接执行基础字典与工作流版本快照的导出、Validate、Commit 和批次查询。',
      boundary: 'tenant 侧调用上述接口统一返回 403 PLATFORM_RULE_GOVERNED。',
      secondary: '平台工作台当前处理基础字典与工作流版本快照；阶段治理仍通过工作流中心承接，tenant 侧封口维持不变。',
      actionLabel: techMode.value ? '定位导入导出工作台' : '打开导入导出工作台',
      actionType: 'toggle-tech',
      searchText: '导入 导出 Validate Commit confirmToken 批次查询 403 PLATFORM_RULE_GOVERNED tenant 封口',
    },
    {
      code: 'shared-read',
      title: '共享读面一致性',
      owner: '共享字典读面',
      status: 'READY',
      metric: '统一平台真源',
      summary: 'tenant 字典页和业务页继续共读平台 GET 结果，不再存在前端 DEFAULT fallback 真源。',
      boundary: '字典管理页不再成为第二套字典源，业务页面和字典页读取同一套平台字典。',
      secondary: '核心字典默认只读，普通租户不可见技术字段、schema、json 和平台治理工具。',
      actionType: 'none',
      searchText: '共享读面 一致性 平台真源 DEFAULT fallback tenant 只读 业务页 字典页',
    },
  ]
})

const filteredCapabilityRows = computed(() => {
  const keyword = filters.keyword.trim().toLowerCase()
  const priority: Record<CapabilityState, number> = { ATTENTION: 0, READY: 1, PLANNED: 2 }
  return capabilityRows.value
    .filter(item => {
      if (filters.status !== 'ALL' && item.status !== filters.status) return false
      if (!keyword) return true
      return item.searchText.toLowerCase().includes(keyword) || item.title.toLowerCase().includes(keyword)
    })
    .sort((a, b) => priority[a.status] - priority[b.status])
})

const summaryCards = computed(() => {
  const readyCount = capabilityRows.value.filter(item => item.status === 'READY').length
  const attentionCount = capabilityRows.value.filter(item => item.status === 'ATTENTION').length
  const plannedCount = capabilityRows.value.filter(item => item.status === 'PLANNED').length
  return [
    {
      key: 'ready',
      label: '已接入能力',
      value: String(readyCount),
      note: '基础字典、工作流、发布审计和共享读面已经形成平台主入口。',
    },
    {
      key: 'attention',
      label: '需要处理',
      value: canUseOps.value ? String(attentionCount) : '只读',
      note: canUseOps.value ? '优先处理待审批工作流、失败发布或能力域同步异常。' : '当前角色仅浏览边界说明，不进入技术模式。',
    },
    {
      key: 'workflow',
      label: '工作流待审批',
      value: canUseOps.value ? String(workflowStats.value.pending) : '--',
      note: '流程模板的审批与发布仍然完全留在平台中心。',
    },
    {
      key: 'blocked',
      label: 'tenant 封口接口',
      value: String(tenantBlockedOps.length + plannedCount),
      note: 'tenant 导入导出已经撤下，平台工作台只在技术模式中对治理角色开放。',
    },
  ]
})

const queueItems = computed<QueueItem[]>(() => {
  if (!canUseOps.value) {
    return [{
      id: 'browse-only',
      title: '当前角色仅浏览边界',
      note: '使用平台管理员、配置编辑或配置审核角色登录后，可查看实时指标并进入技术模式。',
      tone: 'neutral',
    }]
  }

  const items: QueueItem[] = []
  if (domainErrors.dict) {
    items.push({ id: 'dict-error', title: '字典中心同步异常', note: domainErrors.dict, tone: 'danger', to: '/platform/config/dicts' })
  }
  if (workflowStats.value.pending > 0) {
    items.push({
      id: 'workflow-pending',
      title: `${workflowStats.value.pending} 套工作流待审批`,
      note: '优先进入工作流中心完成审批，避免阶段治理停留在平台草稿态。',
      tone: 'warn',
      to: '/platform/config/workflows',
    })
  }
  if (workflowStats.value.draft > 0) {
    items.push({
      id: 'workflow-draft',
      title: `${workflowStats.value.draft} 套工作流仍在草稿`,
      note: '确认节点和约束后，可提交审批或继续补齐变更说明。',
      tone: 'warn',
      to: '/platform/config/workflows',
    })
  }
  if (releaseStats.value.failed > 0) {
    items.push({
      id: 'release-failed',
      title: `${releaseStats.value.failed} 条发布失败`,
      note: '进入发布审计中心检查失败任务与错误上下文。',
      tone: 'danger',
      to: '/platform/config/releases',
    })
  }
  if (releaseStats.value.scheduled > 0) {
    items.push({
      id: 'release-scheduled',
      title: `${releaseStats.value.scheduled} 条发布待执行`,
      note: '检查计划执行时间与审批完成状态，避免长时间排队。',
      tone: 'warn',
      to: '/platform/config/releases',
    })
  }
  items.push({
    id: 'import-ready',
    title: '平台导入导出工作台已接线',
    note: '进入技术模式后可执行快照导出、Validate、Commit 与 batch 查询。',
    tone: 'neutral',
  })

  return items.slice(0, 6)
})

const techBoundaryGroups = computed<TechBoundaryGroup[]>(() => [
  {
    title: 'tenant 已封口接口',
    note: '普通租户命中以下接口时统一返回 403 PLATFORM_RULE_GOVERNED。',
    entries: tenantBlockedOps.map(item => `${item.endpoint} · ${item.result}`),
  },
  {
    title: '平台已接入治理接口',
    note: '当前前端已实际接线并可从平台中心进入的治理接口。',
    entries: [
      '/api/platform/config/dicts/procedure-categories',
      '/api/platform/config/dicts/cause-of-action',
      '/api/platform/config/dicts/principal-nature',
      '/api/platform/config/workflows',
      '/api/platform/config/releases',
      '/api/platform/config/audits',
    ],
  },
  {
    title: '平台规则运维接口',
    note: '当前已接入的平台导入导出契约，只在技术模式中显示。',
    entries: [
      '/api/platform/config/rule-ops/export',
      '/api/platform/config/rule-ops/import/validate',
      '/api/platform/config/rule-ops/import/commit',
      '/api/platform/config/rule-ops/import/batches/:id',
    ],
  },
])

onMounted(() => {
  if (canUseOps.value) {
    loadOpsSnapshot()
  }
})
</script>

<template>
  <div class="rule-ops-view">
    <section class="hero-card">
      <div class="hero-copy">
        <span class="hero-kicker">平台规则治理与运维</span>
        <h1>平台字典真源命令台</h1>
        <p>
          tenant 字典页已经收口为只读总览。这里负责承接平台治理、发布审计和后续导入导出运维，不再让普通租户接触
          JSON、confirmToken、UPSERT_SAFE 或核心字典写入口。
        </p>
        <div class="hero-points">
          <span v-for="item in movedCapabilities" :key="item" class="hero-point">{{ item }}</span>
        </div>
      </div>

      <div class="hero-side">
        <div class="role-stack">
          <span class="role-chip">当前角色：{{ roleLabel }}</span>
          <span :class="['role-chip', canUseOps ? 'role-chip--ready' : 'role-chip--locked']">
            {{ canUseOps ? '已进入平台治理视图' : '当前角色仅浏览边界说明' }}
          </span>
          <span class="sync-chip">最后同步：{{ formatDateTime(lastLoadedAt) }}</span>
        </div>

        <div class="hero-actions">
          <button class="action-btn action-btn--primary" type="button" :disabled="loading || !canUseOps" @click="loadOpsSnapshot">
            {{ loading ? '同步中...' : '刷新概览' }}
          </button>
          <button class="action-btn action-btn--secondary" type="button" :disabled="!canUseOps" @click="techMode = !techMode">
            {{ techMode ? '隐藏技术边界' : '显示技术边界' }}
          </button>
        </div>

        <p class="hero-caption">
          按 The Judicial Monolith、No-Line Rule、Surface Hierarchy 和 High-Density Operations 组织为“扫描 -> 过滤 -> 执行”的高密度命令台。
        </p>
      </div>
    </section>

    <section class="kpi-strip">
      <article v-for="card in summaryCards" :key="card.key" class="kpi-card">
        <span class="kpi-label">{{ card.label }}</span>
        <strong class="kpi-value">{{ card.value }}</strong>
        <p class="kpi-note">{{ card.note }}</p>
      </article>
    </section>

    <section class="filter-bar">
      <div class="filter-cluster">
        <label class="filter-field">
          <span>状态</span>
          <select v-model="filters.status">
            <option value="ALL">全部状态</option>
            <option value="ATTENTION">待处理</option>
            <option value="READY">已接入</option>
            <option value="PLANNED">待接线</option>
          </select>
        </label>

        <label class="filter-field filter-field--search">
          <span>关键词</span>
          <input v-model.trim="filters.keyword" type="text" placeholder="搜索能力域、说明或技术边界" />
        </label>
      </div>

      <div class="filter-actions">
        <button class="action-btn action-btn--secondary" type="button" @click="resetFilters">重置</button>
        <span v-if="loadError" class="inline-note inline-note--danger">{{ loadError }}</span>
        <span v-else class="inline-note">
          {{ canUseOps ? 'tenant 侧不再暴露治理台，只保留结果视图。' : '浏览模式下仅展示边界与迁移结果。' }}
        </span>
      </div>
    </section>

    <section class="stage-grid">
      <article class="table-panel">
        <div class="panel-head panel-head--wide">
          <div>
            <span class="panel-kicker">Execution Table</span>
            <h2>平台承接能力清单</h2>
          </div>
          <span class="panel-tag">{{ filteredCapabilityRows.length }} 个能力域</span>
        </div>

        <div class="table-wrap">
          <table class="ops-table">
            <thead>
              <tr>
                <th>能力域</th>
                <th>状态</th>
                <th>当前现状</th>
                <th>边界说明</th>
                <th>动作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in filteredCapabilityRows" :key="row.code">
                <td>
                  <div class="cell-title">{{ row.title }}</div>
                  <div class="cell-meta">{{ row.owner }}</div>
                </td>
                <td>
                  <span :class="statusClass(row.status)">{{ capabilityStatusLabel[row.status] }}</span>
                </td>
                <td>
                  <div class="cell-title cell-title--metric">{{ row.metric }}</div>
                  <p class="cell-copy">{{ row.summary }}</p>
                </td>
                <td>
                  <p class="cell-copy">{{ row.boundary }}</p>
                  <p v-if="row.secondary" class="cell-copy cell-copy--muted">{{ row.secondary }}</p>
                </td>
                <td>
                  <div class="action-stack">
                    <button
                      v-if="row.actionType === 'route'"
                      class="mini-action"
                      type="button"
                      @click="openCenter(row.to)"
                    >{{ row.actionLabel }}</button>
                    <button
                      v-else-if="row.actionType === 'toggle-tech'"
                      class="mini-action mini-action--secondary"
                      type="button"
                      :disabled="!canUseOps"
                      @click="techMode = !techMode"
                    >{{ row.actionLabel }}</button>
                    <span v-else class="cell-meta">平台真源已生效</span>
                  </div>
                </td>
              </tr>
              <tr v-if="!filteredCapabilityRows.length">
                <td colspan="5" class="empty-row">
                  当前筛选下没有能力域。重置筛选后可继续扫描平台承接状态。
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>

      <div class="side-stack">
        <article class="ops-panel">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">Action Queue</span>
              <h2>待处理队列</h2>
            </div>
            <span class="panel-tag">{{ queueItems.length }} 项</span>
          </div>

          <div class="queue-list">
            <button
              v-for="item in queueItems"
              :key="item.id"
              class="queue-item"
              type="button"
              :disabled="!item.to"
              @click="openCenter(item.to)"
            >
              <span :class="queueToneClass(item.tone)"></span>
              <span class="queue-copy">
                <strong>{{ item.title }}</strong>
                <span>{{ item.note }}</span>
              </span>
            </button>
          </div>
        </article>

        <article class="ops-panel">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">Shared Read Surface</span>
              <h2>共享读面与治理范围</h2>
            </div>
            <span class="panel-tag">平台真源</span>
          </div>

          <ul class="bullet-list">
            <li v-for="item in sharedReadSurfaces" :key="item">{{ item }}</li>
          </ul>
        </article>

        <article class="ops-panel">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">Boundary</span>
              <h2>技术边界</h2>
            </div>
            <span class="panel-tag">{{ techMode && canUseOps ? '技术模式' : '默认隐藏' }}</span>
          </div>

          <div v-if="techMode && canUseOps" class="tech-groups">
            <section v-for="group in techBoundaryGroups" :key="group.title" class="tech-group">
              <header>
                <strong>{{ group.title }}</strong>
                <p>{{ group.note }}</p>
              </header>
              <div class="endpoint-grid">
                <span v-for="entry in group.entries" :key="entry" class="endpoint-chip">{{ entry }}</span>
              </div>
            </section>
          </div>
          <div v-else class="business-note">
            默认只展示业务边界和迁移结果。只有平台管理员、配置编辑、配置审核进入技术模式后，才显示 tenant 封口接口、平台治理接口与待补契约信息。
          </div>
        </article>
      </div>
    </section>

    <section v-if="techMode && canUseOps" class="workbench-panel">
      <div class="panel-head panel-head--wide">
        <div>
          <span class="panel-kicker">Rule Ops Workbench</span>
          <h2>导入导出工作台</h2>
        </div>
        <span class="panel-tag">仅技术模式显示</span>
      </div>

      <div class="workbench-grid">
        <article class="workbench-card">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">Export</span>
              <h2>平台治理快照</h2>
            </div>
            <button class="action-btn action-btn--secondary" type="button" :disabled="workbenchLoading" @click="handleExportSnapshot">
              {{ workbenchLoading ? '处理中...' : '导出快照' }}
            </button>
          </div>
          <p class="cell-copy">导出当前平台基础字典与工作流版本快照，可作为技术归档或后续导入源。</p>
          <textarea v-model="exportPayloadText" class="workbench-textarea" readonly placeholder="导出快照会显示在这里"></textarea>
        </article>

        <article class="workbench-card">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">Validate / Commit</span>
              <h2>平台快照导入</h2>
            </div>
            <span class="panel-tag">{{ importMode }}</span>
          </div>
          <p class="cell-copy">当前仅支持 UPSERT_SAFE 模式：基础字典按 code 安全 upsert，工作流按 objectKey + versionNo 安全写入，不做整表替换。</p>
          <textarea v-model="importPayloadText" class="workbench-textarea" placeholder="粘贴平台规则运维 JSON 快照"></textarea>
          <div class="workbench-actions">
            <button class="action-btn action-btn--primary" type="button" :disabled="workbenchLoading" @click="handleValidateImport">Validate</button>
            <button class="action-btn action-btn--secondary" type="button" :disabled="workbenchLoading || !validatedImport?.canCommit" @click="handleCommitImport">Commit</button>
          </div>
          <p v-if="workbenchMessage" class="inline-note inline-note--success">{{ workbenchMessage }}</p>
          <p v-if="workbenchError" class="inline-note inline-note--danger">{{ workbenchError }}</p>
        </article>
      </div>

      <div class="workbench-grid workbench-grid--detail">
        <article class="workbench-card">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">Validated Batch</span>
              <h2>Validate 结果</h2>
            </div>
            <span class="panel-tag">{{ validatedImport?.status || '未生成' }}</span>
          </div>
          <div v-if="validatedImport" class="detail-stack">
            <div class="detail-line"><strong>batchId</strong><span>{{ validatedImport.batchId }}</span></div>
            <div class="detail-line"><strong>confirmToken</strong><span>{{ validatedImport.confirmToken }}</span></div>
            <div class="detail-line"><strong>payloadHash</strong><span>{{ validatedImport.payloadHash }}</span></div>
            <div class="detail-line"><strong>预览</strong><span>{{ summarizePreview(validatedImport.preview) }}</span></div>
            <div v-if="validatedImport.issues.length" class="detail-list detail-list--danger">
              <strong>阻断问题</strong>
              <span v-for="item in validatedImport.issues" :key="item">{{ item }}</span>
            </div>
            <div v-if="validatedImport.warnings.length" class="detail-list">
              <strong>告警</strong>
              <span v-for="item in validatedImport.warnings" :key="item">{{ item }}</span>
            </div>
          </div>
          <p v-else class="business-note">先执行 Validate，系统才会生成 confirmToken、payloadHash 和批次预览。</p>
        </article>

        <article class="workbench-card">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">Batch Query</span>
              <h2>导入批次查询</h2>
            </div>
            <button class="action-btn action-btn--secondary" type="button" :disabled="workbenchLoading" @click="handleLoadBatch">查询批次</button>
          </div>
          <div class="batch-query-row">
            <input v-model.trim="batchLookupId" class="workbench-input" type="text" placeholder="输入 batchId，例如 ROIB-XXXXXXXXXXXX" />
          </div>
          <div v-if="batchDetail" class="detail-stack">
            <div class="detail-line"><strong>状态</strong><span>{{ batchDetail.status }}</span></div>
            <div class="detail-line"><strong>模式</strong><span>{{ batchDetail.mode }}</span></div>
            <div class="detail-line"><strong>预览</strong><span>{{ summarizePreview(batchDetail.preview) }}</span></div>
            <div v-if="batchDetail.result" class="detail-list">
              <strong>提交结果</strong>
              <span v-for="item in summarizeBatchResult(batchDetail.result)" :key="item">{{ item }}</span>
            </div>
            <div v-if="batchDetail.errorMessage" class="detail-list detail-list--danger">
              <strong>错误</strong>
              <span>{{ batchDetail.errorMessage }}</span>
            </div>
          </div>
          <p v-else class="business-note">可用 Validate 生成的 batchId，或查询历史批次状态。</p>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped>
.rule-ops-view {
  --surface: #f9f9ff;
  --surface-low: #f0f3ff;
  --surface-lowest: #ffffff;
  --primary: #0037d0;
  --primary-strong: #1b4dff;
  --text: #111c2d;
  --muted: #586579;
  --ghost: rgba(196, 197, 217, 0.15);
  --danger: #c51d13;
  --warn: #9a6700;
  --radius-1: 4px;
  --radius-2: 6px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px 0 20px;
  color: var(--text);
  background: var(--surface);
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.hero-card,
.kpi-card,
.filter-bar,
.table-panel,
.ops-panel,
.workbench-panel,
.workbench-card {
  border-radius: var(--radius-2);
  background: var(--surface-lowest);
}

.hero-card {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(280px, 0.85fr);
  gap: 16px;
  padding: 18px;
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
}

.hero-kicker,
.panel-kicker,
.panel-tag,
.role-chip,
.sync-chip,
.endpoint-chip,
.status-chip,
.hero-point,
.kpi-label {
  font-family: 'Manrope', 'PingFang SC', sans-serif;
}

.hero-kicker,
.panel-kicker,
.panel-tag,
.role-chip,
.sync-chip {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(0, 55, 208, 0.08);
  color: var(--primary);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.05px;
}

.panel-tag,
.sync-chip {
  background: var(--surface-low);
  color: #22406a;
}

.role-chip--ready {
  background: rgba(0, 55, 208, 0.12);
}

.role-chip--locked {
  background: rgba(88, 101, 121, 0.12);
  color: var(--muted);
}

.hero-copy h1,
.panel-head h2 {
  margin: 10px 0 8px;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.1px;
}

.hero-copy h1 {
  font-size: 34px;
  line-height: 1.08;
}

.hero-copy p,
.hero-caption,
.kpi-note,
.cell-copy,
.business-note,
.queue-copy span,
.tech-group p,
.inline-note {
  margin: 0;
  color: var(--muted);
  line-height: 1.65;
}

.hero-points {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.hero-point {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--surface-low);
  color: #22406a;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.05px;
}

.hero-side {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  background: var(--surface-low);
  padding: 14px;
  border-radius: var(--radius-2);
}

.role-stack,
.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.hero-caption {
  font-size: 13px;
}

.action-btn,
.mini-action {
  height: 32px;
  padding: 0 12px;
  border: none;
  border-radius: var(--radius-1);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.16s ease, opacity 0.16s ease, background 0.16s ease;
}

.action-btn:disabled,
.mini-action:disabled,
.queue-item:disabled {
  cursor: default;
  opacity: 0.55;
}

.action-btn:hover:not(:disabled),
.mini-action:hover:not(:disabled),
.queue-item:hover:not(:disabled) {
  transform: translateY(-1px);
}

.action-btn--primary,
.mini-action {
  background: linear-gradient(135deg, var(--primary), var(--primary-strong));
  color: #ffffff;
}

.action-btn--secondary,
.mini-action--secondary {
  background: var(--surface-lowest);
  color: var(--text);
  box-shadow: inset 0 0 0 1px var(--ghost);
}

.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.kpi-card {
  padding: 14px;
  background: linear-gradient(180deg, var(--surface-lowest), #f7f9ff);
}

.kpi-label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  color: #22406a;
  letter-spacing: 0.05px;
}

.kpi-value {
  display: block;
  margin-top: 10px;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-size: 30px;
  line-height: 1;
  letter-spacing: 0.1px;
}

.kpi-note {
  margin-top: 10px;
  font-size: 13px;
}

.filter-bar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  background: var(--surface-low);
}

.filter-cluster {
  display: grid;
  grid-template-columns: 180px minmax(280px, 1fr);
  gap: 10px;
  flex: 1;
}

.filter-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.filter-field span {
  font-size: 12px;
  font-weight: 700;
  color: #22406a;
}

.filter-field select,
.filter-field input {
  height: 32px;
  border: none;
  border-radius: var(--radius-1);
  background: var(--surface-lowest);
  color: var(--text);
  padding: 0 10px;
  font-size: 14px;
  box-shadow: inset 0 0 0 1px var(--ghost);
}

.filter-field select:focus,
.filter-field input:focus {
  outline: none;
  box-shadow: inset 0 0 0 2px var(--primary);
}

.filter-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.inline-note {
  font-size: 13px;
}

.inline-note--danger {
  color: var(--danger);
}

.stage-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(300px, 0.9fr);
  gap: 12px;
}

.workbench-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
}

.workbench-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.workbench-grid--detail {
  align-items: start;
}

.workbench-card {
  padding: 14px;
  background: linear-gradient(180deg, var(--surface-lowest), #f7f9ff);
}

.workbench-textarea,
.workbench-input {
  width: 100%;
  border: none;
  border-radius: var(--radius-1);
  background: var(--surface-low);
  color: var(--text);
  box-shadow: inset 0 0 0 1px var(--ghost);
}

.workbench-textarea {
  min-height: 220px;
  padding: 10px 12px;
  resize: vertical;
  font: 12px/1.6 'Consolas', 'SFMono-Regular', monospace;
}

.workbench-input {
  height: 32px;
  padding: 0 10px;
  font-size: 14px;
}

.workbench-textarea:focus,
.workbench-input:focus {
  outline: none;
  box-shadow: inset 0 0 0 2px var(--primary);
}

.workbench-actions,
.batch-query-row {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

.detail-stack {
  display: grid;
  gap: 10px;
}

.detail-line,
.detail-list {
  display: grid;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--radius-2);
  background: var(--surface-low);
}

.detail-line strong,
.detail-list strong {
  font-size: 12px;
  color: #22406a;
  letter-spacing: 0.05px;
}

.detail-line span,
.detail-list span {
  font-size: 13px;
  line-height: 1.65;
  color: var(--text);
  word-break: break-all;
}

.detail-list--danger span,
.detail-list--danger strong,
.inline-note--danger {
  color: var(--danger);
}

.inline-note--success {
  color: var(--primary);
}

.table-panel,
.ops-panel {
  padding: 14px;
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.panel-head--wide {
  margin-bottom: 10px;
}

.table-wrap {
  overflow-x: auto;
}

.ops-table {
  width: 100%;
  min-width: 860px;
  border-collapse: separate;
  border-spacing: 0 6px;
}

.ops-table thead th {
  padding: 0 12px 8px;
  text-align: left;
  font-size: 12px;
  color: #22406a;
  letter-spacing: 0.05px;
  font-weight: 700;
}

.ops-table tbody td {
  padding: 12px;
  vertical-align: top;
  background: var(--surface-lowest);
}

.ops-table tbody tr:nth-child(even) td {
  background: #f7f9ff;
}

.ops-table tbody td:first-child {
  border-top-left-radius: var(--radius-2);
  border-bottom-left-radius: var(--radius-2);
}

.ops-table tbody td:last-child {
  border-top-right-radius: var(--radius-2);
  border-bottom-right-radius: var(--radius-2);
}

.cell-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text);
}

.cell-title--metric {
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.1px;
}

.cell-meta {
  display: inline-flex;
  margin-top: 4px;
  font-size: 12px;
  color: var(--muted);
}

.cell-copy {
  margin-top: 6px;
  font-size: 13px;
}

.cell-copy--muted {
  color: #6d7c91;
}

.status-chip {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}

.status-chip--ready {
  background: rgba(0, 55, 208, 0.08);
  color: var(--primary);
}

.status-chip--attention {
  background: rgba(154, 103, 0, 0.12);
  color: var(--warn);
}

.status-chip--planned {
  background: rgba(88, 101, 121, 0.14);
  color: var(--muted);
}

.action-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
}

.empty-row {
  text-align: center;
  color: var(--muted);
}

.side-stack {
  display: grid;
  gap: 12px;
}

.queue-list {
  display: grid;
  gap: 8px;
}

.queue-item {
  display: grid;
  grid-template-columns: 10px minmax(0, 1fr);
  gap: 10px;
  align-items: flex-start;
  width: 100%;
  padding: 12px;
  border: none;
  border-radius: var(--radius-2);
  background: var(--surface-low);
  text-align: left;
}

.queue-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.queue-copy strong {
  font-size: 14px;
  color: var(--text);
}

.queue-dot {
  width: 10px;
  height: 10px;
  margin-top: 4px;
  border-radius: 999px;
  background: #7c8ba1;
}

.queue-dot--warn {
  background: var(--warn);
}

.queue-dot--danger {
  background: var(--danger);
}

.bullet-list {
  margin: 0;
  padding-left: 18px;
  color: var(--text);
  line-height: 1.8;
}

.tech-groups {
  display: grid;
  gap: 10px;
}

.tech-group {
  padding: 12px;
  border-radius: var(--radius-2);
  background: var(--surface-low);
}

.tech-group header {
  display: grid;
  gap: 6px;
  margin-bottom: 10px;
}

.endpoint-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.endpoint-chip {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(17, 28, 45, 0.92);
  color: #f8fafc;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.05px;
}

.business-note {
  padding: 12px;
  border-radius: var(--radius-2);
  background: var(--surface-low);
}

@media (max-width: 1180px) {
  .hero-card,
  .stage-grid,
  .kpi-strip,
  .workbench-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 820px) {
  .filter-bar,
  .filter-actions {
    align-items: stretch;
  }

  .filter-bar,
  .hero-card {
    gap: 10px;
  }

  .filter-bar,
  .hero-card,
  .table-panel,
  .ops-panel {
    padding: 12px;
  }

  .filter-bar,
  .hero-side,
  .hero-actions,
  .filter-actions {
    flex-direction: column;
  }

  .filter-cluster {
    grid-template-columns: 1fr;
  }

  .hero-copy h1 {
    font-size: 28px;
  }
}
</style>
