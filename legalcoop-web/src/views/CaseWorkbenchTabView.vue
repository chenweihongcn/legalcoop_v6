<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { caseApi } from '../api/cases'
import { fundApi, type FundSummary } from '../api/funds'
import { caseSubjectApi } from '../api/subjects'
import { taskApi, type TaskListItem } from '../api/tasks'
import type { CaseBattleCenterDTO, CaseBattleCenterMemberDTO, CaseDetailDTO } from '../types/cases'
import type { CaseSubjectRelation } from '../types/subjects'
import { extractApiError } from '../composables/useApiError'
import {
  getCourtLabel,
  inferCaseBusinessDomain,
  resolveCaseAmountLabel,
  resolveCaseCategoryDisplay,
  resolveWorkbenchProgressMilestones,
  sanitizeCaseDisplayName,
  usesGenericCaseSemantics,
} from '../utils/case-display-semantics'
import '../styles/workbench-ledger.css'
import WorkbenchAnchorNav from '../components/case/workbench/WorkbenchAnchorNav.vue'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import WorkbenchStickyHeader from '../components/case/workbench/WorkbenchStickyHeader.vue'
import WorkbenchBaseInfoSection from '../components/case/workbench/WorkbenchBaseInfoSection.vue'
import WorkbenchPartySection from '../components/case/workbench/WorkbenchPartySection.vue'
import WorkbenchExecutionDocsSection from '../components/case/workbench/WorkbenchExecutionDocsSection.vue'
import WorkbenchAssetClueSection from '../components/case/workbench/WorkbenchAssetClueSection.vue'
import WorkbenchMeasuresSection from '../components/case/workbench/WorkbenchMeasuresSection.vue'
import WorkbenchDisposalSection from '../components/case/workbench/WorkbenchDisposalSection.vue'
import WorkbenchPunishmentSection from '../components/case/workbench/WorkbenchPunishmentSection.vue'
import WorkbenchReliefSection from '../components/case/workbench/WorkbenchReliefSection.vue'
import WorkbenchFundsSection from '../components/case/workbench/WorkbenchFundsSection.vue'
import WorkbenchTasksSection from '../components/case/workbench/WorkbenchTasksSection.vue'
import WorkbenchMaterialsSection from '../components/case/workbench/WorkbenchMaterialsSection.vue'
import WorkbenchActivitySection from '../components/case/workbench/WorkbenchActivitySection.vue'
import { resolveCaseAmountSummary } from '../utils/case-amount-summary'
import {
  caseStageLabel,
  caseStatusLabel,
  dash,
  formatDate,
  formatShortMoney,
  parseObjectLike,
  riskLabel,
  riskTone,
  toNumber,
  type WorkbenchAnchorSection,
} from '../components/case/workbench/workbenchShared'

const props = defineProps<{
  caseId: string
  embedded?: boolean
}>()
const emit = defineEmits<{
  (e: 'navigate', tab: string): void
  (e: 'refresh-detail'): void
  (e: 'kpi-loaded', kpi: Record<string, any>): void
}>()

type ApprovalItem = {
  approvalId: string
  title: string
  actionLabel: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  updatedAt: string
}

const sections: WorkbenchAnchorSection[] = [
  { id: 'wb-base-info', numberLabel: '一、', label: '案件基础信息', icon: 'ℹ' },
  { id: 'wb-party-info', numberLabel: '二、', label: '当事人与关联主体信息', icon: '👥' },
  { id: 'wb-execution-docs', numberLabel: '三、', label: '执行依据文书', icon: '📄' },
  { id: 'wb-asset-clue', numberLabel: '四、', label: '财产线索与查控结果', icon: '🔎' },
  { id: 'wb-measures', numberLabel: '五、', label: '查封冻结强制措施', icon: '🔒' },
  { id: 'wb-disposal', numberLabel: '六、', label: '财产评估与处置进度', icon: '🏷' },
  { id: 'wb-punishment', numberLabel: '七、', label: '被执行人惩戒措施', icon: '⛔' },
  { id: 'wb-relief', numberLabel: '八、', label: '执行异议与权利救济', icon: '⚖' },
  { id: 'wb-funds', numberLabel: '九、', label: '标的与回款摘要', icon: '💴' },
  { id: 'wb-tasks', numberLabel: '十、', label: '案件节点与待办任务', icon: '🗓' },
  { id: 'wb-materials', numberLabel: '十一、', label: '文书与卷宗归档', icon: '🗂' },
  { id: 'wb-activity', numberLabel: '十二、', label: '沟通与跟进记录', icon: '☎' },
]

