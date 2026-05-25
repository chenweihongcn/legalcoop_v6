<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import type { ComponentPublicInstance, VNodeRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { extractApiError } from '../composables/useApiError'
import { useLawyerOptions } from '../composables/useLawyerOptions'
import { caseApi } from '../api/cases'
import { dictApi } from '../api/dictionary'
import { permApi, type CaseMemberDTO } from '../api/permission'
import { getMainStatusLabel, toCaseHandlingStatus } from '../config/caseStageStatus'
import { BUSINESS_STAGE_OPTIONS, resolveBusinessStageCodeForDetail } from '../config/caseBusinessStage'
import type { CaseDetailDTO } from '../types/cases'
import {
  buildCaseDisplayName,
  getCourtLabel,
  getDocFieldLabels,
  inferCaseBusinessDomain,
  isCauseCode,
  normalizeCaseCategoryCode,
  RELATION_SOURCE_OPTIONS,
  resolveCaseCategoryDisplay,
  resolveCurrentProcedureDisplayLabel,
  resolveRelationSourceDisplay,
} from '../utils/case-display-semantics'
import { resolveCaseAmountSummary } from '../utils/case-amount-summary'
import { deriveCaseTeamAssignments, normalizeCaseTeamUserIds, syncCaseTeamAssignments } from '../utils/case-team-members'
import { useAuthStore } from '../stores/auth'
import apiClient from '../api/client'
import LawyerSelector from '../components/LawyerSelector.vue'
import BusinessBackButton from '../components/common/BusinessBackButton.vue'
import GraphTabView from './GraphTabView.vue'
import PropertyPanoramaView from './PropertyPanoramaView.vue'
import EvidenceTabView from './EvidenceTabView.vue'
import DocumentTabView from './DocumentTabView.vue'
import TimelineTabView from './TimelineTabView.vue'
import TaskAlertTabView from './TaskAlertTabView.vue'
import AuditTabView from './AuditTabView.vue'
import FundTabView from './FundTabView.vue'
import ArchiveTabView from './ArchiveTabView.vue'
import CollaborationTabView from './CollaborationTabView.vue'
import ScheduleTabView from './ScheduleTabView.vue'
import CaseDetailIATabView from './CaseDetailIATabView.vue'
import StatementWorkbenchView from './StatementWorkbenchView.vue'
import ChangelogTabView from './ChangelogTabView.vue'
import InterestCalcView from './InterestCalcView.vue'
import ProceedingListPanel from '../components/case/ProceedingListPanel.vue'
import InvestigationBranchPanel from '../components/case/InvestigationBranchPanel.vue'
import CaseRelationsPanel from '../components/case/CaseRelationsPanel.vue'
import FundSummaryBar from '../components/FundSummaryBar.vue'
import { investigationBranchApi } from '../api/cases'
import { proceedingApi } from '../api/proceedings'

const route = useRoute()
const router = useRouter()
const caseId = computed(() => route.params.caseId as string)

const detail = ref<CaseDetailDTO | null>(null)
const loading = ref(false)
const error = ref('')
const activeTab = ref('workbench')
const CASE_FUNDS_TAB = 'funds'
const LEGACY_INTEREST_TAB = 'interest'
const DEFAULT_FUNDS_SUB_VIEW = 'overview'
const LEGACY_INTEREST_SUB_VIEW = 'calculator'
const FUND_SUB_VIEWS = new Set([
  'overview',
  'receipts',
  'expenses',
  'allocations',
  'claims',
  'interest',
  'calcRuns',
  'delayInterest',
  'flow',
  'settlement',
  'calculator',
])
const auth = useAuthStore()
const canManageCaseGovernance = computed(() => auth.canManageBusinessGovernance)
const railCollapsed = ref(false)
const { lawyerOptions, lawyerOptionsLoading, lawyerOptionsError, fetchLawyerOptions } = useLawyerOptions()

// ── Lifecycle ──
const LIFECYCLE_STAGES = ['STARTING', 'PROCESSING', 'PAUSED', 'HANDLING_TERMINATED', 'COMPLETED', 'ARCHIVED'] as const
const LIFECYCLE_LABELS: Record<string, string> = {
  STARTING: '启动中',
  PROCESSING: '办理中',
  STALLED: '停滞中',
  PAUSED: '暂停办理',
  HANDLING_TERMINATED: '终止办理',
  COMPLETED: '已办结',
  ARCHIVED: '已归档',
}

const currentLifecycle = computed(() => {
  const d = detail.value
  if (!d) return 'PROCESSING'
  const lifecycle = String(d.lifecycleStatus || '').trim().toUpperCase()
  if (LIFECYCLE_STAGES.includes(lifecycle as any)) return lifecycle
  const handling = toCaseHandlingStatus(d.stageCode, d.status, d.mainStatusCode, d.lifecycleStatus)
  return LIFECYCLE_STAGES.includes(handling as any) ? handling : 'PROCESSING'
})

const currentObjectiveStageCode = computed(() => detail.value ? resolveBusinessStageCodeForDetail(detail.value) : 'FIRST_ENFORCEMENT')
const currentLifecycleLabel = computed(() => LIFECYCLE_LABELS[currentLifecycle.value] || currentLifecycle.value)
const currentObjectiveStageLabel = computed(() => resolveCurrentProcedureDisplayLabel(detail.value) || getMainStatusLabel(currentObjectiveStageCode.value) || currentObjectiveStageCode.value)
type PreferredProceedingBranchKind = 'execution' | 'litigation' | 'arbitration' | 'nonlit' | ''
const preferredProceedingBranchKind = computed<PreferredProceedingBranchKind>(() => {
  const currentDetail = detail.value
  if (!currentDetail) return ''

  const domain = inferCaseBusinessDomain({
    caseCategory: currentDetail.caseCategory,
    caseType: currentDetail.caseType,
    mainStatusCode: currentDetail.mainStatusCode,
    stageCode: currentDetail.stageCode,
  })

  if (domain === 'litigation' || domain === 'arbitration' || domain === 'nonlit') {
    return domain
  }

  const hasExecutionSignals = Boolean(
    currentDetail.executionBasisNo
    || currentDetail.creditorDocType
    || currentDetail.executionProgressStatusCode
    || currentDetail.executionCloseTypeCode
    || currentDetail.terminationReasonCode
    || currentDetail.isRecoverable
    || /(EXEC|ENFORCEMENT)/.test(normalizeText(currentDetail.mainStatusCode).toUpperCase())
    || /(EXEC|ENFORCEMENT)/.test(normalizeText(currentDetail.stageCode).toUpperCase()),
  )

  return domain === 'execution' || hasExecutionSignals ? 'execution' : ''
})

const canTransition = computed(() => canManageCaseGovernance.value)
const availableTransitions = computed(() => LIFECYCLE_STAGES.filter(s => s !== currentLifecycle.value))

// ── Transition modal ──
interface TransitionRecord { id: string; fromStatus: string; toStatus: string; reason: string | null; operatorName: string; createdAt: string; isRollback?: boolean }
const transitionHistory = ref<TransitionRecord[]>([])
const showTransitionModal = ref(false)
const transitionTarget = ref('')
const transitionReason = ref('')
const transitionSaving = ref(false)
const transitionError = ref('')

function openTransitionModal(target: string) {
  transitionTarget.value = target
  transitionReason.value = ''
  transitionError.value = ''
  showTransitionModal.value = true
}

const needsReason = computed(() => {
  const fromIdx = LIFECYCLE_STAGES.indexOf(currentLifecycle.value as any)
  const toIdx = LIFECYCLE_STAGES.indexOf(transitionTarget.value as any)
  return fromIdx >= 0 && toIdx >= 0 && toIdx < fromIdx
})

function mapTransitionError(raw: string): string {
  if (!raw) return '状态流转失败，请稍后重试'
  if (raw.includes('toStatus is required') || raw.includes('请选择目标状态')) return '请选择目标状态'
  if (raw.includes('INVALID_STATUS') || raw.includes('目标状态无效')) return '目标状态无效'
  if (raw.includes('SELF_TRANSITION_NOT_ALLOWED')) return '目标状态与当前状态一致'
  if (raw.includes('TRANSITION_DENIED') || raw.includes('不允许')) return '当前状态不允许流转到目标状态'
  if (raw.includes('AUDIT_REASON_REQUIRED')) return '回退流转必须填写原因'
  if (raw.includes('INSUFFICIENT_PRIVILEGE')) return '当前流转需要更高权限'
  if (raw.includes('reason') || raw.includes('原因')) return '请填写流转原因'
  if (raw.includes('无权限') || raw.includes('FORBIDDEN')) return '无权限执行此操作，需要团队主管或管理员角色'
  return '状态流转失败，请稍后重试'
}

async function submitTransition() {
  if (needsReason.value && !transitionReason.value.trim()) {
    transitionError.value = '请填写流转原因'
    return
  }
  transitionSaving.value = true
  transitionError.value = ''
  try {
    await apiClient.post(`/api/tenant/cases/${caseId.value}/lifecycle-transition`, {
      toStatus: transitionTarget.value,
      reason: transitionReason.value || undefined,
    })
    showTransitionModal.value = false
    await fetchDetail()
    await fetchTransitionHistory()
  } catch (e: unknown) {
    transitionError.value = mapTransitionError((e as any)?.response?.data?.message || '')
  } finally { transitionSaving.value = false }
}

async function fetchTransitionHistory() {
  try {
    const res = await apiClient.get(`/api/tenant/cases/${caseId.value}/lifecycle-transitions`)
    transitionHistory.value = res.data?.items || []
  } catch { transitionHistory.value = [] }
}

// ── Tabs ──
const tabs = [
  { key: 'workbench', label: '案件详情', icon: 'command' },
  { key: 'proceedings', label: '程序分支', icon: 'proceedings' },
  { key: 'graph', label: '案件关系', icon: 'graph' },
  { key: 'relations', label: '关联案件', icon: 'relations' },
  { key: 'property', label: '财产全景', icon: 'property' },
  { key: 'evidence', label: '证据中心', icon: 'evidence' },
  { key: 'statements', label: '资金流水', icon: 'statements' },
  { key: 'timeline', label: '时间线', icon: 'timeline' },
  { key: 'tasks', label: '任务/预警', icon: 'tasks' },
  { key: CASE_FUNDS_TAB, label: '标的与回款管理', icon: 'funds' },
  { key: 'investigation', label: '调查看板', icon: 'investigation' },
  { key: 'files', label: '文件/卷宗', icon: 'files' },
  { key: 'audit', label: '审计', icon: 'audit' },
  { key: 'archive', label: '归档/复盘', icon: 'archive' },
  { key: 'collaboration', label: '协作与对接', icon: 'collab' },
  { key: 'schedule', label: '日程/计划', icon: 'schedule' },
  { key: 'changelog', label: '变更记录', icon: 'changelog' },
]

const activeTabs = ['workbench', 'graph', 'relations', 'property', 'evidence', 'statements', 'files', 'timeline', 'tasks', CASE_FUNDS_TAB, 'proceedings', 'investigation', 'audit', 'archive', 'collaboration', 'schedule', 'changelog']

const TAB_ICONS: Record<string, string> = {
  command: '⬡', graph: '⬢', property: '◆', evidence: '▣', statements: '▤',
  timeline: '▥', tasks: '▧', funds: '▦', interest: '▲', proceedings: '⊞',
  investigation: '◇', relations: '◫', files: '▨', audit: '▩', archive: '▪', collab: '▫', schedule: '▬', changelog: '△',
}

const fundSubView = ref('')
const tabBadges = ref<Record<string, number>>({})
const selectedProceedingId = ref('')
const selectedProceedingTitle = ref('')
const selectedProceedingContextKey = ref('')
const pendingFocusClueId = ref('')

function resolveFundSubView(view: unknown) {
  if (typeof view !== 'string') return ''
  return FUND_SUB_VIEWS.has(view) ? view : ''
}

function resolveProceedingContextId(value: unknown) {
  if (Array.isArray(value)) return String(value[0] || '').trim()
  return String(value || '').trim()
}

function setSelectedProceedingContext(proceedingId: unknown, title = '') {
  const normalizedId = resolveProceedingContextId(proceedingId)
  const preservedTitle = normalizedId && normalizedId === selectedProceedingId.value ? selectedProceedingTitle.value : ''
  const nextTitle = title || preservedTitle
  selectedProceedingId.value = normalizedId
  selectedProceedingTitle.value = nextTitle
  selectedProceedingContextKey.value = normalizedId && nextTitle ? `${caseId.value}:${normalizedId}` : ''
}

function resolveDetailTabState(rawTab: unknown, rawView: unknown) {
  let tab = Array.isArray(rawTab) ? rawTab[0] : rawTab
  let view = resolveFundSubView(Array.isArray(rawView) ? rawView[0] : rawView)

  if (tab === 'assets' || tab === 'clues') tab = 'property'
  if (tab === LEGACY_INTEREST_TAB) {
    tab = CASE_FUNDS_TAB
    view = view || LEGACY_INTEREST_SUB_VIEW
  }
  if (tab === CASE_FUNDS_TAB) {
    return {
      tab,
      subView: view || DEFAULT_FUNDS_SUB_VIEW,
    }
  }
  return {
    tab: typeof tab === 'string' ? tab : '',
    subView: '',
  }
}

function replaceTabQuery(tab: string, subView = '', proceedingId = selectedProceedingId.value) {
  const nextQuery: Record<string, any> = { ...route.query, tab }
  if (tab === CASE_FUNDS_TAB) {
    nextQuery.view = subView || DEFAULT_FUNDS_SUB_VIEW
  } else {
    delete nextQuery.view
  }
  const normalizedProceedingId = resolveProceedingContextId(proceedingId)
  if (normalizedProceedingId) {
    nextQuery.proceedingId = normalizedProceedingId
  } else {
    delete nextQuery.proceedingId
  }
  return router.replace({ query: nextQuery })
}

const fundSummaryRefreshNonce = ref(0)

async function fetchInvestigationCount() {
  try {
    const data = await investigationBranchApi.list(caseId.value)
    tabBadges.value = { ...tabBadges.value, investigation: data.summary.total }
  } catch { /* non-critical */ }
}

function onKpiLoaded(kpi: Record<string, any>) {
  tabBadges.value = {
    ...tabBadges.value,
    tasks: Number(kpi.openTasks || 0),
    evidence: Number(kpi.evidenceCount || 0),
  }
}

function onProceedingSelect(proc: { id: string; title?: string | null; proceedingNo?: string | null }) {
  setSelectedProceedingContext(proc.id, proc.title || proc.proceedingNo || proc.id.slice(0, 8))
  if (resolveProceedingContextId(route.query.proceedingId) !== selectedProceedingId.value) {
    replaceTabQuery(activeTab.value, activeTab.value === CASE_FUNDS_TAB ? fundSubView.value : '', selectedProceedingId.value)
  }
}

function setActiveTab(tab: string, subView?: string) {
  if (tab === 'assets' || tab === 'clues') tab = 'property'
  const hasExplicitProceedingContext = tab === 'proceedings' && !!resolveProceedingContextId(subView)
  if (tab === 'proceedings') {
    const nextProceedingId = resolveProceedingContextId(subView)
    if (nextProceedingId) setSelectedProceedingContext(nextProceedingId)
    subView = ''
  }
  if (tab === LEGACY_INTEREST_TAB) {
    const nextProceedingId = resolveProceedingContextId(subView)
    if (nextProceedingId) setSelectedProceedingContext(nextProceedingId)
    tab = CASE_FUNDS_TAB
    subView = LEGACY_INTEREST_SUB_VIEW
  }
  if (!activeTabs.includes(tab)) return
  if (tab === CASE_FUNDS_TAB) {
    const normalizedSubView = resolveFundSubView(subView) || fundSubView.value || DEFAULT_FUNDS_SUB_VIEW
    fundSubView.value = normalizedSubView
  }
  // 从调查看板跳转到线索调查时，强制切换到 property 的 investigation 子tab
  if (tab === 'property' && subView?.startsWith('clue:')) {
    pendingFocusClueId.value = subView.slice(5)
  }
  if (activeTab.value === tab && !subView && !hasExplicitProceedingContext) return
  activeTab.value = tab
  replaceTabQuery(tab, tab === CASE_FUNDS_TAB ? fundSubView.value : '')
}

function syncTabFromQuery() {
  const currentTab = Array.isArray(route.query.tab) ? route.query.tab[0] : route.query.tab
  const currentView = Array.isArray(route.query.view) ? route.query.view[0] : route.query.view
  const currentProceedingId = Array.isArray(route.query.proceedingId) ? route.query.proceedingId[0] : route.query.proceedingId
  const { tab, subView } = resolveDetailTabState(currentTab, currentView)
  const normalizedProceedingId = resolveProceedingContextId(currentProceedingId)

  if (!normalizedProceedingId) {
    setSelectedProceedingContext('')
  } else if (selectedProceedingId.value !== normalizedProceedingId) {
    setSelectedProceedingContext(normalizedProceedingId)
  }

  if (typeof tab === 'string' && activeTabs.includes(tab)) {
    activeTab.value = tab
    if (tab === CASE_FUNDS_TAB) {
      fundSubView.value = subView || DEFAULT_FUNDS_SUB_VIEW
    }
    const normalizedView = tab === CASE_FUNDS_TAB ? (subView || DEFAULT_FUNDS_SUB_VIEW) : ''
    if (currentTab !== tab || currentView !== normalizedView) {
      replaceTabQuery(tab, normalizedView)
    }
  }
}

// ── Edit modal ──
type EditFormState = {
  caseName: string
  clientName: string
  stageCode: string
  riskLevel: string
  filingCourt: string
  managerLawyerId: string | null
  leadLawyerId: string | null
  assistantLawyerIds: string[]
  sourceLawyerId: string | null
  relationSource: string
  caseCategory: CaseCategoryCode
  principalAmount: string
  interestAmount: string
  penaltyAmount: string
  delayInterestAmount: string
  otherFeeAmount: string
  currencyCode: string
  causeCode: string
  causeRemark: string
  intakeDate: string
  calculationBaseDate: string
  specialGoals: string
  relatedCaseNo: string
  triggerDocType: string
  triggerDocNo: string
  triggerDocDate: string
  clientVisible: boolean
  procedureCategoryL1: string
  procedureCategoryL2: string
  principalNature: string
  creditorDocType: string
  executionBasisNo: string
  legalBasisJudgmentContent: string
  summary: string
  dueDiligenceMemo: string
  changeReason: string
}

type EditFieldKey = keyof EditFormState

type CaseCategoryCode = 'EXECUTION' | 'LITIGATION_EXECUTION' | 'ARBITRATION_EXECUTION' | 'NON_LITIGATION_EXECUTION'

const CASE_CATEGORY_OPTIONS: Array<{ value: CaseCategoryCode; label: string }> = [
  { value: 'EXECUTION', label: '执行案件' },
  { value: 'LITIGATION_EXECUTION', label: '诉讼及执行案件' },
  { value: 'ARBITRATION_EXECUTION', label: '仲裁及执行案件' },
  { value: 'NON_LITIGATION_EXECUTION', label: '非诉及执行案件' },
]

const RISK_LEVEL_OPTIONS = [
  { value: 'LOW', label: '低' },
  { value: 'MEDIUM', label: '中等' },
  { value: 'NORMAL', label: '正常' },
  { value: 'HIGH', label: '高' },
]

const CREDITOR_DOC_TYPE_OPTIONS = [
  { value: 'JUDGMENT', label: '生效判决' },
  { value: 'ARBITRATION', label: '仲裁裁决' },
  { value: 'NOTARIZED_DEBT', label: '公证债权文书' },
  { value: 'MEDIATION', label: '调解书' },
  { value: 'OTHER', label: '其他' },
]

const TRIGGER_DOC_TYPE_OPTIONS = [
  { value: 'JUDGMENT', label: '判决书' },
  { value: 'RULING', label: '裁定书' },
  { value: 'MEDIATION', label: '调解书' },
  { value: 'ARBITRATION_AWARD', label: '仲裁裁决书' },
  { value: 'NOTICE', label: '通知书' },
  { value: 'OTHER', label: '其他' },
]

const REQUIRED_EDIT_FIELDS: Array<{ key: EditFieldKey; label: string }> = [
  { key: 'caseName', label: '案件名称' },
  { key: 'caseCategory', label: '案件类别' },
  { key: 'stageCode', label: '业务阶段' },
  { key: 'riskLevel', label: '风险等级' },
]

const LEGACY_REQUIRED_WHEN_PRESENT_FIELDS: Array<{ key: EditFieldKey; label: string }> = [
  { key: 'causeCode', label: '案由/基础法律关系' },
  { key: 'intakeDate', label: '收案日期' },
  { key: 'managerLawyerId', label: '主管律师' },
]

const CRITICAL_FIELDS: Array<{ key: EditFieldKey; label: string }> = [
  { key: 'causeCode', label: '案由/基础法律关系' },
  { key: 'caseCategory', label: '案件类别' },
  { key: 'stageCode', label: '业务阶段' },
  { key: 'riskLevel', label: '风险等级' },
  { key: 'managerLawyerId', label: '主管律师' },
  { key: 'intakeDate', label: '收案日期' },
  { key: 'creditorDocType', label: '执行依据类型' },
  { key: 'executionBasisNo', label: '执行依据文号' },
]

const OPTIONAL_NUMERIC_FIELDS: Array<{ key: EditFieldKey; label: string }> = [
  { key: 'interestAmount', label: '利息金额' },
  { key: 'penaltyAmount', label: '违约金' },
  { key: 'delayInterestAmount', label: '迟延履行利息' },
  { key: 'otherFeeAmount', label: '其他费用' },
]

const showEdit = ref(false)
const editSaving = ref(false)
const editError = ref('')
const editFieldErrors = ref<Record<string, string>>({})
const editStageOptions = BUSINESS_STAGE_OPTIONS
const editFieldRefs = ref<Record<string, HTMLElement | null>>({})
const riskLabels: Record<string, string> = { HIGH: '高风险', MEDIUM: '中等', NORMAL: '正常', LOW: '低风险' }

const causeOptions = ref<Array<{ code: string; name: string }>>([])
const causeOptionsLoading = ref(false)
const causeSelectRef = ref<HTMLElement | null>(null)
const causeSearchKeyword = ref('')
const showCauseDropdown = ref(false)
const causeHighlightIndex = ref(0)
const causeLegacyCodeNotice = ref('')

const editIntakeYearRef = ref<HTMLInputElement | null>(null)
const editIntakeMonthRef = ref<HTMLInputElement | null>(null)
const editIntakeDayRef = ref<HTMLInputElement | null>(null)
const editIntakePickerRef = ref<HTMLInputElement | null>(null)
const editIntakeY = ref('')
const editIntakeM = ref('')
const editIntakeD = ref('')

const editTriggerYearRef = ref<HTMLInputElement | null>(null)
const editTriggerMonthRef = ref<HTMLInputElement | null>(null)
const editTriggerDayRef = ref<HTMLInputElement | null>(null)
const editTriggerPickerRef = ref<HTMLInputElement | null>(null)
const editTriggerY = ref('')
const editTriggerM = ref('')
const editTriggerD = ref('')

const editInitialSnapshot = ref<Record<string, string>>({})
const editCaseMembers = ref<CaseMemberDTO[]>([])

function createEmptyEditForm(): EditFormState {
  return {
    caseName: '',
    clientName: '',
    stageCode: 'FIRST_ENFORCEMENT',
    riskLevel: 'MEDIUM',
    filingCourt: '',
    managerLawyerId: null,
    leadLawyerId: null,
    assistantLawyerIds: [],
    sourceLawyerId: null,
    relationSource: '',
    caseCategory: 'EXECUTION',
    principalAmount: '',
    interestAmount: '',
    penaltyAmount: '',
    delayInterestAmount: '',
    otherFeeAmount: '',
    currencyCode: 'CNY',
    causeCode: '',
    causeRemark: '',
    intakeDate: '',
    calculationBaseDate: '',
    specialGoals: '',
    relatedCaseNo: '',
    triggerDocType: '',
    triggerDocNo: '',
    triggerDocDate: '',
    clientVisible: false,
    procedureCategoryL1: '',
    procedureCategoryL2: '',
    principalNature: '',
    creditorDocType: '',
    executionBasisNo: '',
    legalBasisJudgmentContent: '',
    summary: '',
    dueDiligenceMemo: '',
    changeReason: '',
  }
}

const editForm = ref<EditFormState>(createEmptyEditForm())

watch(
  () => [editForm.value.managerLawyerId, editForm.value.leadLawyerId],
  () => {
    editForm.value.assistantLawyerIds = normalizeCaseTeamUserIds(
      editForm.value.assistantLawyerIds,
      [editForm.value.managerLawyerId, editForm.value.leadLawyerId],
    )
  },
)

const selectedCauseOption = computed(() => {
  const code = String(editForm.value.causeCode || '').trim()
  if (!code) return null
  return causeOptions.value.find(item => item.code === code) || null
})

const selectedCauseLabel = computed(() => selectedCauseOption.value?.name || '')

const selectedCauseDisplayLabel = computed(() => {
  const label = String(selectedCauseLabel.value || '').trim()
  if (!label) return ''
  if (/^[A-Z_][A-Z0-9_]*$/.test(label)) return ''
  return label
})

const editCaseNameManual = ref(true)

const selectedEditCaseCategoryLabel = computed(() => {
  return CASE_CATEGORY_OPTIONS.find(item => item.value === editForm.value.caseCategory)?.label || ''
})

const editAutoCaseName = computed(() => {
  return buildCaseDisplayName({
    caseName: '',
    clientName: editForm.value.clientName,
    causeLabel: selectedCauseDisplayLabel.value || editForm.value.causeRemark,
    caseCategoryLabel: editForm.value.caseCategory,
    fallback: '',
  })
})

function onEditCaseNameInput(event: Event) {
  editCaseNameManual.value = true
  editForm.value.caseName = (event.target as HTMLInputElement).value
}

function regenerateEditCaseName() {
  const generated = editAutoCaseName.value
  if (!generated) return
  editCaseNameManual.value = false
  editForm.value.caseName = generated
  clearEditFieldError('caseName')
}

const filteredCauseOptions = computed(() => {
  const keyword = String(causeSearchKeyword.value || '').trim().toLowerCase()
  if (!keyword) return causeOptions.value
  return causeOptions.value.filter((item) => {
    const name = String(item.name || '').toLowerCase()
    return name.includes(keyword)
  })
})

const dynamicCreditorDocTypeOptions = computed(() => {
  const current = String(editForm.value.creditorDocType || '').trim()
  if (!current) return CREDITOR_DOC_TYPE_OPTIONS
  if (CREDITOR_DOC_TYPE_OPTIONS.some(item => item.value === current)) return CREDITOR_DOC_TYPE_OPTIONS
  return [{ value: current, label: `当前值：${current}` }, ...CREDITOR_DOC_TYPE_OPTIONS]
})

const dynamicTriggerDocTypeOptions = computed(() => {
  const current = String(editForm.value.triggerDocType || '').trim()
  if (!current) return TRIGGER_DOC_TYPE_OPTIONS
  if (TRIGGER_DOC_TYPE_OPTIONS.some(item => item.value === current)) return TRIGGER_DOC_TYPE_OPTIONS
  return [{ value: current, label: `当前值：${current}` }, ...TRIGGER_DOC_TYPE_OPTIONS]
})

const dynamicRelationSourceOptions = computed(() => {
  const current = String(editForm.value.relationSource || '').trim()
  if (!current) return RELATION_SOURCE_OPTIONS
  if (RELATION_SOURCE_OPTIONS.some(item => item.value === current)) return RELATION_SOURCE_OPTIONS
  return [{ value: current, label: `当前值：${current}` }, ...RELATION_SOURCE_OPTIONS]
})

const editCaseDomain = computed(() => inferCaseBusinessDomain({
  caseCategory: editForm.value.caseCategory || (detail.value as any)?.caseCategory,
  caseType: detail.value?.caseType,
  mainStatusCode: (detail.value as any)?.mainStatusCode,
  stageCode: editForm.value.stageCode || detail.value?.stageCode,
}))

const dynamicCourtLabel = computed(() => getCourtLabel(editCaseDomain.value))
const dynamicDocLabels = computed(() => getDocFieldLabels(editCaseDomain.value))

const totalAmountDisplay = computed(() => {
  const principal = parseFloat(String(editForm.value.principalAmount || '').replace(/,/g, '').trim() || '0')
  const interest = parseFloat(String(editForm.value.interestAmount || '').replace(/,/g, '').trim() || '0')
  const penalty = parseFloat(String(editForm.value.penaltyAmount || '').replace(/,/g, '').trim() || '0')
  const delayInterest = parseFloat(String(editForm.value.delayInterestAmount || '').replace(/,/g, '').trim() || '0')
  const otherFee = parseFloat(String(editForm.value.otherFeeAmount || '').replace(/,/g, '').trim() || '0')
  const total = principal + interest + penalty + delayInterest + otherFee
  if (!Number.isFinite(total)) return ''
  return total.toFixed(2)
})

function resolveElementRef(el: Element | ComponentPublicInstance | null): HTMLElement | null {
  if (el instanceof HTMLElement) return el
  if (el && '$el' in el) {
    return el.$el instanceof HTMLElement ? el.$el : null
  }
  return null
}

function registerEditFieldRef(field: string): VNodeRef {
  return (el) => {
    editFieldRefs.value[field] = resolveElementRef(el as Element | ComponentPublicInstance | null)
  }
}

function normalizeText(value: unknown): string {
  return String(value ?? '').trim()
}

function pickFirstNonEmptyText(...values: unknown[]): string {
  for (const v of values) {
    if (v === null || v === undefined) continue
    const text = String(v).trim()
    if (text) return text
  }
  return ''
}

function normalizeNullableText(value: unknown): string | null {
  const normalized = normalizeText(value)
  return normalized ? normalized : null
}

function normalizeDate(value: unknown): string {
  const raw = normalizeText(value)
  if (!raw) return ''
  const dash = raw.replace(/\//g, '-')
  return /^\d{4}-\d{2}-\d{2}$/.test(dash) ? dash : ''
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parts = value.split('-')
  if (parts.length !== 3) return false
  const y = Number(parts[0])
  const m = Number(parts[1])
  const d = Number(parts[2])
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() + 1 === m && date.getUTCDate() === d
}

function tabBadgeCount(key: string): number {
  return tabBadges.value[key] ?? 0
}

function normalizeAmount(value: unknown): string {
  return String(value ?? '').replace(/,/g, '').trim()
}

function parseCauseOfAction(rawValue: unknown): { causeCode: string; causeRemark: string; plainText: string } {
  const raw = normalizeText(rawValue)
  if (!raw) return { causeCode: '', causeRemark: '', plainText: '' }
  const separatorIndex = raw.indexOf('|')
  if (separatorIndex >= 0) {
    const code = raw.slice(0, separatorIndex).trim()
    const remark = raw.slice(separatorIndex + 1).trim()
    if (code) {
      return { causeCode: code, causeRemark: remark, plainText: '' }
    }
  }
  if (/^[A-Z_][A-Z0-9_]*$/.test(raw)) {
    return { causeCode: raw, causeRemark: '', plainText: '' }
  }
  return { causeCode: '', causeRemark: '', plainText: raw }
}

function toEditableCaseCategory(...candidates: unknown[]): CaseCategoryCode {
  for (const candidate of candidates) {
    const normalized = normalizeCaseCategoryCode(candidate)
    if (normalized) return normalized
  }
  return 'EXECUTION'
}

function buildSnapshot(form: EditFormState): Record<string, string> {
  return {
    caseName: normalizeText(form.caseName),
    clientName: normalizeText(form.clientName),
    stageCode: normalizeText(form.stageCode),
    riskLevel: normalizeText(form.riskLevel),
    filingCourt: normalizeText(form.filingCourt),
    managerLawyerId: normalizeText(form.managerLawyerId),
    leadLawyerId: normalizeText(form.leadLawyerId),
    assistantLawyerIds: normalizeCaseTeamUserIds(form.assistantLawyerIds, [form.managerLawyerId, form.leadLawyerId]).join(','),
    sourceLawyerId: normalizeText(form.sourceLawyerId),
    relationSource: normalizeText(form.relationSource),
    caseCategory: normalizeText(form.caseCategory),
    principalAmount: normalizeAmount(form.principalAmount),
    interestAmount: normalizeAmount(form.interestAmount),
    penaltyAmount: normalizeAmount(form.penaltyAmount),
    delayInterestAmount: normalizeAmount(form.delayInterestAmount),
    otherFeeAmount: normalizeAmount(form.otherFeeAmount),
    currencyCode: normalizeText(form.currencyCode),
    causeCode: normalizeText(form.causeCode),
    causeRemark: normalizeText(form.causeRemark),
    intakeDate: normalizeDate(form.intakeDate),
    calculationBaseDate: normalizeDate(form.calculationBaseDate),
    specialGoals: normalizeText(form.specialGoals),
    relatedCaseNo: normalizeText(form.relatedCaseNo),
    triggerDocType: normalizeText(form.triggerDocType),
    triggerDocNo: normalizeText(form.triggerDocNo),
    triggerDocDate: normalizeDate(form.triggerDocDate),
    clientVisible: form.clientVisible ? '1' : '0',
    procedureCategoryL1: normalizeText(form.procedureCategoryL1),
    procedureCategoryL2: normalizeText(form.procedureCategoryL2),
    principalNature: normalizeText(form.principalNature),
    creditorDocType: normalizeText(form.creditorDocType),
    executionBasisNo: normalizeText(form.executionBasisNo),
    legalBasisJudgmentContent: normalizeText(form.legalBasisJudgmentContent),
    summary: normalizeText(form.summary),
    dueDiligenceMemo: normalizeText(form.dueDiligenceMemo),
  }
}

async function ensureCauseOptionsLoaded() {
  if (causeOptionsLoading.value || causeOptions.value.length > 0) return
  causeOptionsLoading.value = true
  try {
    const items = await dictApi.listCauseOfAction({ status: 'ENABLED' })
    causeOptions.value = (Array.isArray(items) ? items : [])
      .map((item: any) => ({ code: String(item?.code || '').trim(), name: String(item?.name || '').trim() }))
      .filter(item => item.code && item.name)
  } catch {
    causeOptions.value = []
  } finally {
    causeOptionsLoading.value = false
  }
}

function resolveLawyerIdByDisplayName(name: string): string | null {
  const target = normalizeText(name)
  if (!target) return null
  const matched = lawyerOptions.value.find(item => normalizeText(item.displayName) === target)
  return matched?.userId || null
}

function parseStageData(raw: unknown): Record<string, any> {
  if (!raw) return {}
  if (typeof raw === 'object') return raw as Record<string, any>
  try {
    const parsed = JSON.parse(String(raw))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function resolveEditableLegalBasis(detailValue: CaseDetailDTO | null, stageData: Record<string, any>): Record<string, any> {
  const stageLegalBasis = parseStageData(stageData?.legalBasis)
  const detailLegalBasis = parseStageData((detailValue as any)?.legalBasis)
  return {
    ...stageLegalBasis,
    ...detailLegalBasis,
  }
}

const caseCategoryDisplay = computed(() => {
  const current = detail.value
  if (!current) return '—'
  const stageData = parseStageData((current as any)?.stageData)
  const display = resolveCaseCategoryDisplay({
    caseCategory: (current as any)?.caseCategory,
    caseType: current.caseType,
    workflowType: stageData?.caseCategory,
    procedureType: stageData?.procedureType,
    legacyType: stageData?.legacyType,
  })
  return display || '—'
})

function clearEditFieldError(field: string) {
  if (!editFieldErrors.value[field]) return
  const next = { ...editFieldErrors.value }
  delete next[field]
  editFieldErrors.value = next
}

function openCauseDropdown() {
  showCauseDropdown.value = true
  causeSearchKeyword.value = ''
  causeHighlightIndex.value = 0
}

function selectCause(code: string) {
  editForm.value.causeCode = code
  clearEditFieldError('causeCode')
  causeLegacyCodeNotice.value = ''
  showCauseDropdown.value = false
  causeSearchKeyword.value = selectedCauseDisplayLabel.value
}

function onCauseInputFocus() {
  openCauseDropdown()
}

function onCauseInputBlur() {
  window.setTimeout(() => {
    showCauseDropdown.value = false
    causeSearchKeyword.value = selectedCauseDisplayLabel.value
  }, 120)
}

function onCauseInputKeydown(event: KeyboardEvent) {
  if (!showCauseDropdown.value) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      openCauseDropdown()
      event.preventDefault()
    }
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (filteredCauseOptions.value.length > 0) {
      causeHighlightIndex.value = Math.min(causeHighlightIndex.value + 1, filteredCauseOptions.value.length - 1)
    }
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (filteredCauseOptions.value.length > 0) {
      causeHighlightIndex.value = Math.max(causeHighlightIndex.value - 1, 0)
    }
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    const current = filteredCauseOptions.value[causeHighlightIndex.value]
    if (current) {
      selectCause(current.code)
    }
    return
  }
  if (event.key === 'Escape') {
    showCauseDropdown.value = false
  }
}

function emitIntakeDateValue() {
  if (editIntakeY.value.length === 4 && editIntakeM.value && editIntakeD.value) {
    editForm.value.intakeDate = `${editIntakeY.value}-${editIntakeM.value.padStart(2, '0')}-${editIntakeD.value.padStart(2, '0')}`
    clearEditFieldError('intakeDate')
  } else if (!editIntakeY.value && !editIntakeM.value && !editIntakeD.value) {
    editForm.value.intakeDate = ''
  }
}

function onEditIntakeYearInput(e: Event) {
  const el = e.target as HTMLInputElement
  const value = el.value.replace(/\D/g, '').slice(0, 4)
  el.value = value
  editIntakeY.value = value
  emitIntakeDateValue()
  if (value.length === 4) nextTick(() => editIntakeMonthRef.value?.focus())
}

function onEditIntakeMonthInput(e: Event) {
  const el = e.target as HTMLInputElement
  let value = el.value.replace(/\D/g, '').slice(0, 2)
  const numberValue = parseInt(value, 10)
  if (value.length === 1 && numberValue > 1) value = `0${value}`
  if (value.length === 2 && (numberValue < 1 || numberValue > 12)) value = numberValue > 12 ? '12' : '01'
  el.value = value
  editIntakeM.value = value
  emitIntakeDateValue()
  if (value.length === 2) nextTick(() => editIntakeDayRef.value?.focus())
}

function onEditIntakeDayInput(e: Event) {
  const el = e.target as HTMLInputElement
  let value = el.value.replace(/\D/g, '').slice(0, 2)
  const numberValue = parseInt(value, 10)
  if (value.length === 1 && numberValue > 3) value = `0${value}`
  if (value.length === 2 && (numberValue < 1 || numberValue > 31)) value = numberValue > 31 ? '31' : '01'
  el.value = value
  editIntakeD.value = value
  emitIntakeDateValue()
}

function onEditIntakeMonthKeydown(e: KeyboardEvent) {
  if (e.key === 'Backspace' && !editIntakeM.value) editIntakeYearRef.value?.focus()
}

function onEditIntakeDayKeydown(e: KeyboardEvent) {
  if (e.key === 'Backspace' && !editIntakeD.value) editIntakeMonthRef.value?.focus()
}

function onEditIntakeWrapClick(e: MouseEvent) {
  const tag = (e.target as HTMLElement).tagName
  if (tag === 'INPUT' || tag === 'BUTTON') return
  openEditIntakePicker()
}

function openEditIntakePicker() {
  const el = editIntakePickerRef.value
  if (!el) return
  if (editIntakeY.value.length === 4 && editIntakeM.value && editIntakeD.value) {
    el.value = `${editIntakeY.value}-${editIntakeM.value.padStart(2, '0')}-${editIntakeD.value.padStart(2, '0')}`
  }
  try { el.showPicker() } catch { el.click() }
}

function onEditIntakePicked(e: Event) {
  const value = (e.target as HTMLInputElement).value
  if (!value) {
    editIntakeY.value = ''
    editIntakeM.value = ''
    editIntakeD.value = ''
    editForm.value.intakeDate = ''
    return
  }
  const [y, m, d] = value.split('-')
  editIntakeY.value = y || ''
  editIntakeM.value = m || ''
  editIntakeD.value = d || ''
  emitIntakeDateValue()
}

function syncIntakeDateSegments(value?: string | null) {
  const match = String(value || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) {
    editIntakeY.value = ''
    editIntakeM.value = ''
    editIntakeD.value = ''
    return
  }
  editIntakeY.value = match[1] || ''
  editIntakeM.value = match[2] || ''
  editIntakeD.value = match[3] || ''
}

function emitTriggerDateValue() {
  if (editTriggerY.value.length === 4 && editTriggerM.value && editTriggerD.value) {
    editForm.value.triggerDocDate = `${editTriggerY.value}-${editTriggerM.value.padStart(2, '0')}-${editTriggerD.value.padStart(2, '0')}`
    clearEditFieldError('triggerDocDate')
  } else if (!editTriggerY.value && !editTriggerM.value && !editTriggerD.value) {
    editForm.value.triggerDocDate = ''
  }
}

function onEditTriggerYearInput(e: Event) {
  const el = e.target as HTMLInputElement
  const value = el.value.replace(/\D/g, '').slice(0, 4)
  el.value = value
  editTriggerY.value = value
  emitTriggerDateValue()
  if (value.length === 4) nextTick(() => editTriggerMonthRef.value?.focus())
}

function onEditTriggerMonthInput(e: Event) {
  const el = e.target as HTMLInputElement
  let value = el.value.replace(/\D/g, '').slice(0, 2)
  const numberValue = parseInt(value, 10)
  if (value.length === 1 && numberValue > 1) value = `0${value}`
  if (value.length === 2 && (numberValue < 1 || numberValue > 12)) value = numberValue > 12 ? '12' : '01'
  el.value = value
  editTriggerM.value = value
  emitTriggerDateValue()
  if (value.length === 2) nextTick(() => editTriggerDayRef.value?.focus())
}

function onEditTriggerDayInput(e: Event) {
  const el = e.target as HTMLInputElement
  let value = el.value.replace(/\D/g, '').slice(0, 2)
  const numberValue = parseInt(value, 10)
  if (value.length === 1 && numberValue > 3) value = `0${value}`
  if (value.length === 2 && (numberValue < 1 || numberValue > 31)) value = numberValue > 31 ? '31' : '01'
  el.value = value
  editTriggerD.value = value
  emitTriggerDateValue()
}

function onEditTriggerMonthKeydown(e: KeyboardEvent) {
  if (e.key === 'Backspace' && !editTriggerM.value) editTriggerYearRef.value?.focus()
}

function onEditTriggerDayKeydown(e: KeyboardEvent) {
  if (e.key === 'Backspace' && !editTriggerD.value) editTriggerMonthRef.value?.focus()
}

function onEditTriggerWrapClick(e: MouseEvent) {
  const tag = (e.target as HTMLElement).tagName
  if (tag === 'INPUT' || tag === 'BUTTON') return
  openEditTriggerPicker()
}

function openEditTriggerPicker() {
  const el = editTriggerPickerRef.value
  if (!el) return
  if (editTriggerY.value.length === 4 && editTriggerM.value && editTriggerD.value) {
    el.value = `${editTriggerY.value}-${editTriggerM.value.padStart(2, '0')}-${editTriggerD.value.padStart(2, '0')}`
  }
  try { el.showPicker() } catch { el.click() }
}

function onEditTriggerPicked(e: Event) {
  const value = (e.target as HTMLInputElement).value
  if (!value) {
    editTriggerY.value = ''
    editTriggerM.value = ''
    editTriggerD.value = ''
    editForm.value.triggerDocDate = ''
    return
  }
  const [y, m, d] = value.split('-')
  editTriggerY.value = y || ''
  editTriggerM.value = m || ''
  editTriggerD.value = d || ''
  emitTriggerDateValue()
}

function syncTriggerDateSegments(value?: string | null) {
  const match = String(value || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) {
    editTriggerY.value = ''
    editTriggerM.value = ''
    editTriggerD.value = ''
    return
  }
  editTriggerY.value = match[1] || ''
  editTriggerM.value = match[2] || ''
  editTriggerD.value = match[3] || ''
}

function validateNumericField(value: string, label: string, required = false): string {
  const normalized = normalizeAmount(value)
  if (!normalized) {
    if (required) return `${label}为必填项`
    return ''
  }
  if (!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(normalized)) {
    return `${label}仅支持非负数字，最多两位小数`
  }
  if (Number(normalized) < 0) {
    return `${label}不能为负数`
  }
  return ''
}

async function focusFirstInvalidField(fieldOrder: string[]) {
  await nextTick()
  const firstField = fieldOrder.find(field => !!editFieldErrors.value[field])
  if (!firstField) return
  const target = editFieldRefs.value[firstField] || document.querySelector(`[data-edit-field="${firstField}"]`) as HTMLElement | null
  if (!target) return
  target.scrollIntoView({ behavior: 'smooth', block: 'center' })
  const input = target.querySelector('input, select, textarea, button') as HTMLElement | null
  input?.focus()
}

function getCriticalChangedFieldLabels(currentSnapshot: Record<string, string>): string[] {
  return CRITICAL_FIELDS
    .filter(item => String(editInitialSnapshot.value[item.key] || '') !== String(currentSnapshot[item.key] || ''))
    .map(item => item.label)
}

const editAssistantLawyerOptions = computed(() => {
  return lawyerOptions.value.filter((item) => item.userId !== editForm.value.managerLawyerId && item.userId !== editForm.value.leadLawyerId)
})

async function openEditModal() {
  if (!detail.value) return
  if (!lawyerOptions.value.length && !lawyerOptionsLoading.value) {
    await fetchLawyerOptions()
  }
  await ensureCauseOptionsLoaded()
  editCaseMembers.value = await permApi.listCaseMembers(caseId.value).catch(() => [] as CaseMemberDTO[])

  const editableStageCode = resolveBusinessStageCodeForDetail(detail.value)
  const selectedManagerLawyerId = normalizeText(detail.value.managerLawyerId || detail.value.managerLawyer) || null
  const stageData = parseStageData((detail.value as any)?.stageData)
  const currentAssignments = deriveCaseTeamAssignments(editCaseMembers.value)
  const selectedLeadLawyerId = pickFirstNonEmptyText(stageData?.leadLawyerId, currentAssignments.leadLawyerId) || null
  const stageAssistantIds = Array.isArray(stageData.assistantIds)
    ? stageData.assistantIds
    : (Array.isArray(stageData.assignment?.assistantIds) ? stageData.assignment.assistantIds : currentAssignments.assistantLawyerIds)
  const editableLegalBasis = resolveEditableLegalBasis(detail.value, stageData)
  const amountSummary = resolveCaseAmountSummary(detail.value)
  const sourceLawyerFromStage = normalizeText(stageData?.sourceLawyerId) || null
  const sourceLawyerByName = resolveLawyerIdByDisplayName(String((detail.value as any)?.caseDeveloper || ''))

  const parsedCause = parseCauseOfAction((detail.value as any)?.causeOfAction)
  const relationSourceRaw = pickFirstNonEmptyText(
    stageData?.relationSource,
    stageData?.sourceType,
    stageData?.originType,
    stageData?.originSource,
    stageData?.sourceAction,
    stageData?.source,
    (detail.value as any)?.caseSourceStatus,
  )
  const relationSourceResolved = resolveRelationSourceDisplay(relationSourceRaw)
  const causeRemarkFromStage = normalizeText(stageData?.causeRemark)
  let causeCode = parsedCause.causeCode
  if (!causeCode && relationSourceResolved.causeLike) {
    causeCode = relationSourceResolved.code
  }
  if (!causeCode && isCauseCode(relationSourceRaw)) {
    causeCode = String(relationSourceRaw).toUpperCase()
  }
  if (!causeCode && parsedCause.plainText) {
    const matchedByName = causeOptions.value.find(item => normalizeText(item.name) === parsedCause.plainText)
    causeCode = matchedByName?.code || ''
  }
  const matchedCauseOption = causeCode ? causeOptions.value.find(item => item.code === causeCode) : null

  editForm.value = {
    caseName: String(detail.value.caseName ?? ''),
    clientName: String(detail.value.clientName ?? ''),
    stageCode: editableStageCode,
    riskLevel: String(detail.value.riskLevel ?? ''),
    filingCourt: String(detail.value.filingCourt ?? ''),
    managerLawyerId: selectedManagerLawyerId,
    leadLawyerId: selectedLeadLawyerId,
    assistantLawyerIds: normalizeCaseTeamUserIds(stageAssistantIds, [selectedManagerLawyerId, selectedLeadLawyerId]),
    sourceLawyerId: sourceLawyerFromStage || sourceLawyerByName,
    relationSource: relationSourceResolved.causeLike ? '' : relationSourceResolved.code,
    caseCategory: toEditableCaseCategory(
      (detail.value as any)?.caseCategory,
      stageData?.caseCategory,
      detail.value.caseType,
    ),
    principalAmount: String(detail.value.principalAmount ?? ''),
    interestAmount: String(amountSummary.interestAmount ?? (detail.value as any).interestAmount ?? ''),
    penaltyAmount: String(amountSummary.penaltyAmount ?? (detail.value as any).penaltyAmount ?? ''),
    delayInterestAmount: String(amountSummary.delayInterestAmount ?? (detail.value as any).delayInterestAmount ?? ''),
    otherFeeAmount: String(amountSummary.otherFeeAmount ?? (detail.value as any).otherFeeAmount ?? ''),
    currencyCode: String((detail.value as any).currencyCode ?? 'CNY'),
    causeCode,
    causeRemark: causeRemarkFromStage || parsedCause.causeRemark,
    intakeDate: normalizeDate((detail.value as any).intakeDate),
    calculationBaseDate: normalizeDate(amountSummary.calculationBaseDate ?? (detail.value as any).calculationBaseDate),
    specialGoals: String((detail.value as any).specialGoals ?? ''),
    relatedCaseNo: String((detail.value as any).relatedCaseNo ?? ''),
    triggerDocType: String(detail.value.triggerDocType ?? ''),
    triggerDocNo: String(detail.value.triggerDocNo ?? ''),
    triggerDocDate: normalizeDate(detail.value.triggerDocDate),
    clientVisible: !!detail.value.clientVisible,
    procedureCategoryL1: String((detail.value as any).procedureCategoryL1 ?? ''),
    procedureCategoryL2: String((detail.value as any).procedureCategoryL2 ?? ''),
    principalNature: String((detail.value as any).principalNature ?? ''),
    creditorDocType: String((detail.value as any).creditorDocType ?? ''),
    executionBasisNo: String((detail.value as any).executionBasisNo ?? ''),
    legalBasisJudgmentContent: String(editableLegalBasis?.judgmentContent ?? editableLegalBasis?.judgmentText ?? ''),
    summary: String(stageData?.summary ?? ''),
    dueDiligenceMemo: String((detail.value as any).dueDiligenceMemo ?? ''),
    changeReason: '',
  }

  editCaseNameManual.value = !!normalizeText(editForm.value.caseName)
  if (!editCaseNameManual.value && editAutoCaseName.value) {
    editForm.value.caseName = editAutoCaseName.value
  }

  editInitialSnapshot.value = buildSnapshot(editForm.value)
  causeSearchKeyword.value = selectedCauseDisplayLabel.value
  causeLegacyCodeNotice.value = causeCode && !matchedCauseOption ? '当前案由未映射中文名称，请重新选择标准案由。' : ''
  showCauseDropdown.value = false
  editError.value = ''
  editFieldErrors.value = {}
  syncIntakeDateSegments(editForm.value.intakeDate)
  syncTriggerDateSegments(editForm.value.triggerDocDate)
  showEdit.value = true
}

async function saveEdit() {
  editSaving.value = true
  editError.value = ''
  const nextErrors: Record<string, string> = {}
  const normalizedForm = buildSnapshot(editForm.value)

  for (const field of REQUIRED_EDIT_FIELDS) {
    if (!normalizedForm[field.key]) {
      nextErrors[field.key] = `${field.label}为必填项`
    }
  }

  for (const field of LEGACY_REQUIRED_WHEN_PRESENT_FIELDS) {
    const hadValue = normalizeText(editInitialSnapshot.value[field.key])
    if (hadValue && !normalizedForm[field.key]) {
      nextErrors[field.key] = `${field.label}为必填项`
    }
  }

  if (normalizedForm.causeCode && !selectedCauseOption.value) {
    nextErrors.causeCode = '请从下拉列表选择有效案由'
  }

  const principalError = validateNumericField(editForm.value.principalAmount, '本金金额', true)
  if (principalError) nextErrors.principalAmount = principalError
  for (const field of OPTIONAL_NUMERIC_FIELDS) {
    const err = validateNumericField(String(editForm.value[field.key] || ''), field.label, false)
    if (err) nextErrors[field.key] = err
  }

  if (normalizedForm.intakeDate && !isValidIsoDate(normalizedForm.intakeDate)) {
    nextErrors.intakeDate = '收案日期格式不正确'
  }
  if (normalizedForm.calculationBaseDate && !isValidIsoDate(normalizedForm.calculationBaseDate)) {
    nextErrors.calculationBaseDate = '金额基准日格式不正确'
  }
  if (normalizedForm.triggerDocDate && !isValidIsoDate(normalizedForm.triggerDocDate)) {
    nextErrors.triggerDocDate = `${dynamicDocLabels.value.docDate}格式不正确`
  }

  const criticalChanged = getCriticalChangedFieldLabels(normalizedForm)
  if (criticalChanged.length > 0 && !normalizeText(editForm.value.changeReason)) {
    nextErrors.changeReason = `已修改关键字段（${criticalChanged.join('、')}），请填写变更原因`
  }

  editFieldErrors.value = nextErrors
  if (Object.keys(nextErrors).length > 0) {
    await focusFirstInvalidField([
      'caseName', 'caseCategory', 'causeCode', 'intakeDate', 'managerLawyerId', 'stageCode', 'riskLevel',
      'principalAmount', 'interestAmount', 'penaltyAmount', 'delayInterestAmount', 'otherFeeAmount', 'calculationBaseDate', 'creditorDocType', 'executionBasisNo',
      'triggerDocType', 'triggerDocNo', 'triggerDocDate', 'changeReason',
    ])
    editSaving.value = false
    return
  }

  try {
    const payloadCandidate: Record<string, any> = {}
    const setChanged = (key: string, value: any) => {
      if (String(editInitialSnapshot.value[key] || '') !== String(normalizedForm[key] || '')) {
        payloadCandidate[key] = value
      }
    }

    setChanged('caseName', normalizedForm.caseName)
    setChanged('clientName', normalizeNullableText(editForm.value.clientName))
    setChanged('stageCode', normalizedForm.stageCode)
    setChanged('riskLevel', normalizedForm.riskLevel)
    setChanged('filingCourt', normalizeNullableText(editForm.value.filingCourt))
    setChanged('managerLawyerId', normalizeNullableText(editForm.value.managerLawyerId))
    setChanged('leadLawyerId', normalizeNullableText(editForm.value.leadLawyerId))
    setChanged('sourceLawyerId', normalizeNullableText(editForm.value.sourceLawyerId))
    if (String(editInitialSnapshot.value.relationSource || '') !== String(normalizedForm.relationSource || '')) {
      payloadCandidate.caseSourceStatus = normalizeNullableText(editForm.value.relationSource)
    }
    setChanged('caseCategory', normalizedForm.caseCategory)
    setChanged('principalAmount', normalizeAmount(editForm.value.principalAmount))
    setChanged('interestAmount', normalizeNullableText(normalizeAmount(editForm.value.interestAmount)))
    setChanged('penaltyAmount', normalizeNullableText(normalizeAmount(editForm.value.penaltyAmount)))
    setChanged('delayInterestAmount', normalizeNullableText(normalizeAmount(editForm.value.delayInterestAmount)))
    setChanged('otherFeeAmount', normalizeNullableText(normalizeAmount(editForm.value.otherFeeAmount)))
    setChanged('currencyCode', normalizedForm.currencyCode || 'CNY')
    setChanged('causeCode', normalizedForm.causeCode)
    setChanged('causeRemark', normalizeNullableText(editForm.value.causeRemark))
    setChanged('intakeDate', normalizeNullableText(normalizedForm.intakeDate))
    setChanged('calculationBaseDate', normalizeNullableText(normalizedForm.calculationBaseDate))
    setChanged('specialGoals', normalizeNullableText(editForm.value.specialGoals))
    setChanged('relatedCaseNo', normalizeNullableText(editForm.value.relatedCaseNo))
    setChanged('triggerDocType', normalizeNullableText(editForm.value.triggerDocType))
    setChanged('triggerDocNo', normalizeNullableText(editForm.value.triggerDocNo))
    setChanged('triggerDocDate', normalizeNullableText(normalizedForm.triggerDocDate))
    if (editInitialSnapshot.value.clientVisible !== normalizedForm.clientVisible) {
      payloadCandidate.clientVisible = !!editForm.value.clientVisible
    }
    setChanged('procedureCategoryL1', normalizeNullableText(editForm.value.procedureCategoryL1))
    setChanged('procedureCategoryL2', normalizeNullableText(editForm.value.procedureCategoryL2))
    setChanged('principalNature', normalizeNullableText(editForm.value.principalNature))
    setChanged('creditorDocType', normalizeNullableText(editForm.value.creditorDocType))
    setChanged('executionBasisNo', normalizeNullableText(editForm.value.executionBasisNo))
    setChanged('legalBasisJudgmentContent', normalizeNullableText(editForm.value.legalBasisJudgmentContent))
    setChanged('summary', normalizeNullableText(editForm.value.summary))
    setChanged('dueDiligenceMemo', normalizeNullableText(editForm.value.dueDiligenceMemo))

    const currentStageData = parseStageData((detail.value as any)?.stageData)
    const currentLegalBasis = resolveEditableLegalBasis(detail.value, currentStageData)
    const legalBasisChanged = ['creditorDocType', 'executionBasisNo', 'legalBasisJudgmentContent']
      .some((key) => String(editInitialSnapshot.value[key] || '') !== String(normalizedForm[key] || ''))
    if (legalBasisChanged) {
      payloadCandidate.legalBasis = {
        ...currentLegalBasis,
        docNo: normalizeNullableText(editForm.value.executionBasisNo) || currentLegalBasis.docNo || null,
        judgmentContent: normalizeNullableText(editForm.value.legalBasisJudgmentContent),
      }
    }

    if (normalizeText(editForm.value.changeReason)) {
      payloadCandidate.changeReason = normalizeText(editForm.value.changeReason)
    }

    payloadCandidate.causeLabel = selectedCauseLabel.value

    const desiredAssistantLawyerIds = normalizeCaseTeamUserIds(editForm.value.assistantLawyerIds, [editForm.value.managerLawyerId, editForm.value.leadLawyerId])
    const teamAssignmentsChanged = String(editInitialSnapshot.value.leadLawyerId || '') !== String(normalizedForm.leadLawyerId || '')
      || String(editInitialSnapshot.value.assistantLawyerIds || '') !== String(normalizedForm.assistantLawyerIds || '')

    const allowedKeys = new Set([
      'caseName', 'clientName', 'stageCode', 'riskLevel', 'filingCourt', 'managerLawyerId', 'leadLawyerId', 'sourceLawyerId',
      'caseCategory', 'principalAmount', 'interestAmount', 'penaltyAmount', 'delayInterestAmount', 'otherFeeAmount', 'currencyCode', 'causeCode', 'causeRemark', 'intakeDate', 'calculationBaseDate',
      'specialGoals', 'relatedCaseNo', 'triggerDocType', 'triggerDocNo', 'triggerDocDate', 'clientVisible',
      'procedureCategoryL1', 'procedureCategoryL2', 'principalNature', 'creditorDocType', 'executionBasisNo',
      'legalBasis', 'summary', 'dueDiligenceMemo', 'changeReason', 'caseSourceStatus',
    ])

    const payload: Record<string, any> = {}
    const filteredUiFields: string[] = []
    for (const [key, value] of Object.entries(payloadCandidate)) {
      if (!allowedKeys.has(key)) {
        filteredUiFields.push(key)
        continue
      }
      payload[key] = value
    }

    console.info('[case-edit] payload keys:', Object.keys(payload))
    console.info('[case-edit] payload sample:', {
      causeCode: payload.causeCode,
      managerLawyerId: payload.managerLawyerId,
      sourceLawyerId: payload.sourceLawyerId,
      intakeDate: payload.intakeDate,
      triggerDocDate: payload.triggerDocDate,
      caseSourceStatus: payload.caseSourceStatus,
      principalAmount: payload.principalAmount,
      interestAmount: payload.interestAmount,
      penaltyAmount: payload.penaltyAmount,
      delayInterestAmount: payload.delayInterestAmount,
      otherFeeAmount: payload.otherFeeAmount,
      calculationBaseDate: payload.calculationBaseDate,
    })
    console.info('[case-edit] filtered ui fields:', filteredUiFields)

    if (Object.keys(payload).length === 0 && !teamAssignmentsChanged) {
      showEdit.value = false
      return
    }

    const updated = Object.keys(payload).length > 0
      ? await caseApi.updateCase(caseId.value, payload)
      : null
    if (teamAssignmentsChanged) {
      await syncCaseTeamAssignments(caseId.value, editCaseMembers.value, {
        leadLawyerId: editForm.value.leadLawyerId,
        assistantLawyerIds: desiredAssistantLawyerIds,
      })
    }
    showEdit.value = false
    await fetchDetail()
    if (updated?.matterRecalc?.currentMainItemCodeInvalid) {
      alert('阶段切换后原事项已不适用，系统已自动清空，请在事项配置处重新选择。')
    } else if (updated?.matterRecalc?.subItemsTrimmed) {
      alert('阶段切换后事项配置已按规则自动收敛，请确认当前事项。')
    }
  } catch (e: unknown) {
    editError.value = extractApiError(e).message || '保存失败'
  } finally {
    editSaving.value = false
  }
}

watch(filteredCauseOptions, (items) => {
  if (!items.length) {
    causeHighlightIndex.value = 0
    return
  }
  if (causeHighlightIndex.value >= items.length) {
    causeHighlightIndex.value = items.length - 1
  }
})

watch(selectedCauseLabel, (label) => {
  if (!showCauseDropdown.value) {
    causeSearchKeyword.value = selectedCauseDisplayLabel.value
  }
})

watch(
  () => [
    editForm.value.clientName,
    editForm.value.caseCategory,
    editForm.value.causeCode,
    editForm.value.causeRemark,
    selectedCauseDisplayLabel.value,
  ],
  () => {
    if (!showEdit.value || editCaseNameManual.value) return
    const generated = editAutoCaseName.value
    if (generated) {
      editForm.value.caseName = generated
    }
  }
)

watch(causeSearchKeyword, (keyword) => {
  if (!showCauseDropdown.value) return
  causeLegacyCodeNotice.value = ''
  if (!keyword.trim()) {
    editForm.value.causeCode = ''
    return
  }
  if (selectedCauseDisplayLabel.value && keyword.trim() !== selectedCauseDisplayLabel.value.trim()) {
    editForm.value.causeCode = ''
  }
})

watch(() => editForm.value.caseName, () => clearEditFieldError('caseName'))
watch(() => editForm.value.caseCategory, () => clearEditFieldError('caseCategory'))
watch(() => editForm.value.causeCode, () => clearEditFieldError('causeCode'))
watch(() => editForm.value.intakeDate, () => clearEditFieldError('intakeDate'))
watch(() => editForm.value.managerLawyerId, () => clearEditFieldError('managerLawyerId'))
watch(() => editForm.value.stageCode, () => clearEditFieldError('stageCode'))
watch(() => editForm.value.riskLevel, () => clearEditFieldError('riskLevel'))
watch(() => editForm.value.creditorDocType, () => clearEditFieldError('creditorDocType'))
watch(() => editForm.value.executionBasisNo, () => clearEditFieldError('executionBasisNo'))
watch(() => editForm.value.triggerDocDate, () => clearEditFieldError('triggerDocDate'))
watch(() => editForm.value.principalAmount, () => clearEditFieldError('principalAmount'))
watch(() => editForm.value.interestAmount, () => clearEditFieldError('interestAmount'))
watch(() => editForm.value.penaltyAmount, () => clearEditFieldError('penaltyAmount'))
watch(() => editForm.value.delayInterestAmount, () => clearEditFieldError('delayInterestAmount'))
watch(() => editForm.value.otherFeeAmount, () => clearEditFieldError('otherFeeAmount'))
watch(() => editForm.value.calculationBaseDate, () => clearEditFieldError('calculationBaseDate'))
watch(() => editForm.value.changeReason, () => clearEditFieldError('changeReason'))

// ── Close modal ──
const showClose = ref(false)
const closeForm = ref({ reason: '', resultNote: '' })
const closeSaving = ref(false)
const closeError = ref('')
const isClosed = computed(() => {
  const ls = String(detail.value?.lifecycleStatus || '').toUpperCase()
  const handling = String(detail.value?.handlingStatus || '').toUpperCase()
  return ['ARCHIVED', 'COMPLETED', 'HANDLING_TERMINATED'].includes(ls)
    || ['ARCHIVED', 'COMPLETED', 'HANDLING_TERMINATED'].includes(handling)
    || detail.value?.status === 'CLOSED'
})

function openCloseModal() {
  closeForm.value = { reason: '', resultNote: '' }
  closeError.value = ''
  showClose.value = true
}

async function submitClose() {
  if (!closeForm.value.reason.trim()) { closeError.value = '结案原因不能为空'; return }
  closeSaving.value = true
  closeError.value = ''
  try {
    await caseApi.closeCase(caseId.value, closeForm.value.reason, closeForm.value.resultNote)
    showClose.value = false
    await fetchDetail()
  } catch (e: unknown) {
    closeError.value = extractApiError(e).message || '结案失败'
  } finally { closeSaving.value = false }
}

// ── Delete modal ──
const showDelete = ref(false)
const deleteConfirmInput = ref('')
const deleteDeleting = ref(false)
const deleteError = ref('')
const deleteConfirmMatch = computed(() => detail.value ? deleteConfirmInput.value.trim() === detail.value.caseNo : false)

function openDeleteModal() { deleteConfirmInput.value = ''; deleteError.value = ''; showDelete.value = true }

async function submitDelete() {
  if (!deleteConfirmMatch.value || !detail.value) return
  deleteDeleting.value = true
  deleteError.value = ''
  try {
    await caseApi.deleteCase(caseId.value)
    showDelete.value = false
    router.push({ name: 'cases' })
  } catch (e: unknown) {
    deleteError.value = extractApiError(e).message || '删除失败'
  } finally { deleteDeleting.value = false }
}

async function fetchDetail() {
  loading.value = true
  error.value = ''
  try {
    detail.value = await caseApi.getCaseDetail(caseId.value)
  } catch (e: unknown) {
    error.value = extractApiError(e).message
  } finally { loading.value = false }
}

async function refreshCaseAmountViews() {
  fundSummaryRefreshNonce.value += 1
  await fetchDetail()
}

watch(caseId, fetchDetail)
watch(() => [route.query.tab, route.query.view, route.query.proceedingId], syncTabFromQuery)

let selectedProceedingLoadToken = 0
watch(
  () => [caseId.value, selectedProceedingId.value] as const,
  async ([nextCaseId, nextProceedingId]) => {
    const nextContextKey = nextProceedingId ? `${nextCaseId}:${nextProceedingId}` : ''
    if (!nextProceedingId) {
      selectedProceedingTitle.value = ''
      selectedProceedingContextKey.value = ''
      return
    }
    if (selectedProceedingTitle.value && selectedProceedingContextKey.value === nextContextKey) return

    const loadToken = ++selectedProceedingLoadToken
    try {
      const proceeding = await proceedingApi.get(nextCaseId, nextProceedingId)
      if (loadToken !== selectedProceedingLoadToken) return
      if (selectedProceedingId.value !== nextProceedingId || caseId.value !== nextCaseId) return
      setSelectedProceedingContext(nextProceedingId, proceeding.title || proceeding.proceedingNo || nextProceedingId.slice(0, 8))
    } catch {
      if (loadToken !== selectedProceedingLoadToken) return
      if (selectedProceedingId.value !== nextProceedingId || caseId.value !== nextCaseId) return
      setSelectedProceedingContext(nextProceedingId, nextProceedingId.slice(0, 8))
    }
  },
  { immediate: true },
)

watch(
  () => [route.query.edit, detail.value?.caseId],
  async () => {
    const shouldOpenEdit = String(route.query.edit || '').trim() === '1'
    if (shouldOpenEdit && detail.value && !showEdit.value) {
      await openEditModal()
    }
  },
  { immediate: true },
)

watch(showEdit, (open) => {
  if (open) return
  if (String(route.query.edit || '').trim() !== '1') return
  const nextQuery = { ...route.query }
  delete (nextQuery as any).edit
  router.replace({ query: nextQuery }).catch(() => {})
})

onMounted(() => {
  syncTabFromQuery()
  fetchDetail()
  fetchTransitionHistory()
  fetchInvestigationCount()
  void fetchLawyerOptions()
})
</script>

<template>
  <div class="cd-shell theme-ops-density">
    <!-- Loading -->
    <div v-if="loading" class="cd-loading">
      <div class="cd-spinner" />
      <span>加载中…</span>
    </div>

    <!-- Error -->
    <div v-else-if="error" class="cd-error-page">
      <div class="cd-error-card">{{ error }}</div>
      <BusinessBackButton class="cd-btn cd-btn--secondary" />
    </div>

    <!-- Main content: Command Deck layout -->
    <template v-else-if="detail">
      <!-- ═══ LEFT RAIL ═══ -->
      <aside class="cd-rail" :class="{ 'cd-rail--collapsed': railCollapsed }">
        <nav class="cd-rail-nav">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            class="cd-rail-item"
            :class="{
              'cd-rail-item--active': activeTab === tab.key,
              'cd-rail-item--disabled': !activeTabs.includes(tab.key)
            }"
            @click="setActiveTab(tab.key)"
            :title="tab.label + (tabBadges[tab.key] ? ` (${tabBadges[tab.key]})` : '')"
          >
            <span class="cd-rail-item-dot" :class="{ 'cd-rail-item-dot--active': activeTab === tab.key }"></span>
            <span v-if="!railCollapsed" class="cd-rail-item-label">{{ tab.label }}</span>
            <span v-if="tabBadgeCount(tab.key)" class="cd-rail-badge">{{ tabBadgeCount(tab.key) > 99 ? '99+' : tabBadgeCount(tab.key) }}</span>
          </button>
        </nav>

        <!-- Rail footer actions -->
        <div class="cd-rail-footer" v-if="!railCollapsed">
          <button v-if="canTransition" class="cd-rail-action" @click="openTransitionModal(availableTransitions[0] || '')">
            状态流转
          </button>
          <button v-if="!isClosed" class="cd-rail-action" @click="openEditModal">编辑</button>
          <button v-if="!isClosed" class="cd-rail-action cd-rail-action--danger" @click="openCloseModal">结案</button>
          <button v-if="canManageCaseGovernance" class="cd-rail-action cd-rail-action--danger" @click="openDeleteModal">删除</button>
        </div>

        <!-- Collapse toggle — edge handle -->
        <button class="cd-rail-collapse" @click="railCollapsed = !railCollapsed" :title="railCollapsed ? '展开侧栏' : '收起侧栏'">
          <svg class="cd-rail-collapse-icon" :class="{ 'cd-rail-collapse-icon--flipped': railCollapsed }" viewBox="0 0 16 16" fill="none">
            <path d="M10 4L6 8l4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </aside>

      <!-- ═══ MAIN STAGE ═══ -->
      <main class="cd-stage">
        <!-- Stage header bar -->
        <header class="cd-stage-header">
          <div class="cd-stage-header-left">
            <BusinessBackButton class="cd-stage-back" />
            <h1 class="cd-stage-title">{{ tabs.find(t => t.key === activeTab)?.label || '案件详情' }}</h1>
          </div>
        </header>

        <!-- Fund Summary -->
        <FundSummaryBar
          v-if="activeTab !== CASE_FUNDS_TAB && activeTab !== 'workbench'"
          :caseId="caseId"
          :detail="detail"
          :refreshNonce="fundSummaryRefreshNonce"
          @navigate="setActiveTab"
        />

        <!-- Tab content -->
        <div class="cd-stage-content">
          <CaseDetailIATabView v-if="activeTab === 'workbench'" :caseId="caseId" :detail="detail" @navigate="setActiveTab" @refresh-detail="refreshCaseAmountViews" @kpi-loaded="onKpiLoaded" />
          <GraphTabView v-if="activeTab === 'graph'" :caseId="caseId" @navigate="setActiveTab" />
          <CaseRelationsPanel v-if="activeTab === 'relations'" :caseId="caseId" />
          <PropertyPanoramaView v-if="activeTab === 'property'" :caseId="caseId" :focusClueId="pendingFocusClueId" @navigate="setActiveTab" />
          <EvidenceTabView v-if="activeTab === 'evidence'" :caseId="caseId" />
          <StatementWorkbenchView v-if="activeTab === 'statements'" :caseId="caseId" />
          <DocumentTabView v-if="activeTab === 'files'" :caseId="caseId" />
          <TimelineTabView v-if="activeTab === 'timeline'" :caseId="caseId" @navigate="setActiveTab" />
          <TaskAlertTabView v-if="activeTab === 'tasks'" :caseId="caseId" />
          <AuditTabView v-if="activeTab === 'audit'" :caseId="caseId" />
          <FundTabView
            v-if="activeTab === CASE_FUNDS_TAB"
            :caseId="caseId"
            :initialView="fundSubView"
            :initialProceedingId="selectedProceedingId"
            :initialProceedingTitle="selectedProceedingTitle"
            @refresh-detail="refreshCaseAmountViews"
          />
          <ProceedingListPanel
            v-if="activeTab === 'proceedings'"
            :caseId="caseId"
            :creditorDocType="(detail as any)?.creditorDocType"
            :preferredBranchKind="preferredProceedingBranchKind"
            :selectedProceedingId="selectedProceedingId"
            @navigate="setActiveTab"
            @select="onProceedingSelect"
          />
          <InvestigationBranchPanel v-if="activeTab === 'investigation'" :caseId="caseId" @navigate="setActiveTab" />
          <ArchiveTabView v-if="activeTab === 'archive'" :caseId="caseId" />
          <CollaborationTabView v-if="activeTab === 'collaboration'" :caseId="caseId" />
          <ScheduleTabView v-if="activeTab === 'schedule'" :caseId="caseId" />
          <ChangelogTabView v-if="activeTab === 'changelog'" :caseId="caseId" />
          <div v-if="!activeTabs.includes(activeTab)" class="cd-placeholder">
            {{ tabs.find(t => t.key === activeTab)?.label }} — 待建设
          </div>
        </div>
      </main>
    </template>

    <!-- ═══ MODALS ═══ -->

    <!-- Lifecycle Transition Modal -->
    <div v-if="showTransitionModal" class="cd-overlay" @click.self="showTransitionModal = false">
      <div class="cd-modal">
        <div class="cd-modal-header">
          <h2>案件状态流转</h2>
          <button class="cd-modal-close" @click="showTransitionModal = false">×</button>
        </div>
        <div class="cd-modal-body">
          <p class="cd-transition-desc">
            {{ LIFECYCLE_LABELS[currentLifecycle] }} → <strong>{{ LIFECYCLE_LABELS[transitionTarget] }}</strong>
            <span v-if="needsReason">（回退）</span>
          </p>
          <div class="cd-transition-targets">
            <button
              v-for="t in availableTransitions"
              :key="t"
              class="cd-transition-chip"
              :class="{ 'cd-transition-chip--active': transitionTarget === t }"
              @click="transitionTarget = t"
            >{{ LIFECYCLE_LABELS[t] }}</button>
          </div>
          <div v-if="transitionError" class="cd-field-error">{{ transitionError }}</div>
          <div v-if="needsReason" class="cd-field">
            <label>回退原因 <span class="cd-required">*</span></label>
            <textarea v-model="transitionReason" rows="3" placeholder="请填写回退原因"></textarea>
          </div>
        </div>
        <div class="cd-modal-actions">
          <button class="cd-btn cd-btn--secondary" @click="showTransitionModal = false">取消</button>
          <button class="cd-btn cd-btn--primary" :disabled="transitionSaving" @click="submitTransition">
            {{ transitionSaving ? '提交中…' : '确认流转' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Edit Modal -->
    <div v-if="showEdit" class="cd-overlay" @click.self="showEdit = false">
      <div class="cd-modal cd-modal--wide">
        <div class="cd-modal-header">
          <h2>编辑案件</h2>
          <button class="cd-modal-close" @click="showEdit = false">×</button>
        </div>
        <div class="cd-modal-body">
          <div v-if="editError" class="cd-field-error">{{ editError }}</div>

          <div class="cd-edit-section-title">基本信息</div>
          <div class="cd-edit-grid">
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.caseName }" :ref="registerEditFieldRef('caseName')" data-edit-field="caseName">
              <div class="cd-field-head">
                <label>案件名称 <span class="cd-required">*</span></label>
                <button type="button" class="cd-field-link-btn" @click="regenerateEditCaseName">重新生成案件名称</button>
              </div>
              <input :value="editForm.caseName" @input="onEditCaseNameInput" />
              <div class="cd-field-hint">当前类别：{{ selectedEditCaseCategoryLabel || '执行案件' }}，手动改名后不会被自动覆盖。</div>
              <div v-if="editFieldErrors.caseName" class="cd-field-error-inline">{{ editFieldErrors.caseName }}</div>
            </div>
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.caseCategory }" :ref="registerEditFieldRef('caseCategory')" data-edit-field="caseCategory">
              <label>案件类别 <span class="cd-required">*</span></label>
              <select v-model="editForm.caseCategory">
                <option value="">请选择</option>
                <option v-for="option in CASE_CATEGORY_OPTIONS" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
              <div v-if="editFieldErrors.caseCategory" class="cd-field-error-inline">{{ editFieldErrors.caseCategory }}</div>
            </div>
            <div
              class="cd-field"
              :class="{ 'cd-field--error': editFieldErrors.causeCode }"
              :ref="registerEditFieldRef('causeCode')"
              data-edit-field="causeCode"
            >
              <label>案由/基础法律关系 <span class="cd-required">*</span></label>
              <div ref="causeSelectRef" class="cd-cause-select">
                <input
                  v-model="causeSearchKeyword"
                  placeholder="输入关键词搜索并选择案由"
                  autocomplete="off"
                  @focus="onCauseInputFocus"
                  @blur="onCauseInputBlur"
                  @input="showCauseDropdown = true; causeHighlightIndex = 0"
                  @keydown="onCauseInputKeydown"
                />
                <div v-if="showCauseDropdown" class="cd-cause-dropdown">
                  <button
                    v-for="(item, index) in filteredCauseOptions"
                    :key="item.code"
                    type="button"
                    class="cd-cause-option"
                    :class="{ 'cd-cause-option--active': index === causeHighlightIndex }"
                    @mousedown.prevent
                    @click="selectCause(item.code)"
                  >
                    <span class="cd-cause-option-name">{{ item.name }}</span>
                  </button>
                  <div v-if="!filteredCauseOptions.length" class="cd-cause-empty">
                    {{ causeOptionsLoading ? '案由加载中…' : '未找到匹配案由' }}
                  </div>
                </div>
              </div>
              <div v-if="selectedCauseDisplayLabel" class="cd-cause-selected">已选案由：{{ selectedCauseDisplayLabel }}</div>
              <div v-if="causeLegacyCodeNotice" class="cd-cause-warning">{{ causeLegacyCodeNotice }}</div>
              <div v-if="editFieldErrors.causeCode" class="cd-field-error-inline">{{ editFieldErrors.causeCode }}</div>
            </div>
            <div class="cd-field" :ref="registerEditFieldRef('clientName')" data-edit-field="clientName">
              <label>客户名称</label>
              <input v-model="editForm.clientName" />
            </div>
            <div class="cd-field cd-field--full" :ref="registerEditFieldRef('causeRemark')" data-edit-field="causeRemark">
              <label>案由补充说明</label>
              <textarea v-model="editForm.causeRemark" rows="2" placeholder="如需说明案由适用背景，请在此填写（选填）"></textarea>
            </div>
          </div>

          <div class="cd-edit-section-title">财务信息</div>
          <div class="cd-edit-grid">
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.principalAmount }" :ref="registerEditFieldRef('principalAmount')" data-edit-field="principalAmount">
              <label>本金金额 <span class="cd-required">*</span></label>
              <input v-model="editForm.principalAmount" type="text" inputmode="decimal" placeholder="0.00" />
              <div v-if="editFieldErrors.principalAmount" class="cd-field-error-inline">{{ editFieldErrors.principalAmount }}</div>
            </div>
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.interestAmount }" :ref="registerEditFieldRef('interestAmount')" data-edit-field="interestAmount">
              <label>利息金额</label>
              <input v-model="editForm.interestAmount" type="text" inputmode="decimal" placeholder="0.00" />
              <div v-if="editFieldErrors.interestAmount" class="cd-field-error-inline">{{ editFieldErrors.interestAmount }}</div>
            </div>
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.penaltyAmount }" :ref="registerEditFieldRef('penaltyAmount')" data-edit-field="penaltyAmount">
              <label>违约金</label>
              <input v-model="editForm.penaltyAmount" type="text" inputmode="decimal" placeholder="0.00" />
              <div v-if="editFieldErrors.penaltyAmount" class="cd-field-error-inline">{{ editFieldErrors.penaltyAmount }}</div>
            </div>
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.delayInterestAmount }" :ref="registerEditFieldRef('delayInterestAmount')" data-edit-field="delayInterestAmount">
              <label>迟延履行利息</label>
              <input v-model="editForm.delayInterestAmount" type="text" inputmode="decimal" placeholder="0.00" />
              <div v-if="editFieldErrors.delayInterestAmount" class="cd-field-error-inline">{{ editFieldErrors.delayInterestAmount }}</div>
            </div>
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.otherFeeAmount }" :ref="registerEditFieldRef('otherFeeAmount')" data-edit-field="otherFeeAmount">
              <label>其他费用</label>
              <input v-model="editForm.otherFeeAmount" type="text" inputmode="decimal" placeholder="0.00" />
              <div v-if="editFieldErrors.otherFeeAmount" class="cd-field-error-inline">{{ editFieldErrors.otherFeeAmount }}</div>
            </div>
            <div class="cd-field">
              <label>币种</label>
              <select v-model="editForm.currencyCode">
                <option value="CNY">人民币 (CNY)</option>
                <option value="USD">美元 (USD)</option>
                <option value="EUR">欧元 (EUR)</option>
                <option value="GBP">英镑 (GBP)</option>
                <option value="HKD">港币 (HKD)</option>
                <option value="JPY">日元 (JPY)</option>
              </select>
            </div>
            <div class="cd-field">
              <label>金额合计（只读）</label>
              <input :value="totalAmountDisplay" type="text" readonly placeholder="自动合计" />
            </div>
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.calculationBaseDate }" :ref="registerEditFieldRef('calculationBaseDate')" data-edit-field="calculationBaseDate">
              <label>金额基准日</label>
              <input v-model="editForm.calculationBaseDate" type="date" placeholder="YYYY-MM-DD" />
              <div v-if="editFieldErrors.calculationBaseDate" class="cd-field-error-inline">{{ editFieldErrors.calculationBaseDate }}</div>
            </div>
          </div>

          <div class="cd-edit-section-title">执行依据</div>
          <div class="cd-edit-grid">
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.creditorDocType }" :ref="registerEditFieldRef('creditorDocType')" data-edit-field="creditorDocType">
              <label>执行依据类型</label>
              <select v-model="editForm.creditorDocType">
                <option value="">请选择</option>
                <option v-for="option in dynamicCreditorDocTypeOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
              <div v-if="editFieldErrors.creditorDocType" class="cd-field-error-inline">{{ editFieldErrors.creditorDocType }}</div>
            </div>
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.executionBasisNo }" :ref="registerEditFieldRef('executionBasisNo')" data-edit-field="executionBasisNo">
              <label>执行依据文号</label>
              <input v-model="editForm.executionBasisNo" placeholder="如：(2024)京01民初123号" />
              <div v-if="editFieldErrors.executionBasisNo" class="cd-field-error-inline">{{ editFieldErrors.executionBasisNo }}</div>
            </div>
            <div class="cd-field cd-field--full" :ref="registerEditFieldRef('legalBasisJudgmentContent')" data-edit-field="legalBasisJudgmentContent">
              <label>依据主文</label>
              <textarea v-model="editForm.legalBasisJudgmentContent" rows="4" placeholder="录入执行依据主文、履行内容、履行期限等关键信息"></textarea>
            </div>
          </div>

          <div class="cd-edit-section-title">阶段与风险</div>
          <div class="cd-edit-grid">
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.stageCode }" :ref="registerEditFieldRef('stageCode')" data-edit-field="stageCode">
              <label>业务阶段 <span class="cd-required">*</span></label>
              <select v-model="editForm.stageCode">
                <option v-for="option in editStageOptions" :key="option.code" :value="option.code">{{ option.label }}</option>
              </select>
              <div class="cd-field-hint">案件状态请使用左侧“状态流转”</div>
              <div v-if="editFieldErrors.stageCode" class="cd-field-error-inline">{{ editFieldErrors.stageCode }}</div>
            </div>
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.riskLevel }" :ref="registerEditFieldRef('riskLevel')" data-edit-field="riskLevel">
              <label>风险等级 <span class="cd-required">*</span></label>
              <select v-model="editForm.riskLevel">
                <option v-for="option in RISK_LEVEL_OPTIONS" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
              <div v-if="editFieldErrors.riskLevel" class="cd-field-error-inline">{{ editFieldErrors.riskLevel }}</div>
            </div>
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.intakeDate }" :ref="registerEditFieldRef('intakeDate')" data-edit-field="intakeDate">
              <label>收案日期 <span class="cd-required">*</span></label>
              <div class="cd-date-segment-wrap" @click="onEditIntakeWrapClick">
                <input
                  ref="editIntakeYearRef"
                  :value="editIntakeY"
                  class="cd-date-segment cd-date-segment--year"
                  maxlength="4"
                  inputmode="numeric"
                  placeholder="yyyy"
                  @input="onEditIntakeYearInput"
                />
                <span class="cd-date-segment-sep">/</span>
                <input
                  ref="editIntakeMonthRef"
                  :value="editIntakeM"
                  class="cd-date-segment cd-date-segment--month"
                  maxlength="2"
                  inputmode="numeric"
                  placeholder="mm"
                  @input="onEditIntakeMonthInput"
                  @keydown="onEditIntakeMonthKeydown"
                />
                <span class="cd-date-segment-sep">/</span>
                <input
                  ref="editIntakeDayRef"
                  :value="editIntakeD"
                  class="cd-date-segment cd-date-segment--day"
                  maxlength="2"
                  inputmode="numeric"
                  placeholder="dd"
                  @input="onEditIntakeDayInput"
                  @keydown="onEditIntakeDayKeydown"
                />
                <input
                  ref="editIntakePickerRef"
                  class="cd-hidden-date-picker"
                  type="date"
                  tabindex="-1"
                  aria-hidden="true"
                  @change="onEditIntakePicked"
                />
                <button type="button" class="cd-date-picker-btn" @click.stop="openEditIntakePicker">日历</button>
              </div>
              <div v-if="editFieldErrors.intakeDate" class="cd-field-error-inline">{{ editFieldErrors.intakeDate }}</div>
            </div>
          </div>

          <div class="cd-edit-section-title">人员信息</div>
          <div class="cd-edit-grid">
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.managerLawyerId }" :ref="registerEditFieldRef('managerLawyerId')" data-edit-field="managerLawyerId">
              <label>主管律师 <span class="cd-required">*</span></label>
              <LawyerSelector
                v-model="editForm.managerLawyerId"
                :users="lawyerOptions"
                :placeholder="lawyerOptionsLoading ? '律师列表加载中…' : '请选择主管律师'"
                :error="editFieldErrors.managerLawyerId || lawyerOptionsError || undefined"
              />
              <div v-if="editFieldErrors.managerLawyerId" class="cd-field-error-inline">{{ editFieldErrors.managerLawyerId }}</div>
            </div>
            <div class="cd-field" :ref="registerEditFieldRef('leadLawyerId')" data-edit-field="leadLawyerId">
              <label>主办律师</label>
              <LawyerSelector
                v-model="editForm.leadLawyerId"
                :users="lawyerOptions"
                :placeholder="lawyerOptionsLoading ? '律师列表加载中…' : '请选择主办律师（选填）'"
                :error="lawyerOptionsError || undefined"
              />
            </div>
            <div class="cd-field cd-field--full" :ref="registerEditFieldRef('assistantLawyerIds')" data-edit-field="assistantLawyerIds">
              <label>协作成员</label>
              <LawyerSelector
                v-model="editForm.assistantLawyerIds"
                :users="editAssistantLawyerOptions"
                :placeholder="lawyerOptionsLoading ? '律师列表加载中…' : '请选择协作成员（可多选）'"
                :error="lawyerOptionsError || undefined"
                multiple
              />
            </div>
            <div class="cd-field" :ref="registerEditFieldRef('sourceLawyerId')" data-edit-field="sourceLawyerId">
              <label>案源人</label>
              <LawyerSelector
                v-model="editForm.sourceLawyerId"
                :users="lawyerOptions"
                :placeholder="lawyerOptionsLoading ? '律师列表加载中…' : '请选择案源人（选填）'"
                :error="lawyerOptionsError || undefined"
              />
            </div>
          </div>

          <div class="cd-edit-section-title">法院与文书</div>
          <div class="cd-edit-grid">
            <div class="cd-field" :ref="registerEditFieldRef('filingCourt')" data-edit-field="filingCourt"><label>{{ dynamicCourtLabel }}</label><input v-model="editForm.filingCourt" /></div>
            <div class="cd-field" :ref="registerEditFieldRef('relationSource')" data-edit-field="relationSource">
              <label>关联来源</label>
              <select v-model="editForm.relationSource">
                <option value="">请选择</option>
                <option v-for="option in dynamicRelationSourceOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
            </div>
            <div class="cd-field" :ref="registerEditFieldRef('triggerDocType')" data-edit-field="triggerDocType">
              <label>{{ dynamicDocLabels.docType }}</label>
              <select v-model="editForm.triggerDocType">
                <option value="">请选择</option>
                <option v-for="option in dynamicTriggerDocTypeOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
            </div>
            <div class="cd-field" :ref="registerEditFieldRef('triggerDocNo')" data-edit-field="triggerDocNo"><label>{{ dynamicDocLabels.docNo }}</label><input v-model="editForm.triggerDocNo" placeholder="如：(2024)京01执123号" /></div>
            <div class="cd-field" :class="{ 'cd-field--error': editFieldErrors.triggerDocDate }" :ref="registerEditFieldRef('triggerDocDate')" data-edit-field="triggerDocDate">
              <label>{{ dynamicDocLabels.docDate }}</label>
              <div class="cd-date-segment-wrap" @click="onEditTriggerWrapClick">
                <input
                  ref="editTriggerYearRef"
                  :value="editTriggerY"
                  class="cd-date-segment cd-date-segment--year"
                  maxlength="4"
                  inputmode="numeric"
                  placeholder="yyyy"
                  @input="onEditTriggerYearInput"
                />
                <span class="cd-date-segment-sep">/</span>
                <input
                  ref="editTriggerMonthRef"
                  :value="editTriggerM"
                  class="cd-date-segment cd-date-segment--month"
                  maxlength="2"
                  inputmode="numeric"
                  placeholder="mm"
                  @input="onEditTriggerMonthInput"
                  @keydown="onEditTriggerMonthKeydown"
                />
                <span class="cd-date-segment-sep">/</span>
                <input
                  ref="editTriggerDayRef"
                  :value="editTriggerD"
                  class="cd-date-segment cd-date-segment--day"
                  maxlength="2"
                  inputmode="numeric"
                  placeholder="dd"
                  @input="onEditTriggerDayInput"
                  @keydown="onEditTriggerDayKeydown"
                />
                <input
                  ref="editTriggerPickerRef"
                  class="cd-hidden-date-picker"
                  type="date"
                  tabindex="-1"
                  aria-hidden="true"
                  @change="onEditTriggerPicked"
                />
                <button type="button" class="cd-date-picker-btn" @click.stop="openEditTriggerPicker">日历</button>
              </div>
              <div v-if="editFieldErrors.triggerDocDate" class="cd-field-error-inline">{{ editFieldErrors.triggerDocDate }}</div>
            </div>
          </div>

          <div class="cd-edit-section-title">其他</div>
          <div class="cd-edit-grid">
            <div class="cd-field" :ref="registerEditFieldRef('relatedCaseNo')" data-edit-field="relatedCaseNo"><label>关联案号</label><input v-model="editForm.relatedCaseNo" placeholder="选填" /></div>
            <div class="cd-field cd-field--checkbox">
              <label><input type="checkbox" v-model="editForm.clientVisible" /> 客户可见</label>
            </div>
            <div class="cd-field cd-field--full" :ref="registerEditFieldRef('summary')" data-edit-field="summary"><label>案件摘要</label><textarea v-model="editForm.summary" rows="4" placeholder="录入导入摘要、争议焦点、当前执行目标等"></textarea></div>
            <div class="cd-field cd-field--full" :ref="registerEditFieldRef('specialGoals')" data-edit-field="specialGoals"><label>特殊目标</label><textarea v-model="editForm.specialGoals" rows="2" placeholder="选填"></textarea></div>
            <div class="cd-field cd-field--full" :ref="registerEditFieldRef('dueDiligenceMemo')" data-edit-field="dueDiligenceMemo"><label>尽调备忘录</label><textarea v-model="editForm.dueDiligenceMemo" rows="4" placeholder="债权债务关系梳理、初步财产摸底、律师意见等（选填）"></textarea></div>
          </div>

          <div class="cd-edit-section-title">变更原因</div>
          <div class="cd-edit-grid">
            <div class="cd-field cd-field--full" :class="{ 'cd-field--error': editFieldErrors.changeReason }" :ref="registerEditFieldRef('changeReason')" data-edit-field="changeReason">
              <label>变更原因</label>
              <input v-model="editForm.changeReason" placeholder="如：客户补充信息、风险评估调整等" maxlength="200" />
              <div v-if="editFieldErrors.changeReason" class="cd-field-error-inline">{{ editFieldErrors.changeReason }}</div>
            </div>
          </div>
        </div>
        <div class="cd-modal-actions">
          <button class="cd-btn cd-btn--secondary" @click="showEdit = false">取消</button>
          <button class="cd-btn cd-btn--primary" :disabled="editSaving" @click="saveEdit">
            {{ editSaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Close Case Modal -->
    <div v-if="showClose" class="cd-overlay" @click.self="showClose = false">
      <div class="cd-modal">
        <div class="cd-modal-header">
          <h2>结案确认</h2>
          <button class="cd-modal-close" @click="showClose = false">×</button>
        </div>
        <div class="cd-modal-body">
          <div v-if="closeError" class="cd-field-error">{{ closeError }}</div>
          <div class="cd-field">
            <label>结案原因 <span class="cd-required">*</span></label>
            <textarea v-model="closeForm.reason" rows="3" placeholder="请输入结案原因…"></textarea>
          </div>
          <div class="cd-field">
            <label>执行结果备注</label>
            <textarea v-model="closeForm.resultNote" rows="2" placeholder="可选…"></textarea>
          </div>
        </div>
        <div class="cd-modal-actions">
          <button class="cd-btn cd-btn--secondary" @click="showClose = false">取消</button>
          <button class="cd-btn cd-btn--danger" :disabled="closeSaving" @click="submitClose">
            {{ closeSaving ? '结案中…' : '确认结案' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Delete Modal -->
    <div v-if="showDelete" class="cd-overlay" @click.self="showDelete = false">
      <div class="cd-modal cd-modal--danger">
        <div class="cd-modal-header">
          <h2>永久删除案件</h2>
          <button class="cd-modal-close" @click="showDelete = false">×</button>
        </div>
        <div class="cd-modal-body">
          <div class="cd-delete-warning">
            <strong>此操作不可撤销。</strong>将永久删除案件 <strong>{{ detail?.caseNo }}</strong> 及其所有关联数据。
          </div>
          <div v-if="deleteError" class="cd-field-error">{{ deleteError }}</div>
          <div class="cd-field">
            <label>请输入案件编号 <strong>{{ detail?.caseNo }}</strong> 以确认：</label>
            <input v-model="deleteConfirmInput" :placeholder="detail?.caseNo" autocomplete="off" />
          </div>
        </div>
        <div class="cd-modal-actions">
          <button class="cd-btn cd-btn--secondary" @click="showDelete = false">取消</button>
          <button class="cd-btn cd-btn--danger" :disabled="!deleteConfirmMatch || deleteDeleting" @click="submitDelete">
            {{ deleteDeleting ? '删除中…' : '确认永久删除' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ═══════════════════════════════════════
   Command Deck Shell — DESIGN.md §7.1
   "Judicial Monolith" / Paper-on-Stone
   ═══════════════════════════════════════ */

.cd-shell {
  display: flex;
  min-height: 100vh;
  background: #f5f8ff;
  font-family: 'PingFang SC', -apple-system, BlinkMacSystemFont, sans-serif;
  color: #111c2d;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

/* ── Loading / Error ── */
.cd-loading {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: #4f6382;
  font-size: 0.875rem;
}
.cd-spinner {
  width: 28px; height: 28px;
  border: 2.5px solid rgba(196, 197, 217, 0.25);
  border-top-color: #0a66ff;
  border-radius: 50%;
  animation: cd-spin 0.7s linear infinite;
}
@keyframes cd-spin { to { transform: rotate(360deg); } }

.cd-error-page {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
}
.cd-error-card {
  background: rgba(197, 29, 19, 0.06);
  color: #c51d13;
  padding: 12px 20px;
  border-radius: 4px;
  font-size: 0.875rem;
}

/* ═══ LEFT RAIL ═══ §7.1: compact anchor rail */
.cd-rail {
  width: 192px;
  min-width: 192px;
  background: transparent;
  display: flex;
  flex-direction: column;
  padding: 10px 8px 10px 0;
  gap: 6px;
  position: sticky;
  top: 0;
  height: 100vh;
  overflow-y: auto;
  overflow-x: hidden;
  transition: width 0.2s ease, min-width 0.2s ease;
  z-index: 1;
  border-right: 1px solid rgba(17, 28, 45, 0.06);
}
.cd-rail--collapsed {
  width: 52px;
  min-width: 52px;
}

/* Badges — §5 Legal Status — compact, authoritative */
.cd-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 3px;
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.3px;
  line-height: 1.7;
  white-space: nowrap;
  text-transform: uppercase;
}
.cd-badge--STARTING { background: #0a66ff14; color: #0a66ff; }
.cd-badge--PROCESSING { background: #0a66ff1a; color: #0037d0; }
.cd-badge--STALLED { background: #f59e0b16; color: #b45309; }
.cd-badge--PAUSED { background: #4f638214; color: #4f6382; }
.cd-badge--HANDLING_TERMINATED { background: #c51d1312; color: #c51d13; }
.cd-badge--COMPLETED { background: #22c55e14; color: #15803d; }
.cd-badge--ARCHIVED { background: #4f638214; color: #4f6382; }
.cd-badge--closed { background: #22c55e14; color: #15803d; }
.cd-badge--risk-HIGH { background: #c51d1316; color: #c51d13; }
.cd-badge--risk-MEDIUM { background: #f59e0b16; color: #b45309; }
.cd-badge--risk-NORMAL { background: #22c55e14; color: #15803d; }
.cd-badge--risk-LOW { background: #4f638212; color: #4f6382; }

/* Navigation items — §7.1 Rail with active indicator */
.cd-rail-nav {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 10px 0 0;
  overflow-y: auto;
}
.cd-rail-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  height: 32px;
  background: none;
  border: none;
  border-left: 2px solid transparent;
  border-radius: 0 10px 10px 0;
  cursor: pointer;
  font-size: 0.78125rem;
  font-weight: 500;
  color: #4f6382;
  transition: all 0.15s ease;
  text-align: left;
  white-space: nowrap;
  position: relative;
}
.cd-rail-item-label {
  overflow: hidden;
  text-overflow: ellipsis;
}
.cd-rail-item:hover {
  color: #111c2d;
  background: rgba(10, 102, 255, 0.045);
}
.cd-rail-item--active {
  color: #0a66ff;
  font-weight: 700;
  background: rgba(10, 102, 255, 0.08);
  border-left-color: #0a66ff;
  box-shadow: inset 0 0 0 1px rgba(10, 102, 255, 0.08);
}
.cd-rail-item--disabled {
  opacity: 0.35;
  cursor: default;
}
.cd-rail-item-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #c4c5d9;
  flex-shrink: 0;
  transition: all 0.15s;
}
.cd-rail-item-dot--active {
  background: #0a66ff;
  box-shadow: 0 0 6px rgba(10, 102, 255, 0.3);
}
.cd-rail-badge {
  margin-left: auto;
  min-width: 16px;
  height: 16px;
  line-height: 16px;
  text-align: center;
  font-size: 9px;
  font-weight: 600;
  border-radius: 999px;
  background: #ef4444;
  color: #fff;
  padding: 0 4px;
  flex-shrink: 0;
}
.cd-rail-item-icon {
  width: 20px;
  text-align: center;
  font-size: 0.875rem;
  flex-shrink: 0;
}

/* Rail footer — operations cluster */
.cd-rail-footer {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 12px 10px 0 0;
  margin-top: 8px;
  border-top: 1px solid rgba(17, 28, 45, 0.06);
}
.cd-rail-action {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  background: rgba(255, 255, 255, 0.88);
  border: 1px solid rgba(17, 28, 45, 0.06);
  border-radius: 999px;
  font-size: 0.71875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.12s;
  color: #111c2d;
  letter-spacing: 0.05px;
}
.cd-rail-action:hover {
  background: #fff;
  border-color: rgba(10, 102, 255, 0.18);
}
.cd-rail-action--danger {
  color: #c51d13;
}
.cd-rail-action--danger:hover {
  background: rgba(197, 29, 19, 0.06);
}

.cd-rail-collapse {
  position: absolute;
  right: -12px;
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 48px;
  background: #fff;
  border: none;
  border-radius: 0 7px 7px 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 2px 0 8px rgba(10, 85, 255, 0.08);
  z-index: 2;
  opacity: 1;
  transition: background 0.15s, box-shadow 0.15s;
}
.cd-rail-collapse:hover {
  background: #eaf1ff;
  box-shadow: 2px 0 12px rgba(10, 85, 255, 0.14);
}
.cd-rail-collapse-icon {
  width: 16px;
  height: 16px;
  color: #0a66ff;
  transition: transform 0.2s;
}
.cd-rail-collapse-icon--flipped {
  transform: rotate(180deg);
}
.cd-rail-collapse:hover .cd-rail-collapse-icon {
  color: #0037d0;
}

/* ═══ MAIN STAGE ═══ §7.1 — fluid content plane */
.cd-stage {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 12px 16px 20px;
  gap: 8px;
}

.cd-stage-header {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
}
.cd-stage-header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.cd-stage-back {
  display: inline-flex;
  flex-shrink: 0;
}
.cd-stage-title {
  margin: 0;
  font-size: 1rem;
  line-height: 1.3;
  font-weight: 700;
  color: #111c2d;
  letter-spacing: 0.1px;
}
.cd-stage-case-ref {
  font-size: 0.6875rem;
  color: #4f6382;
  font-family: 'Manrope', monospace;
  letter-spacing: 0.4px;
  white-space: nowrap;
  font-weight: 600;
}
.cd-stage-header-right {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.6875rem;
}
.cd-stage-lifecycle,
.cd-stage-objective {
  padding: 3px 10px;
  border-radius: 3px;
  background: #eaf1ff;
  font-weight: 600;
  white-space: nowrap;
  color: #0a66ff;
  letter-spacing: 0.05px;
}

.cd-stage-content {
  flex: 1;
  min-height: 0;
  background: #fff;
  border-radius: 6px;
  padding: 20px;
  box-shadow: 0 0 8px rgba(10,85,255,0.02), 0 0 24px rgba(10,85,255,0.03);
}

.cd-placeholder {
  text-align: center;
  padding: 60px;
  color: #4f6382;
  font-size: 0.9375rem;
}

/* ═══ MODALS ═══ — §4 Composite shadows */
.cd-overlay {
  position: fixed;
  inset: 0;
  background: rgba(17, 28, 45, 0.35);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}
.cd-modal {
  background: #fff;
  border-radius: 8px;
  width: 480px;
  max-width: 92vw;
  max-height: 85vh;
  overflow-y: auto;
  box-shadow: 0 0 8px rgba(10,85,255,0.02), 0 0 24px rgba(10,85,255,0.04), 0 4px 8px rgba(10,85,255,0.06);
}
.cd-modal--wide {
  width: 680px;
}
.cd-modal--danger {
  border: 1.5px solid rgba(197, 29, 19, 0.25);
}
.cd-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 0;
}
.cd-modal-header h2 {
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 700;
}
.cd-modal-close {
  background: none;
  border: none;
  font-size: 1.25rem;
  cursor: pointer;
  color: #4f6382;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  transition: background 0.12s;
}
.cd-modal-close:hover { background: rgba(17, 28, 45, 0.06); }
.cd-modal-body { padding: 16px 20px; }
.cd-modal-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  padding: 0 20px 16px;
}

/* Fields */
.cd-field {
  margin-bottom: 12px;
}
.cd-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}
.cd-field-head label {
  margin-bottom: 0;
}
.cd-field-link-btn {
  border: none;
  background: transparent;
  color: #0a66ff;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
  white-space: nowrap;
}
.cd-field-link-btn:hover {
  text-decoration: underline;
}
.cd-field label {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  margin-bottom: 4px;
  color: #4f6382;
  letter-spacing: 0.3px;
}
.cd-field-hint {
  margin-top: 4px;
  font-size: 0.75rem;
  color: #4f6382;
}
.cd-field input,
.cd-field select,
.cd-field textarea {
  width: 100%;
  padding: 0 10px;
  height: 36px;
  border: 1px solid rgba(196, 197, 217, 0.25);
  border-radius: 4px;
  font-size: 0.875rem;
  background: #fff;
  color: #111c2d;
  box-sizing: border-box;
  font-family: inherit;
  transition: border-color 0.15s;
}
.cd-field textarea {
  height: auto;
  padding: 8px 10px;
  resize: vertical;
}
.cd-field input:focus,
.cd-field select:focus,
.cd-field textarea:focus {
  outline: none;
  border-color: #0a66ff;
  border-width: 2px;
  padding-left: 9px;
}
.cd-field-error {
  background: rgba(197, 29, 19, 0.05);
  color: #c51d13;
  padding: 8px 12px;
  border-radius: 4px;
  font-size: 0.8125rem;
  margin-bottom: 12px;
}
.cd-field--error input,
.cd-field--error select,
.cd-field--error textarea {
  border-color: rgba(197, 29, 19, 0.75);
  background: rgba(197, 29, 19, 0.02);
}
.cd-field-error-inline {
  margin-top: 4px;
  font-size: 0.75rem;
  line-height: 1.4;
  color: #c51d13;
}
.cd-required { color: #c51d13; }

.cd-cause-select {
  position: relative;
}

.cd-cause-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid rgba(196, 197, 217, 0.35);
  border-radius: 6px;
  background: #fff;
  box-shadow: 0 6px 16px rgba(17, 28, 45, 0.12);
  z-index: 20;
}

.cd-cause-option {
  width: 100%;
  border: none;
  background: #fff;
  padding: 8px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  text-align: left;
}

.cd-cause-option:hover,
.cd-cause-option--active {
  background: rgba(10, 102, 255, 0.08);
}

.cd-cause-option-name {
  font-size: 0.8125rem;
  color: #111c2d;
}

.cd-cause-empty {
  padding: 10px;
  font-size: 0.75rem;
  color: #4f6382;
}

.cd-cause-selected {
  margin-top: 4px;
  font-size: 0.75rem;
  color: #3c4a61;
}

.cd-cause-warning {
  margin-top: 4px;
  font-size: 0.75rem;
  color: #c51d13;
}

.cd-date-segment-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  border: 1px solid rgba(196, 197, 217, 0.25);
  border-radius: 4px;
  padding: 0 8px;
  background: #fff;
}

.cd-field--error .cd-date-segment-wrap {
  border-color: rgba(197, 29, 19, 0.75);
  background: rgba(197, 29, 19, 0.02);
}

.cd-date-segment {
  border: none !important;
  outline: none;
  padding: 0;
  height: 30px !important;
  min-width: 0;
  background: transparent !important;
  text-align: center;
}

.cd-date-segment--year { width: 64px !important; }
.cd-date-segment--month,
.cd-date-segment--day { width: 36px !important; }

.cd-date-segment-sep {
  color: #4f6382;
  font-size: 0.8125rem;
}

.cd-date-picker-btn {
  margin-left: auto;
  border: none;
  background: transparent;
  width: 44px;
  height: 28px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.75rem;
  color: #4f6382;
}

.cd-date-picker-btn:hover {
  background: rgba(17, 28, 45, 0.06);
}

.cd-hidden-date-picker {
  position: absolute !important;
  opacity: 0 !important;
  pointer-events: none !important;
  width: 0 !important;
  height: 0 !important;
  padding: 0 !important;
  border: 0 !important;
}

/* Edit modal grid layout */
.cd-edit-section-title {
  font-size: 0.6875rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  color: #0a66ff;
  margin: 14px 0 6px;
  padding-bottom: 4px;
  border-bottom: 1px solid rgba(10, 102, 255, 0.08);
}
.cd-edit-section-title:first-child { margin-top: 0; }
.cd-edit-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 16px;
}
.cd-edit-grid .cd-field { margin-bottom: 4px; }
.cd-field--full { grid-column: 1 / -1; }
.cd-field--checkbox {
  display: flex;
  align-items: center;
  padding-top: 18px;
}
.cd-field--checkbox label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8125rem;
  font-weight: 500;
  color: #111c2d;
  cursor: pointer;
}
.cd-field--checkbox input[type="checkbox"] {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: #0a66ff;
}

/* Buttons — §5 & §7.7 "Document Action" style */
.cd-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 0 18px;
  border-radius: 4px;
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  border: none;
  transition: opacity 0.15s, transform 0.1s;
  letter-spacing: 0.05px;
}
.cd-btn:disabled { opacity: 0.4; cursor: default; }
.cd-btn:active:not(:disabled) { transform: scale(0.98); }
.cd-btn--primary {
  background: linear-gradient(135deg, #0a66ff 0%, #39a7ff 100%);
  color: #fff;
  box-shadow: 0 1px 3px rgba(10, 102, 255, 0.2);
}
.cd-btn--primary:hover:not(:disabled) { box-shadow: 0 2px 8px rgba(10, 102, 255, 0.3); }
.cd-btn--secondary {
  background: #fff;
  color: #111c2d;
  border: 1px solid rgba(196, 197, 217, 0.25);
}
.cd-btn--secondary:hover:not(:disabled) { background: #f5f8ff; }
.cd-btn--danger {
  background: linear-gradient(135deg, #c51d13 0%, #e74c3c 100%);
  color: #fff;
  box-shadow: 0 1px 3px rgba(197, 29, 19, 0.2);
}

/* Transition modal extras */
.cd-transition-desc {
  margin: 0 0 12px;
  font-size: 0.875rem;
}
.cd-transition-targets {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.cd-transition-chip {
  padding: 4px 12px;
  border: 1px solid var(--border-default, var(--ops-ghost-border));
  border-radius: var(--radius-default, 4px);
  background: var(--surface-container-lowest, #fff);
  cursor: pointer;
  font-size: 0.75rem;
  transition: all 0.12s;
}
.cd-transition-chip:hover {
  background: var(--surface-container-high, var(--ops-surface-container-high));
}
.cd-transition-chip--active {
  background: rgba(10, 102, 255, 0.1);
  border-color: var(--primary, var(--ops-primary));
  color: var(--primary, var(--ops-primary));
  font-weight: 600;
}

.cd-delete-warning {
  background: rgba(197, 29, 19, 0.06);
  padding: 12px;
  border-radius: var(--radius-default, 4px);
  font-size: 0.8125rem;
  margin-bottom: 12px;
  line-height: 1.6;
}

/* ═══ RESPONSIVE — §9.1 ═══ */
@media (max-width: 1023px) {
  .cd-rail {
    width: 52px;
    min-width: 52px;
    padding: 8px 0;
    border-right: none;
  }
  .cd-rail-nav { padding: 0; }
  .cd-rail-footer,
  .cd-rail-item-label { display: none; }
  .cd-rail-item { justify-content: center; padding: 0; border-left: none; }
  .cd-rail-item--active { background: rgba(10, 102, 255, 0.06); }
  .cd-stage { padding: 12px 14px 16px; }
}

@media (max-width: 767px) {
  .cd-shell { flex-direction: column; }
  .cd-rail {
    width: 100%;
    min-width: 100%;
    height: auto;
    position: relative;
    flex-direction: row;
    padding: 8px;
    border-right: none;
    overflow-x: auto;
    overflow-y: hidden;
  }
  .cd-rail-nav {
    flex-direction: row;
    gap: 2px;
    padding: 0;
  }
  .cd-rail-item { padding: 0 10px; }
  .cd-rail-footer,
  .cd-rail-collapse { display: none; }
  .cd-stage-back {
    display: inline-flex;
    max-width: 100%;
  }
  .cd-stage-header-left {
    align-items: flex-start;
    flex-direction: column;
    gap: 6px;
  }
  .cd-stage { padding: 8px 12px 12px; }
  .cd-stage-content { padding: 12px; }
  .cd-modal--wide {
    width: 96vw;
  }
  .cd-edit-grid {
    grid-template-columns: 1fr;
    gap: 8px;
  }
}
</style>