const loading = ref(false)
const error = ref('')
const detail = ref<CaseDetailDTO | null>(null)
const battleCenter = ref<CaseBattleCenterDTO | null>(null)
const fundSummary = ref<FundSummary | null>(null)
const subjects = ref<CaseSubjectRelation[]>([])
const approvals = ref<ApprovalItem[]>([])
const taskSnapshot = ref<TaskListItem[]>([])
const currentSectionId = ref(sections[0]?.id || '')

let observer: IntersectionObserver | null = null

const kpi = computed<CaseBattleCenterDTO['kpi']>(() => battleCenter.value?.kpi || {
  respondentsCount: 0,
  assetClueCount: 0,
  evidenceCount: 0,
  todayEvents: 0,
  openTasks: 0,
  overdueTasks: 0,
})
const pendingApprovals = computed(() => approvals.value.filter((item) => item.status === 'PENDING'))
const teamMembers = computed<CaseBattleCenterMemberDTO[]>(() => Array.isArray(battleCenter.value?.teamMembers) ? battleCenter.value.teamMembers : [])
const openTaskCount = computed(() => taskSnapshot.value.filter((item) => !['COMPLETED', 'DONE', 'CLOSED', 'CANCELLED'].includes(String(item.status || '').toUpperCase())).length)
const overdueTaskCount = computed(() => taskSnapshot.value.filter((item) => {
  const status = String(item.status || '').toUpperCase()
  if (status === 'OVERDUE') return true
  if (!item.dueAt) return false
  return new Date(item.dueAt).getTime() < Date.now() && !['COMPLETED', 'DONE', 'CLOSED', 'CANCELLED'].includes(status)
}).length)
const caseAmountSummary = computed(() => resolveCaseAmountSummary(detail.value))
const workbenchStageData = computed(() => parseObjectLike(detail.value?.stageData))
const presentationContext = computed(() => ({
  stageData: detail.value?.stageData ?? workbenchStageData.value,
  caseCategory: detail.value?.caseCategory || workbenchStageData.value.caseCategory,
  caseType: detail.value?.caseType,
  mainStatusCode: detail.value?.mainStatusCode,
  stageCode: detail.value?.stageCode,
}))
const useGenericDocumentSemantics = computed(() => usesGenericCaseSemantics(presentationContext.value))
const businessDomain = computed(() => inferCaseBusinessDomain({
  caseCategory: presentationContext.value.caseCategory,
  caseType: presentationContext.value.caseType,
  mainStatusCode: presentationContext.value.mainStatusCode,
  stageCode: presentationContext.value.stageCode,
}))
const displaySections = computed<WorkbenchAnchorSection[]>(() => {
  if (!useGenericDocumentSemantics.value) return sections
  const genericLabels: Record<string, string> = {
    'wb-execution-docs': '关联文书与程序材料',
    'wb-asset-clue': '财产线索与初步核查',
    'wb-measures': '财产保全与控制措施',
    'wb-disposal': '财产评估与处置准备',
    'wb-punishment': '风险提示与行为限制',
    'wb-relief': '程序异议与权利救济',
    'wb-funds': '标的与回款摘要',
    'wb-materials': '文书材料与归档准备',
    'wb-activity': '沟通与跟进记录',
  }
  return sections.map((section) => {
    const nextLabel = genericLabels[section.id]
    return nextLabel ? { ...section, label: nextLabel } : section
  })
})

const pageTitle = computed(() => sanitizeCaseDisplayName(detail.value?.caseName) || '未命名案件')
const caseCategoryLabel = computed(() => {
  const stageData = parseObjectLike(detail.value?.stageData)
  return resolveCaseCategoryDisplay({
    caseCategory: detail.value?.caseCategory,
    caseType: detail.value?.caseType,
    workflowType: stageData.caseCategory,
    procedureType: stageData.procedureType,
    legacyType: stageData.legacyType,
  }) || '未识别案件类别'
})

const subtitle = computed(() => [
  dash(detail.value?.caseNo, '案号待补录'),
  caseCategoryLabel.value,
  dash(detail.value?.filingCourt, `${getCourtLabel(businessDomain.value)}待补录`),
].join(' · '))

const headerMetaItems = computed(() => [
  dash(detail.value?.caseNo, '案号待补录'),
  caseCategoryLabel.value,
  dash(detail.value?.filingCourt, `${getCourtLabel(businessDomain.value)}待补录`),
].filter(Boolean))

const totalAmountLabel = computed(() => useGenericDocumentSemantics.value
  ? resolveCaseAmountLabel(presentationContext.value)
  : '标的总额')

const receivedLabel = computed(() => useGenericDocumentSemantics.value ? '已收款' : '已回款')

const executionTotalAmount = computed(() => {
  const summaryTotal = toNumber((fundSummary.value as any)?.executionTotalAmount ?? (fundSummary.value as any)?.principalAmount)
  return summaryTotal > 0 ? summaryTotal : toNumber(caseAmountSummary.value.executionTotalAmount)
})

const totalReceived = computed(() => Math.max(0, toNumber(fundSummary.value?.totalReceived)))
const totalAllocated = computed(() => Math.max(0, toNumber(fundSummary.value?.totalAllocated)))
const unallocatedAmount = computed(() => Math.max(totalReceived.value - totalAllocated.value, 0))
const recoveryRate = computed(() => {
  const backendRate = Number((fundSummary.value as any)?.recoveryRate)
  if (Number.isFinite(backendRate)) {
    return Math.max(0, Math.min(Math.round(backendRate * 10) / 10, 100))
  }
  return executionTotalAmount.value > 0
    ? Math.min(Math.round(totalReceived.value / executionTotalAmount.value * 1000) / 10, 100)
    : 0
})

const headerMetrics = computed(() => [
  {
    label: totalAmountLabel.value,
    value: formatShortMoney(executionTotalAmount.value),
    tone: 'primary' as const,
  },
  {
    label: receivedLabel.value,
    value: formatShortMoney(totalReceived.value),
    tone: totalReceived.value > 0 ? 'success' as const : 'gray' as const,
  },
  {
    label: '待分配',
    value: formatShortMoney(unallocatedAmount.value),
    tone: unallocatedAmount.value > 0 ? 'warning' as const : 'gray' as const,
  },
  {
    label: '回款率',
    value: `${recoveryRate.value}%`,
    tone: recoveryRate.value > 0 ? 'info' as const : 'gray' as const,
  },
])

const headerBadges = computed(() => {
  const items: Array<{ label: string; tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'gray' }> = [
    { label: caseStatusLabel(detail.value), tone: 'info' },
    { label: caseStageLabel(detail.value), tone: 'primary' },
    { label: riskLabel(detail.value?.riskLevel), tone: riskTone(detail.value?.riskLevel) },
  ]
  if (pendingApprovals.value.length > 0) items.push({ label: `${pendingApprovals.value.length} 条审批待处理`, tone: 'warning' })
  const seen = new Set<string>()
  return items.filter((item) => {
    const label = String(item.label || '').trim()
    if (!label || seen.has(label)) return false
    seen.add(label)
    return true
  })
})

function progressValue(input: CaseDetailDTO | null): number {
  const code = String(input?.mainStatusCode || input?.stageCode || '').toUpperCase()
  if (!code) return 12
  if (/ARCHIVE|CLOSE|FINISH|SEALED/.test(code)) return 100
  if (/FUND|ALLOC|PAYMENT|RETURN/.test(code)) return 82
  if (/DISPOS|AUCTION|SALE|EXECUT/.test(code)) return 64
  if (/PROPERTY|CLUE|CONTROL|MEASURE/.test(code)) return 46
  if (/REVIEW|PRE|FILING|ACCEPT|INTAKE/.test(code)) return 24
  return 36
}

const dashboardMetrics = computed(() => [
  {
    key: 'clues',
    label: '财产线索总数',
    value: `${toNumber(kpi.value.assetClueCount)} 条`,
    note: `${subjects.value.length} 位主体已纳入案件链路`,
    tone: toNumber(kpi.value.assetClueCount) > 0 ? 'info' as const : 'gray' as const,
  },
  {
    key: 'tasks',
    label: '待办任务',
    value: `${openTaskCount.value} 项`,
    note: overdueTaskCount.value > 0 ? `其中 ${overdueTaskCount.value} 项已逾期` : '当前无逾期任务',
    tone: openTaskCount.value > 0 ? 'warning' as const : 'gray' as const,
  },
  {
    key: 'approvals',
    label: '审批 / 协同',
    value: `${pendingApprovals.value.length} 条`,
    note: pendingApprovals.value.length > 0 ? '需优先清理待审批动作' : '当前无审批阻塞',
    tone: pendingApprovals.value.length > 0 ? 'warning' as const : 'gray' as const,
  },
  {
    key: 'materials',
    label: '证据与材料',
    value: `${toNumber(kpi.value.evidenceCount)} 份`,
    note: toNumber(kpi.value.evidenceCount) > 0 ? '已形成基础材料记录' : '材料仍待补齐',
    tone: toNumber(kpi.value.evidenceCount) > 0 ? 'success' as const : 'gray' as const,
  },
  {
    key: 'days',
    label: '在办天数',
    value: `${Math.max(1, Math.ceil((Date.now() - new Date(detail.value?.intakeDate || detail.value?.createdAt || Date.now()).getTime()) / 86400000))} 天`,
    note: `最近更新 ${formatDate(detail.value?.updatedAt)}`,
    tone: 'info' as const,
  },
])

const dashboardProgress = computed(() => ({
  value: progressValue(detail.value),
  stageLabel: caseStageLabel(detail.value),
  note: `整体完成度 ${progressValue(detail.value)}%`,
  milestones: resolveWorkbenchProgressMilestones(presentationContext.value),
}))

function goTab(tab: string) {
  emit('navigate', tab)
}

function handlePrint() {
  window.print()
}

function scrollToSection(id: string) {
  currentSectionId.value = id
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

async function observeSections() {
  await nextTick()
  observer?.disconnect()
  observer = new IntersectionObserver((entries) => {
    const visible = entries
      .filter((entry) => entry.isIntersecting)
      .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top)
    if (visible[0]?.target?.id) currentSectionId.value = visible[0].target.id
  }, {
    root: null,
    rootMargin: '-140px 0px -60% 0px',
    threshold: [0.15, 0.4, 0.7],
  })
  for (const section of sections) {
    const element = document.getElementById(section.id)
    if (element) observer.observe(element)
  }
}

async function fetchData() {
  loading.value = true
  error.value = ''
  try {
    const [center, approvalList, caseDetail, caseSubjects, summary, taskList] = await Promise.all([
      caseApi.getBattleCenter(props.caseId).catch(() => null),
      caseApi.getCaseApprovals(props.caseId).catch(() => []),
      caseApi.getCaseDetail(props.caseId).catch(() => null),
      caseSubjectApi.list(props.caseId).catch(() => []),
      fundApi.summary(props.caseId).catch(() => null),
      taskApi.list(props.caseId).catch(() => []),
    ])
    battleCenter.value = center
    approvals.value = approvalList as ApprovalItem[]
    detail.value = caseDetail
    subjects.value = caseSubjects
    fundSummary.value = summary
    taskSnapshot.value = taskList
    emit('kpi-loaded', center?.kpi || {})
    await observeSections()
  } catch (err: unknown) {
    error.value = extractApiError(err).message || '加载案件详情失败'
  } finally {
    loading.value = false
  }
}

watch(() => props.caseId, fetchData)
onMounted(fetchData)
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <section class="wb-page theme-ops-density theme-workbench-ledger" :class="{ 'wb-page--embedded': props.embedded }">
    <div v-if="loading" class="wb-state wb-print-surface">加载案件详情中…</div>
    <div v-else-if="error" class="wb-state wb-state--error wb-print-surface">{{ error }}</div>
    <template v-else>
      <WorkbenchStickyHeader
        v-if="!props.embedded"
        :title="pageTitle"
        :subtitle="subtitle"
        :meta-items="headerMetaItems"
        :badges="headerBadges"
        :metrics="headerMetrics"
      >
        <template #actions>
          <WorkbenchActionButton class="wb-toolbar-btn" label="打印卷宗" variant="ghost" @click="handlePrint" />
          <WorkbenchActionButton class="wb-toolbar-btn" label="查看材料" variant="ghost" @click="goTab('files')" />
          <WorkbenchActionButton class="wb-toolbar-btn" label="关系图谱" variant="ghost" @click="goTab('graph')" />
          <WorkbenchActionButton class="wb-toolbar-btn" label="财产推进" @click="goTab('property')" />
        </template>
      </WorkbenchStickyHeader>

      <WorkbenchDashboardStrip v-if="!props.embedded" :metrics="dashboardMetrics" :progress="dashboardProgress" />

      <div class="wb-shell">
        <main class="wb-main">
          <WorkbenchBaseInfoSection :detail="detail" :fund-summary="fundSummary" :subjects="subjects" :team-members="teamMembers" @navigate="goTab" />
          <WorkbenchPartySection :detail="detail" :subjects="subjects" @navigate="goTab" />
          <WorkbenchExecutionDocsSection :case-id="props.caseId" :detail="detail" @navigate="goTab" />
          <WorkbenchAssetClueSection :case-id="props.caseId" :detail="detail" @navigate="goTab" />
          <WorkbenchMeasuresSection :case-id="props.caseId" :detail="detail" @navigate="goTab" />
          <WorkbenchDisposalSection :case-id="props.caseId" :detail="detail" @navigate="goTab" />
          <WorkbenchPunishmentSection :case-id="props.caseId" :detail="detail" @navigate="goTab" />
          <WorkbenchReliefSection :case-id="props.caseId" :detail="detail" @navigate="goTab" />
          <WorkbenchFundsSection :case-id="props.caseId" :detail="detail" @navigate="goTab" />
          <WorkbenchTasksSection :case-id="props.caseId" :approvals="approvals" @navigate="goTab" />
          <WorkbenchMaterialsSection :case-id="props.caseId" :detail="detail" :evidence-count="toNumber(kpi.evidenceCount)" @navigate="goTab" />
          <WorkbenchActivitySection :case-id="props.caseId" :detail="detail" @navigate="goTab" />
        </main>

        <WorkbenchAnchorNav :sections="displaySections" :current-section-id="currentSectionId" @select="scrollToSection" />
      </div>
    </template>
  </section>
</template>

<style scoped>
.wb-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--wb-surface, #f9fafb);
  color: var(--wb-text-body, #344054);
}

.wb-page--embedded {
  gap: 0;
  background: transparent;
}

.wb-shell {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.wb-main {
  min-width: 0;
}

.wb-state {
  padding: 18px 20px;
  border-radius: 8px;
  background: var(--wb-content-surface, #ffffff);
  box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04));
  font-size: 14px;
  color: var(--wb-text-muted, #667085);
}

.wb-state--error {
  color: var(--wb-danger, #de350b);
}

.wb-toolbar-btn {
  flex: none;
}

@media (max-width: 1200px) {
  .wb-shell {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 900px) {
  .wb-toolbar-btn {
    width: 100%;
  }
}
</style>