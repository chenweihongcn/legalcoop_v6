<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fundApi, type FundSummary, type FundTransaction, type FundAllocation, type ClaimItem, type InterestRuleSet, type InterestEvent, type PaymentApplication, type CalcRun, type CalcRunLine, type DelayInterestRule, type DelayDebtItem, type DelayPaymentEvent, type DelayPaymentEventUpdate, type DelayCalcRun, type DelayCalcLine, type DelayDueNode } from '../api/funds'
import { extractApiError } from '../composables/useApiError'
import '../styles/workbench-ledger.css'
import WorkbenchDataTable, { type WorkbenchTableColumn } from '../components/case/workbench/WorkbenchDataTable.vue'
import WorkbenchSectionShell from '../components/case/workbench/WorkbenchSectionShell.vue'
import WorkbenchStatusBadge from '../components/case/workbench/WorkbenchStatusBadge.vue'
import type { WorkbenchBadgeTone } from '../components/case/workbench/workbenchShared'
import InterestCalcView from './InterestCalcView.vue'

type FundView = 'overview' | 'receipts' | 'expenses' | 'allocations' | 'claims' | 'interest' | 'calcRuns' | 'delayInterest' | 'flow' | 'settlement' | 'calculator'

const props = defineProps<{ caseId: string; initialView?: string; initialProceedingId?: string; initialProceedingTitle?: string }>()
const emit = defineEmits<{ (e: 'refresh-detail'): void }>()
const route = useRoute()
const router = useRouter()
const summary = ref<FundSummary | null>(null)
const transactions = ref<FundTransaction[]>([])
const allocations = ref<FundAllocation[]>([])
const claimItems = ref<ClaimItem[]>([])
const ruleSets = ref<InterestRuleSet[]>([])
const interestEvents = ref<InterestEvent[]>([])
const paymentApps = ref<PaymentApplication[]>([])
const calcRuns = ref<CalcRun[]>([])
const calcRunLines = ref<CalcRunLine[]>([])
const selectedRunId = ref('')
const loading = ref(false)
const error = ref('')
const activeView = ref<FundView>('overview')
const interestExpanded = ref(false)
const toolsExpanded = ref(false)
const selectedProceedingId = ref('')
const selectedProceedingTitle = ref('')
const showTxnForm = ref(false)
const showAllocForm = ref(false)
const showClaimForm = ref(false)
const showEventForm = ref(false)
const showPaymentForm = ref(false)
const showCalcForm = ref(false)
const creating = ref(false)

const claimForm = ref({ category: 'PRINCIPAL', label: '', amount: '', rateBasis: '', rateValue: '', startDate: '', endDate: '', legalRef: '', note: '' })
const eventForm = ref({ eventType: 'TITLE_EFFECTIVE', eventDate: '', amount: '', description: '' })
const paymentForm = ref({ sourceTxnId: '', effectiveDate: '', totalAmount: '', note: '' })
const calcForm = ref({ calcDate: new Date().toISOString().substring(0, 10), ruleSetId: '' })
function createDefaultDelayRule(): DelayInterestRule {
  return {
    rule_version: 'CN_EXEC_DELAY_V1',
    daily_rate: 0.000175,
    payment_allocation_mode: 'FIFO',
    calc_rounding_mode: 'HALF_UP_2',
    lock_after_confirm: false,
    legal_relation_type: 'OTHER',
    rate_cap_mode: 'NONE',
    rate_cap_value: null,
  }
}

const delayRule = ref<DelayInterestRule>(createDefaultDelayRule())
const delayDebts = ref<DelayDebtItem[]>([])
const delayPayments = ref<DelayPaymentEvent[]>([])
const delayRuns = ref<DelayCalcRun[]>([])
const delayLines = ref<DelayCalcLine[]>([])
const delayLinesHasFx = computed(() => delayLines.value.some(ln => !!ln.original_currency))
const delayDueNodeMap = ref<Record<string, DelayDueNode[]>>({})
const delayExplanation = ref('')
const exportExplanationText = ref('')
const selectedDelayRunId = ref('')
const selectedDelayDebtId = ref('')
const showDelayDebtForm = ref(false)
const showDelayPaymentForm = ref(false)
const showDelayRuleForm = ref(false)
const showDelayDueNodeForm = ref(false)
const showDelayExplanationDrawer = ref(false)
const delayCalcForm = ref({ asOfDate: new Date().toISOString().substring(0, 10), isTrial: true })
const delayDebtForm = ref<DelayDebtItem>({
  debt_code: '',
  debt_type: 'JUDGMENT_DEBT',
  debt_name: '',
  principal_amount: 0,
  fee_amount: 0,
  penalty_amount: 0,
  other_amount: 0,
  general_interest_mode: 'FIXED',
  general_interest_amount: 0,
  general_interest_rate: null,
  title_effective_date: '',
  due_date: '',
  start_calc_date: '',
  sort_order: 0,
  claim_item_id: null,
  rate_ref_type: null,
  rate_expression: null,
  currency: 'CNY'
})
const delayPaymentForm = ref<DelayPaymentEvent>({
  event_date: new Date().toISOString().substring(0, 10),
  source_type: 'DEBTOR_PAYMENT',
  amount: 0,
  reference_no: '',
  note: ''
})
const delayDueNodeForm = ref<DelayDueNode>({
  debt_id: '',
  installment_no: 1,
  due_date: new Date().toISOString().substring(0, 10),
  amount: 0
})
const editingDelayPaymentId = ref('')
const editingDelayPaymentForm = ref<DelayPaymentEventUpdate>({
  event_date: new Date().toISOString().substring(0, 10),
  source_type: 'DEBTOR_PAYMENT',
  amount: 0,
  reference_no: '',
  note: ''
})

/* ── §3.5 settlement ── */
const settlementData = ref<{
  totalRecovery: number; totalExpenses: number; netRecovery: number;
  calculatedFee: number; formula: string;
  feeAgreement: { feeType: string; fixedAmount: number; riskRatio: number; baseFee: number; minimumFee: number; hasMinimumFee: boolean } | null;
} | null>(null)

const claimCategories = [
  { value: 'PRINCIPAL', label: '💰 本金' },
  { value: 'GENERAL_INTEREST_FIXED', label: '📊 一般利息(固定)' },
  { value: 'GENERAL_INTEREST_FLOATING', label: '📈 一般利息(浮动)' },
  { value: 'PENALTY', label: '⚠️ 违约金' },
  { value: 'CASE_FEE', label: '⚖️ 案件受理费' },
  { value: 'PRESERVATION_FEE', label: '🔒 保全费' },
  { value: 'APPRAISAL_FEE', label: '📊 评估费' },
  { value: 'AUCTION_FEE', label: '🔨 拍卖费' },
  { value: 'ANNOUNCEMENT_FEE', label: '📢 公告费' },
  { value: 'EXECUTION_FEE_ADVANCE', label: '💸 执行费垫付' },
  { value: 'LAWYER_FEE', label: '👨‍⚖️ 律师费' },
  { value: 'DELAY_INTEREST', label: '⏰ 迟延履行利息' },
  { value: 'OTHER_MONEY', label: '📎 其他' },
]
const claimCatLabels: Record<string, string> = Object.fromEntries(claimCategories.map(c => [c.value, c.label]))

const eventTypes = [
  { value: 'TITLE_EFFECTIVE', label: '📜 执行依据生效' },
  { value: 'DUE_DATE', label: '📅 履行期届满' },
  { value: 'PAYMENT', label: '💰 还款' },
  { value: 'SUSPEND', label: '⏸️ 暂停计息' },
  { value: 'RESUME', label: '▶️ 恢复计息' },
  { value: 'OFFSET_COMPLETED', label: '✅ 抵充完成' },
  { value: 'FX_LOCK', label: '🔒 汇率锁定' },
  { value: 'MANUAL_ADJUST', label: '✏️ 手动调整' },
]
const eventTypeLabels: Record<string, string> = Object.fromEntries(eventTypes.map(e => [e.value, e.label]))

const txnForm = ref({ type: 'court_transfer', amount: '', currency: 'CNY', payerName: '', referenceNo: '', note: '', status: 'PENDING', linkedStatementEntryId: '' })
const allocForm = ref({ sourceTransactionId: '', allocationType: 'to_applicant', amount: '', receiverName: '', note: '' })

// ── 流水来源类型 ──
const incomeTypes = [
  { value: 'court_transfer', label: '🏛️ 法院划拨' },
  { value: 'debtor_payment', label: '💰 被执行人主动还款' },
  { value: 'auction_proceed', label: '🔨 拍卖/变卖所得' },
  { value: 'settlement_payment', label: '🤝 和解还款' },
  { value: 'property_offset', label: '🏠 以物抵债' },
  { value: 'other_income', label: '📥 其他收入' },
]
const expenseTypes = [
  { value: 'court_fee', label: '⚖️ 法院执行费' },
  { value: 'preservation_fee', label: '🔒 保全费' },
  { value: 'appraisal_fee', label: '📊 评估/拍卖费' },
  { value: 'travel_expense', label: '🚗 差旅费' },
  { value: 'notary_fee', label: '📜 公证费' },
  { value: 'investigation_fee', label: '🔍 调查费' },
  { value: 'refund', label: '↩️ 退款' },
  { value: 'other_expense', label: '📤 其他支出' },
]
const allTxnTypes = [...incomeTypes.map(t => ({ ...t, group: '收入' })), ...expenseTypes.map(t => ({ ...t, group: '支出' }))]
const txnTypeLabels: Record<string, string> = Object.fromEntries(allTxnTypes.map(t => [t.value, t.label]))
const incomeTypeValues = new Set(incomeTypes.map(t => t.value))
const isIncome = (type: string) => incomeTypeValues.has(type)

const allocTypes = [
  { value: 'to_applicant', label: '👤 返还申请执行人' },
  { value: 'lawyer_fee', label: '💼 律师费' },
  { value: 'court_exec_fee', label: '⚖️ 法院执行费' },
  { value: 'preservation_fee', label: '🔒 保全费' },
  { value: 'appraisal_fee', label: '📊 评估/拍卖费' },
  { value: 'travel_cost', label: '🚗 差旅费' },
  { value: 'tax', label: '💲 税款' },
  { value: 'other', label: '📎 其他' },
]
const allocTypeLabels: Record<string, string> = Object.fromEntries(allocTypes.map(t => [t.value, t.label]))

const statusLabels: Record<string, string> = { PENDING: '⏳ 待确认', PENDING_CONFIRM: '🟡 待入账确认', CONFIRMED: '✅ 已确认', VOIDED: '❌ 已作废', DRAFT: '📝 草案', APPROVED: '✅ 已批准', EXECUTED: '💸 已执行', RECEIVED: '📥 已到账' }
const statusColors: Record<string, string> = { PENDING: '#ff9500', PENDING_CONFIRM: '#ff9500', CONFIRMED: '#34c759', VOIDED: '#8e8e93', DRAFT: '#8e8e93', APPROVED: '#007aff', EXECUTED: '#5856d6', RECEIVED: '#34c759' }
const advancedFundFeaturesLoaded = ref(false)
const advancedFundFeaturesLoading = ref(false)

const fmt = (n: number | undefined | null) => n != null ? `¥${Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}` : '¥0.00'

function shouldIgnoreOptionalFundFeatureError(error: unknown): boolean {
  const info = extractApiError(error)
  return info.status === 404 && info.message === '案件不存在'
}

async function loadOptionalFundFeature<T>(loader: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await loader()
  } catch (error) {
    if (shouldIgnoreOptionalFundFeatureError(error)) return fallback
    throw error
  }
}

function shouldLoadAdvancedFundFeatures(view: FundView = activeView.value): boolean {
  return ['claims', 'calcRuns', 'delayInterest', 'calculator'].includes(view)
}

function resetAdvancedFundFeatures() {
  advancedFundFeaturesLoaded.value = false
  claimItems.value = []
  calcRuns.value = []
  calcRunLines.value = []
  selectedRunId.value = ''
  delayRule.value = createDefaultDelayRule()
  delayDebts.value = []
  delayPayments.value = []
  delayRuns.value = []
  delayLines.value = []
  selectedDelayRunId.value = ''
  selectedDelayDebtId.value = ''
  delayDueNodeMap.value = {}
  delayExplanation.value = ''
  exportExplanationText.value = ''
}

async function loadAdvancedFundFeatures(options: { force?: boolean; withBusyState?: boolean } = {}) {
  const { force = false, withBusyState = true } = options
  if ((advancedFundFeaturesLoaded.value || advancedFundFeaturesLoading.value) && !force) return

  if (withBusyState) advancedFundFeaturesLoading.value = true
  try {
    const [ci, cr, dr, dd, dp, dcr] = await Promise.all([
      loadOptionalFundFeature(() => fundApi.listClaimItems(props.caseId), [] as ClaimItem[]),
      loadOptionalFundFeature(() => fundApi.listCalcRuns(props.caseId), [] as CalcRun[]),
      loadOptionalFundFeature(() => fundApi.getDelayRule(props.caseId), null as DelayInterestRule | null),
      loadOptionalFundFeature(() => fundApi.listDelayDebts(props.caseId), [] as DelayDebtItem[]),
      loadOptionalFundFeature(() => fundApi.listDelayPayments(props.caseId), [] as DelayPaymentEvent[]),
      loadOptionalFundFeature(() => fundApi.listDelayCalcRuns(props.caseId), [] as DelayCalcRun[]),
    ])

    claimItems.value = ci
    calcRuns.value = cr
    delayRule.value = dr || createDefaultDelayRule()
    delayDebts.value = dd
    if (!selectedDelayDebtId.value && dd.length && dd[0]) selectedDelayDebtId.value = String(dd[0].id || '')
    delayPayments.value = dp
    delayRuns.value = dcr
    await loadAllDueNodes()
    advancedFundFeaturesLoaded.value = true
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message
  } finally {
    if (withBusyState) advancedFundFeaturesLoading.value = false
  }
}

// ── 计算属性 ──
const executionTotalAmount = computed(() => (summary.value as any)?.executionTotalAmount ?? (summary.value as any)?.principalAmount ?? 0)
const totalReceived = computed(() => summary.value?.totalReceived ?? 0)
const recoveryRate = computed(() => {
  const backendRate = Number(summary.value?.recoveryRate)
  if (Number.isFinite(backendRate)) return Math.max(0, Math.min(Math.round(backendRate * 10) / 10, 100))
  return executionTotalAmount.value > 0 ? Math.min(Math.round(totalReceived.value / executionTotalAmount.value * 1000) / 10, 100) : 0
})
const totalExpenses = computed(() => transactions.value.filter(t => !isIncome(t.type) && t.status === 'CONFIRMED').reduce((s, t) => s + Number(t.amount), 0))
const netRecovery = computed(() => totalReceived.value - totalExpenses.value)
const totalAllocated = computed(() => summary.value?.totalAllocated ?? 0)
const unallocated = computed(() => totalReceived.value - totalAllocated.value)

watch([summary, transactions], ([summaryValue, currentTransactions]) => {
  if (!summaryValue && !currentTransactions.length) {
    settlementData.value = null
    return
  }
  settlementData.value = {
    totalRecovery: Number(summaryValue?.totalReceived || 0),
    totalExpenses: totalExpenses.value,
    netRecovery: netRecovery.value,
    calculatedFee: 0,
    formula: '',
    feeAgreement: null,
  }
}, { immediate: true })

const receiptTxns = computed(() => transactions.value.filter(t => isIncome(t.type)))
const expenseTxns = computed(() => transactions.value.filter(t => !isIncome(t.type)))
const hasCalculationHistory = computed(() => calcRuns.value.length + delayRuns.value.length)
const latestCalcRun = computed(() => calcRuns.value[0] || null)
const resultSnapshotCards = computed(() => [
  {
    key: 'execution',
    label: '当前动态标的',
    value: fmt(executionTotalAmount.value),
    tone: 'primary',
    note: advancedFundFeaturesLoaded.value
      ? (claimItems.value.length ? `含 ${claimItems.value.length} 条标的构成` : '等待补充标的构成')
      : '展开标的构成后加载明细',
  },
  {
    key: 'received',
    label: '累计已回款',
    value: fmt(totalReceived.value),
    tone: 'income',
    note: receiptTxns.value.length ? `${receiptTxns.value.length} 条回款记录` : '暂无回款记录',
  },
  {
    key: 'allocated',
    label: '已分配 / 待分配',
    value: `${fmt(totalAllocated.value)} / ${fmt(unallocated.value)}`,
    tone: 'alloc',
    note: allocations.value.length ? `${allocations.value.length} 条分配记录` : '尚无分配安排',
  },
  {
    key: 'calc',
    label: '最近计算快照',
    value: advancedFundFeaturesLoaded.value
      ? (latestCalcRun.value ? fmt(latestCalcRun.value.grandTotal) : '未生成')
      : '待加载',
    tone: 'warn',
    note: advancedFundFeaturesLoaded.value
      ? (latestCalcRun.value ? `${latestCalcRun.value.calcDate} · ${latestCalcRun.value.status === 'CONFIRMED' ? '已确认' : '预览中'}` : '工具结果未自动覆盖摘要')
      : '进入历史计算或迟延利息后加载',
  },
])
const managementPanels = computed(() => [
  { key: 'receipts' as FundView, label: '回款记录', count: receiptTxns.value.length, description: '登记到账、确认状态、查看最近回款。' },
  { key: 'allocations' as FundView, label: '分配安排', count: allocations.value.length, description: '跟踪回款去向与未分配余额。' },
  { key: 'claims' as FundView, label: '标的构成', count: claimItems.value.length, description: '维护本金、利息、费用等标的项目。' },
  { key: 'settlement' as FundView, label: '项目结算', count: settlementData.value ? 1 : 0, description: '查看净回款与律师费结算结果。' },
])
const toolPanels = computed(() => [
  { key: 'calculator' as FundView, label: '计算工具', count: hasCalculationHistory.value, description: '进入嵌入式利息计算器，试算、存档并确认采用。' },
  { key: 'calcRuns' as FundView, label: '历史计算', count: calcRuns.value.length, description: '查看试算/确认记录及明细。' },
  { key: 'delayInterest' as FundView, label: '迟延利息', count: delayRuns.value.length, description: '集中处理法定迟延利息规则与结果。' },
  { key: 'flow' as FundView, label: '资金流向图', count: 0, description: '从资金池视角查看流入、分配与支出。' },
])

function activateView(view: FundView) {
  activeView.value = view
  if (['claims', 'interest', 'calcRuns', 'delayInterest'].includes(view)) {
    interestExpanded.value = true
  }
  if (['calculator', 'calcRuns', 'delayInterest', 'flow'].includes(view)) {
    toolsExpanded.value = true
  }
}

function openPanel(view: FundView) {
  if (view === 'calculator') syncEmbeddedCalculatorTarget()
  activateView(view)
}

function syncEmbeddedCalculatorTarget() {
  selectedProceedingId.value = props.initialProceedingId || ''
  selectedProceedingTitle.value = props.initialProceedingTitle || ''
}

function syncViewQuery(view: FundView) {
  const currentTab = Array.isArray(route.query.tab) ? route.query.tab[0] : route.query.tab
  const currentView = Array.isArray(route.query.view) ? route.query.view[0] : route.query.view
  if (currentTab !== 'funds' || currentView === view) return
  router.replace({ query: { ...route.query, tab: 'funds', view } })
}

function compactLedgerLabel(raw: string | null | undefined): string {
  return String(raw || '').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+\s*/, '').trim() || '未录入'
}

function fundStatusTone(raw: string | null | undefined): WorkbenchBadgeTone {
  const code = String(raw || '').trim().toUpperCase()
  if (['CONFIRMED', 'APPROVED', 'EXECUTED', 'RECEIVED'].includes(code)) return 'success'
  if (['PENDING', 'PENDING_CONFIRM', 'DRAFT'].includes(code)) return 'warning'
  if (['VOIDED'].includes(code)) return 'danger'
  return 'gray'
}

const overviewTxnColumns: WorkbenchTableColumn[] = [
  { key: 'typeLabel', label: '类型' },
  { key: 'amount', label: '金额', width: '120px', align: 'right' },
  { key: 'status', label: '状态', width: '110px', align: 'center' },
  { key: 'date', label: '日期', width: '110px', align: 'center' },
]

const overviewAllocationColumns: WorkbenchTableColumn[] = [
  { key: 'typeLabel', label: '类型' },
  { key: 'amount', label: '金额', width: '120px', align: 'right' },
  { key: 'receiverName', label: '接收方', width: '180px', ellipsis: true },
  { key: 'date', label: '日期', width: '110px', align: 'center' },
]

const recentReceiptRows = computed(() => receiptTxns.value.slice(0, 3).map((t) => ({
  id: t.transactionId,
  typeLabel: compactLedgerLabel(txnTypeLabels[t.type] ?? t.type),
  amount: fmt(t.amount),
  status: compactLedgerLabel(statusLabels[t.status] ?? t.status),
  statusTone: fundStatusTone(t.status),
  date: t.occurredAt?.substring(0, 10) || '—',
})))

const recentExpenseRows = computed(() => expenseTxns.value.slice(0, 3).map((t) => ({
  id: t.transactionId,
  typeLabel: compactLedgerLabel(txnTypeLabels[t.type] ?? t.type),
  amount: fmt(t.amount),
  status: compactLedgerLabel(statusLabels[t.status] ?? t.status),
  statusTone: fundStatusTone(t.status),
  date: t.occurredAt?.substring(0, 10) || '—',
})))

const recentAllocationRows = computed(() => allocations.value.slice(0, 3).map((a) => ({
  id: a.allocationId,
  typeLabel: compactLedgerLabel(allocTypeLabels[a.allocationType] ?? a.allocationType),
  amount: fmt(a.amount),
  receiverName: a.receiverName || '未录入',
  date: a.createdAt?.substring(0, 10) || '—',
})))

// ── 资金流向图计算 ──
const flowData = computed(() => {
  const incomeByType: Record<string, number> = {}
  receiptTxns.value.filter(t => t.status === 'CONFIRMED').forEach(t => {
    incomeByType[t.type] = (incomeByType[t.type] || 0) + Number(t.amount)
  })
  const allocByType: Record<string, number> = {}
  allocations.value.forEach(a => {
    allocByType[a.allocationType] = (allocByType[a.allocationType] || 0) + Number(a.amount)
  })
  return { incomeByType, allocByType }
})

async function fetchAll() {
  loading.value = true; error.value = ''
  try {
    resetAdvancedFundFeatures()
    const [s, t, a, rs, ev, pa] = await Promise.all([
      fundApi.summary(props.caseId),
      fundApi.listTransactions(props.caseId),
      fundApi.listAllocations(props.caseId),
      loadOptionalFundFeature(() => fundApi.listRuleSets(props.caseId), [] as InterestRuleSet[]),
      loadOptionalFundFeature(() => fundApi.listInterestEvents(props.caseId), [] as InterestEvent[]),
      loadOptionalFundFeature(() => fundApi.listPaymentApplications(props.caseId), [] as PaymentApplication[]),
    ])
    summary.value = s; transactions.value = t; allocations.value = a
    ruleSets.value = rs; interestEvents.value = ev; paymentApps.value = pa
    if (shouldLoadAdvancedFundFeatures()) {
      await loadAdvancedFundFeatures({ force: true, withBusyState: false })
    }
  } catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

async function fetchAllAndRefreshDetail() {
  await fetchAll()
  emit('refresh-detail')
}

async function loadAllDueNodes() {
  const map: Record<string, DelayDueNode[]> = {}
  for (const debt of delayDebts.value) {
    if (!debt.id) continue
    try {
      map[debt.id] = await fundApi.listDelayDueNodes(props.caseId, debt.id)
    } catch {
      map[debt.id] = []
    }
  }
  delayDueNodeMap.value = map
}

async function saveDelayRule() {
  creating.value = true; error.value = ''
  try {
    await fundApi.saveDelayRule(props.caseId, {
      rule_version: delayRule.value.rule_version,
      daily_rate: Number(delayRule.value.daily_rate),
      payment_allocation_mode: delayRule.value.payment_allocation_mode,
      calc_rounding_mode: delayRule.value.calc_rounding_mode,
      lock_after_confirm: !!delayRule.value.lock_after_confirm,
      legal_relation_type: delayRule.value.legal_relation_type || 'OTHER',
      rate_cap_mode: delayRule.value.rate_cap_mode || 'NONE',
      rate_cap_value: delayRule.value.rate_cap_value != null ? Number(delayRule.value.rate_cap_value) : null
    })
    showDelayRuleForm.value = false
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '保存规则失败' }
  finally { creating.value = false }
}

async function createDelayDebt() {
  creating.value = true; error.value = ''
  try {
    await fundApi.createDelayDebt(props.caseId, delayDebtForm.value)
    delayDebtForm.value = {
      debt_code: '', debt_type: 'JUDGMENT_DEBT', debt_name: '', principal_amount: 0,
      fee_amount: 0, penalty_amount: 0, other_amount: 0, general_interest_mode: 'FIXED',
      general_interest_amount: 0, general_interest_rate: null, title_effective_date: '', due_date: '', start_calc_date: '', sort_order: 0,
      claim_item_id: null, rate_ref_type: null, rate_expression: null, currency: 'CNY'
    }
    showDelayDebtForm.value = false
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '新增债务失败' }
  finally { creating.value = false }
}

async function createDelayPayment() {
  creating.value = true; error.value = ''
  try {
    await fundApi.createDelayPayment(props.caseId, delayPaymentForm.value)
    delayPaymentForm.value = { event_date: new Date().toISOString().substring(0, 10), source_type: 'DEBTOR_PAYMENT', amount: 0, reference_no: '', note: '' }
    showDelayPaymentForm.value = false
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '新增回款失败' }
  finally { creating.value = false }
}

function openEditDelayPayment(p: DelayPaymentEvent) {
  if (!p.id) return
  editingDelayPaymentId.value = p.id
  editingDelayPaymentForm.value = {
    event_date: p.event_date,
    source_type: p.source_type,
    amount: Number(p.amount),
    reference_no: p.reference_no || '',
    note: p.note || ''
  }
}

async function saveEditDelayPayment() {
  if (!editingDelayPaymentId.value) return
  creating.value = true
  error.value = ''
  try {
    await fundApi.updateDelayPayment(props.caseId, editingDelayPaymentId.value, editingDelayPaymentForm.value)
    editingDelayPaymentId.value = ''
    await fetchAll()
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : '编辑回款失败'
  } finally {
    creating.value = false
  }
}

async function deleteDelayPayment(paymentId?: string) {
  if (!paymentId) return
  creating.value = true
  error.value = ''
  try {
    await fundApi.deleteDelayPayment(props.caseId, paymentId)
    await fetchAll()
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : '删除回款失败'
  } finally {
    creating.value = false
  }
}

async function createDelayDueNode() {
  if (!delayDueNodeForm.value.debt_id) {
    error.value = '请选择所属债务'
    return
  }
  creating.value = true
  error.value = ''
  try {
    await fundApi.createDelayDueNode(props.caseId, delayDueNodeForm.value.debt_id, {
      installment_no: Number(delayDueNodeForm.value.installment_no),
      due_date: delayDueNodeForm.value.due_date,
      amount: Number(delayDueNodeForm.value.amount)
    })
    delayDueNodeForm.value = {
      debt_id: delayDueNodeForm.value.debt_id,
      installment_no: Number(delayDueNodeForm.value.installment_no) + 1,
      due_date: delayDueNodeForm.value.due_date,
      amount: 0
    }
    await loadAllDueNodes()
    showDelayDueNodeForm.value = false
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : '新增履行节点失败'
  } finally {
    creating.value = false
  }
}

async function createDelayRun() {
  creating.value = true; error.value = ''
  try {
    const run = await fundApi.createDelayCalcRun(props.caseId, { asOfDate: delayCalcForm.value.asOfDate, isTrial: delayCalcForm.value.isTrial })
    await fetchAll()
    if (run.id) {
      selectedDelayRunId.value = run.id
      await loadDelayRun(run.id)
    }
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '执行计算失败' }
  finally { creating.value = false }
}

async function runDelayTrial() {
  delayCalcForm.value.isTrial = true
  await createDelayRun()
}

async function runDelayRecalculate() {
  delayCalcForm.value.isTrial = false
  await createDelayRun()
}

async function loadDelayRun(runId: string) {
  selectedDelayRunId.value = runId
  delayLines.value = await fundApi.listDelayCalcLines(props.caseId, runId)
  const exp = await fundApi.getDelayExplanation(props.caseId, runId)
  delayExplanation.value = exp.explanation
}

async function openDelayExplanationDrawer(runId: string) {
  await loadDelayRun(runId)
  exportExplanationText.value = delayExplanation.value
  showDelayExplanationDrawer.value = true
}

function exportDelayExplanation() {
  const runId = selectedDelayRunId.value || 'latest'
  const title = `delay-interest-${props.caseId}-${runId}.txt`
  const blob = new Blob([exportExplanationText.value || delayExplanation.value || ''], { type: 'text/plain;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = title
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(href)
}

async function lockDelayRun(runId: string) {
  creating.value = true; error.value = ''
  try {
    await fundApi.lockDelayCalcRun(props.caseId, runId)
    await fetchAllAndRefreshDetail()
    if (selectedDelayRunId.value === runId) await loadDelayRun(runId)
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '锁定失败' }
  finally { creating.value = false }
}

async function confirmTxn(txnId: string) {
  creating.value = true; error.value = ''
  try { await fundApi.confirmTransaction(props.caseId, txnId); await fetchAllAndRefreshDetail() }
  catch (e: unknown) { error.value = e instanceof Error ? e.message : '确认失败' }
  finally { creating.value = false }
}

async function rejectTxn(txnId: string) {
  creating.value = true; error.value = ''
  try { await fundApi.rejectTransaction(props.caseId, txnId); await fetchAllAndRefreshDetail() }
  catch (e: unknown) { error.value = e instanceof Error ? e.message : '驳回失败' }
  finally { creating.value = false }
}

async function createTxn() {
  creating.value = true; error.value = ''
  try {
    await fundApi.createTransaction(props.caseId, {
      type: txnForm.value.type, amount: parseFloat(txnForm.value.amount), currency: txnForm.value.currency,
      payerName: txnForm.value.payerName || undefined, referenceNo: txnForm.value.referenceNo || undefined,
      note: txnForm.value.note || undefined, status: txnForm.value.status,
      linkedStatementEntryId: txnForm.value.linkedStatementEntryId || undefined,
    })
    showTxnForm.value = false; txnForm.value = { type: 'court_transfer', amount: '', currency: 'CNY', payerName: '', referenceNo: '', note: '', status: 'PENDING', linkedStatementEntryId: '' }
    await fetchAllAndRefreshDetail()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建失败' }
  finally { creating.value = false }
}

async function createAlloc() {
  creating.value = true; error.value = ''
  try {
    await fundApi.createAllocation(props.caseId, {
      sourceTransactionId: allocForm.value.sourceTransactionId, allocationType: allocForm.value.allocationType,
      amount: parseFloat(allocForm.value.amount),
      receiverName: allocForm.value.receiverName, note: allocForm.value.note || undefined,
    })
    showAllocForm.value = false; allocForm.value = { sourceTransactionId: '', allocationType: 'to_applicant', amount: '', receiverName: '', note: '' }
    await fetchAllAndRefreshDetail()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建失败' }
  finally { creating.value = false }
}

async function createClaimItem() {
  creating.value = true; error.value = ''
  try {
    await fundApi.createClaimItem(props.caseId, {
      category: claimForm.value.category, label: claimForm.value.label,
      amount: parseFloat(claimForm.value.amount) as any,
      rateBasis: claimForm.value.rateBasis || undefined, rateValue: claimForm.value.rateValue ? parseFloat(claimForm.value.rateValue) as any : undefined,
      startDate: claimForm.value.startDate || undefined, endDate: claimForm.value.endDate || undefined,
      legalRef: claimForm.value.legalRef || undefined, note: claimForm.value.note || undefined,
    } as any)
    showClaimForm.value = false; claimForm.value = { category: 'PRINCIPAL', label: '', amount: '', rateBasis: '', rateValue: '', startDate: '', endDate: '', legalRef: '', note: '' }
    await fetchAllAndRefreshDetail()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建失败' }
  finally { creating.value = false }
}

async function deleteClaimItem(id: string) {
  try { await fundApi.deleteClaimItem(props.caseId, id); await fetchAllAndRefreshDetail() }
  catch (e: unknown) { error.value = e instanceof Error ? e.message : '删除失败' }
}

async function createInterestEvent() {
  creating.value = true; error.value = ''
  try {
    await fundApi.createInterestEvent(props.caseId, {
      eventType: eventForm.value.eventType, eventDate: eventForm.value.eventDate,
      amount: eventForm.value.amount ? parseFloat(eventForm.value.amount) as any : undefined,
      description: eventForm.value.description || undefined,
    } as any)
    showEventForm.value = false; eventForm.value = { eventType: 'TITLE_EFFECTIVE', eventDate: '', amount: '', description: '' }
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建失败' }
  finally { creating.value = false }
}

async function deleteInterestEvent(id: string) {
  try { await fundApi.deleteInterestEvent(props.caseId, id); await fetchAll() }
  catch (e: unknown) { error.value = e instanceof Error ? e.message : '删除失败' }
}

async function createPaymentApp() {
  creating.value = true; error.value = ''
  try {
    await fundApi.createPaymentApplication(props.caseId, {
      sourceTxnId: paymentForm.value.sourceTxnId || undefined,
      effectiveDate: paymentForm.value.effectiveDate,
      totalAmount: parseFloat(paymentForm.value.totalAmount) as any,
      note: paymentForm.value.note || undefined,
    } as any)
    showPaymentForm.value = false; paymentForm.value = { sourceTxnId: '', effectiveDate: '', totalAmount: '', note: '' }
    await fetchAllAndRefreshDetail()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建失败' }
  finally { creating.value = false }
}

async function revokePaymentApp(id: string) {
  try { await fundApi.revokePaymentApplication(props.caseId, id); await fetchAllAndRefreshDetail() }
  catch (e: unknown) { error.value = e instanceof Error ? e.message : '撤销失败' }
}

function goToInterestCalcEngine() {
  syncEmbeddedCalculatorTarget()
  activateView('calculator')
}

async function handleCalcToolRefresh() {
  await fetchAllAndRefreshDetail()
}

async function confirmCalcRun(id: string) {
  try { await fundApi.confirmCalcRun(props.caseId, id); await fetchAllAndRefreshDetail() }
  catch (e: unknown) { error.value = e instanceof Error ? e.message : '确认失败' }
}

async function loadRunLines(runId: string) {
  try {
    selectedRunId.value = runId
    calcRunLines.value = await fundApi.getCalcRunLines(props.caseId, runId)
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '加载明细失败' }
}

const totalClaimAmount = computed(() => claimItems.value.reduce((s, ci) => s + Number(ci.amount), 0))

watch(() => props.caseId, fetchAll)
watch(() => props.initialView, (v) => {
  if (v && ['overview','receipts','expenses','allocations','claims','interest','calcRuns','delayInterest','flow','settlement','calculator'].includes(v)) {
    activateView(v as FundView)
  }
}, { immediate: true })
watch(() => [props.initialProceedingId, props.initialProceedingTitle], () => {
  syncEmbeddedCalculatorTarget()
}, { immediate: true })
watch(activeView, (view) => {
  if (shouldLoadAdvancedFundFeatures(view)) {
    void loadAdvancedFundFeatures()
  }
  syncViewQuery(view)
})
onMounted(fetchAll)
</script>

<template>
  <div class="fund-tab theme-ops-density theme-workbench-ledger">
    <div v-if="error" class="error-banner">{{ error }}</div>
    <div v-if="loading" class="loading-state">加载中...</div>

    <template v-else>
      <!-- ════════ Recovery Rate Hero Banner ════════ -->
      <section class="fund-module-header">
        <div class="fund-module-copy">
          <span class="fund-module-kicker">标的与回款管理</span>
          <h3 class="fund-module-title">以结果展示和必要录入为主，计算过程收口到工具层</h3>
          <p class="fund-module-description">
            当前动态标的、回款、分配与结算统一在同一业务区管理。复杂利息计算、迟延利息与历史过程保留为辅助工具入口，不再默认展开占用主版面。
          </p>
        </div>
        <div class="fund-module-actions">
          <button class="btn-primary" @click="openPanel('overview')">查看结果总览</button>
          <button class="btn-primary fund-module-action-secondary" @click="goToInterestCalcEngine">打开计算工具</button>
        </div>
      </section>

      <section class="fund-summary-strip">
        <article v-for="card in resultSnapshotCards" :key="card.key" class="fund-summary-card" :class="`fund-summary-card--${card.tone}`">
          <span class="fund-summary-label">{{ card.label }}</span>
          <strong class="fund-summary-value">{{ card.value }}</strong>
          <span class="fund-summary-note">{{ card.note }}</span>
        </article>
      </section>

      <section class="fund-results-stage">
        <div class="fund-stage-header">
          <div>
            <span class="fund-stage-kicker">结果层</span>
            <h4 class="fund-stage-title">默认查看当前结果和必要录入</h4>
          </div>
          <div class="fund-stage-rate">
            <span class="fund-stage-rate-label">回款率</span>
            <strong class="fund-stage-rate-value">{{ recoveryRate }}%</strong>
          </div>
        </div>
        <div class="sub-nav fund-sub-nav--results">
          <button :class="{ active: activeView === 'overview' }" @click="openPanel('overview')">📊 总览</button>
          <button :class="{ active: activeView === 'receipts' }" @click="openPanel('receipts')">
            📥 回款 <span v-if="receiptTxns.length" class="nav-badge income">{{ receiptTxns.length }}</span>
          </button>
          <button :class="{ active: activeView === 'expenses' }" @click="openPanel('expenses')">
            💸 支出 <span v-if="expenseTxns.length" class="nav-badge expense">{{ expenseTxns.length }}</span>
          </button>
          <button :class="{ active: activeView === 'allocations' }" @click="openPanel('allocations')">
            📊 分配 <span v-if="allocations.length" class="nav-badge alloc">{{ allocations.length }}</span>
          </button>
          <button :class="{ active: activeView === 'settlement' }" @click="openPanel('settlement')">🧾 结算</button>
        </div>
      </section>

      <div class="accordion-section accordion-section--module">
        <button class="accordion-trigger" :class="{ open: interestExpanded }" @click="interestExpanded = !interestExpanded">
          <span class="accordion-icon">🧾</span>
          <span class="accordion-title">详细构成与必要录入</span>
          <span class="accordion-count">{{ managementPanels.reduce((sum, panel) => sum + panel.count, 0) }}</span>
          <span class="accordion-chevron" :class="{ open: interestExpanded }">▸</span>
        </button>
        <div v-if="interestExpanded" class="accordion-body">
          <div class="fund-panel-grid">
            <button v-for="panel in managementPanels" :key="panel.key" class="fund-panel-card" :class="{ 'fund-panel-card--active': activeView === panel.key }" @click="openPanel(panel.key)">
              <div class="fund-panel-card-head">
                <span class="fund-panel-card-title">{{ panel.label }}</span>
                <span class="fund-panel-card-count">{{ panel.count }}</span>
              </div>
              <p class="fund-panel-card-desc">{{ panel.description }}</p>
            </button>
          </div>
        </div>
      </div>

      <div class="accordion-section accordion-section--module">
        <button class="accordion-trigger" :class="{ open: toolsExpanded }" @click="toolsExpanded = !toolsExpanded">
          <span class="accordion-icon">🧮</span>
          <span class="accordion-title">计算工具与历史过程</span>
          <span class="accordion-count">{{ toolPanels.reduce((sum, panel) => sum + panel.count, 0) }}</span>
          <span class="accordion-chevron" :class="{ open: toolsExpanded }">▸</span>
        </button>
        <div v-if="toolsExpanded" class="accordion-body">
          <div class="fund-panel-grid fund-panel-grid--tools">
            <button v-for="panel in toolPanels" :key="panel.key" class="fund-panel-card fund-panel-card--tool" :class="{ 'fund-panel-card--active': activeView === panel.key }" @click="openPanel(panel.key)">
              <div class="fund-panel-card-head">
                <span class="fund-panel-card-title">{{ panel.label }}</span>
                <span class="fund-panel-card-count">{{ panel.count }}</span>
              </div>
              <p class="fund-panel-card-desc">{{ panel.description }}</p>
            </button>
          </div>
        </div>
      </div>

      <!-- ════════ OVERVIEW ════════ -->
      <div v-if="activeView === 'overview'" class="view-section">
        <div class="overview-grid">
          <WorkbenchSectionShell class="overview-card" kicker="回款摘要" title="最近回款" description="优先查看最近确认或待确认到账记录。" action-label="查看全部" @action="activeView = 'receipts'">
            <WorkbenchDataTable :columns="overviewTxnColumns" :rows="recentReceiptRows" empty-text="暂无回款记录">
              <template #cell-typeLabel="{ value }">
                <span class="overview-type overview-type--income">{{ value }}</span>
              </template>
              <template #cell-amount="{ value }">
                <span class="overview-amount overview-amount--income">+{{ value }}</span>
              </template>
              <template #cell-status="{ row }">
                <WorkbenchStatusBadge :label="row.status" :tone="row.statusTone" />
              </template>
            </WorkbenchDataTable>
          </WorkbenchSectionShell>

          <WorkbenchSectionShell class="overview-card" kicker="支出摘要" title="最近支出" description="用于快速识别近期费用去向与待确认支出。" action-label="查看全部" @action="activeView = 'expenses'">
            <WorkbenchDataTable :columns="overviewTxnColumns" :rows="recentExpenseRows" empty-text="暂无支出记录">
              <template #cell-typeLabel="{ value }">
                <span class="overview-type overview-type--expense">{{ value }}</span>
              </template>
              <template #cell-amount="{ value }">
                <span class="overview-amount overview-amount--expense">-{{ value }}</span>
              </template>
              <template #cell-status="{ row }">
                <WorkbenchStatusBadge :label="row.status" :tone="row.statusTone" />
              </template>
            </WorkbenchDataTable>
          </WorkbenchSectionShell>

          <WorkbenchSectionShell class="overview-card overview-card--full" kicker="分配摘要" title="最近分配" description="快速查看回款向申请执行人、律师费或其他用途的最新去向。" action-label="查看全部" @action="activeView = 'allocations'">
            <WorkbenchDataTable :columns="overviewAllocationColumns" :rows="recentAllocationRows" empty-text="暂无分配记录">
              <template #cell-typeLabel="{ value }">
                <span class="overview-type overview-type--alloc">{{ value }}</span>
              </template>
              <template #cell-amount="{ value }">
                <span class="overview-amount overview-amount--alloc">{{ value }}</span>
              </template>
            </WorkbenchDataTable>
          </WorkbenchSectionShell>
        </div>
      </div>

      <!-- ════════ RECEIPTS ════════ -->
      <div v-if="activeView === 'receipts'" class="view-section">
        <div class="section-header">
          <h4>📥 回款记录 ({{ receiptTxns.length }})</h4>
          <button class="btn-primary" @click="showTxnForm = !showTxnForm; txnForm.type = 'court_transfer'">{{ showTxnForm ? '取消' : '+ 记录回款' }}</button>
        </div>
        <div v-if="showTxnForm" class="create-form">
          <div class="form-grid">
            <div class="form-row"><label>回款来源</label>
              <select v-model="txnForm.type">
                <option v-for="t in incomeTypes" :key="t.value" :value="t.value">{{ t.label }}</option>
              </select>
            </div>
            <div class="form-row"><label>确认状态</label>
              <select v-model="txnForm.status"><option value="PENDING">⏳ 待确认</option><option value="CONFIRMED">✅ 已确认</option></select>
            </div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>金额 (¥)</label><input v-model="txnForm.amount" type="number" step="0.01" placeholder="输入回款金额" /></div>
            <div class="form-row"><label>付款方</label><input v-model="txnForm.payerName" placeholder="如：北京中院执行局" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>银行流水号/法院文号</label><input v-model="txnForm.referenceNo" placeholder="参考号" /></div>
            <div class="form-row"><label>备注</label><input v-model="txnForm.note" placeholder="备注说明" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>关联流水 (可选)</label><input v-model="txnForm.linkedStatementEntryId" placeholder="资金流水工作台条目ID" /></div>
            <div class="form-row"></div>
          </div>
          <button class="btn-primary" :disabled="creating || !txnForm.amount" @click="createTxn">{{ creating ? '提交中...' : '确认记录' }}</button>
        </div>
        <div v-if="receiptTxns.length" class="data-table">
          <div class="dt-header" style="grid-template-columns: 160px 110px 1fr 90px 130px 90px auto"><span>来源</span><span>金额</span><span>付款方</span><span>状态</span><span>参考号</span><span>日期</span><span>操作</span></div>
          <div v-for="t in receiptTxns" :key="t.transactionId" class="dt-row" :class="{ 'pending-confirm-row': t.status === 'PENDING_CONFIRM' }" style="grid-template-columns: 160px 110px 1fr 90px 130px 90px auto">
            <span><span class="type-tag income">{{ txnTypeLabels[t.type] ?? t.type }}</span></span>
            <span class="amount income-c">+{{ fmt(t.amount) }}</span>
            <span>{{ t.payerName ?? '—' }}</span>
            <span :style="{ color: statusColors[t.status] }">{{ statusLabels[t.status] ?? t.status }}</span>
            <span class="mono">{{ t.referenceNo ?? '—' }}</span>
            <span>{{ t.occurredAt?.substring(0, 10) }}</span>
            <span v-if="t.status === 'PENDING_CONFIRM'" class="action-btns">
              <button class="btn-confirm-sm" :disabled="creating" @click="confirmTxn(t.transactionId)">确认入账</button>
              <button class="btn-danger-sm" :disabled="creating" @click="rejectTxn(t.transactionId)">驳回</button>
            </span>
            <span v-else></span>
          </div>
        </div>
        <div v-else class="empty-state"><div class="empty-icon">📥</div>暂无回款记录<div class="empty-hint">点击"记录回款"添加第一笔回款</div></div>
      </div>

      <!-- ════════ EXPENSES ════════ -->
      <div v-if="activeView === 'expenses'" class="view-section">
        <div class="section-header">
          <h4>💸 费用支出 ({{ expenseTxns.length }})</h4>
          <button class="btn-primary" @click="showTxnForm = !showTxnForm; txnForm.type = 'court_fee'">{{ showTxnForm ? '取消' : '+ 记录支出' }}</button>
        </div>
        <div v-if="showTxnForm" class="create-form">
          <div class="form-grid">
            <div class="form-row"><label>支出类型</label>
              <select v-model="txnForm.type">
                <option v-for="t in expenseTypes" :key="t.value" :value="t.value">{{ t.label }}</option>
              </select>
            </div>
            <div class="form-row"><label>确认状态</label>
              <select v-model="txnForm.status"><option value="PENDING">⏳ 待确认</option><option value="CONFIRMED">✅ 已确认</option></select>
            </div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>金额 (¥)</label><input v-model="txnForm.amount" type="number" step="0.01" placeholder="支出金额" /></div>
            <div class="form-row"><label>收款方</label><input v-model="txnForm.payerName" placeholder="如：法院/公证处/差旅" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>单据号/发票号</label><input v-model="txnForm.referenceNo" placeholder="参考号" /></div>
            <div class="form-row"><label>备注</label><input v-model="txnForm.note" placeholder="备注说明" /></div>
          </div>
          <button class="btn-primary" :disabled="creating || !txnForm.amount" @click="createTxn">{{ creating ? '提交中...' : '确认记录' }}</button>
        </div>
        <div v-if="expenseTxns.length" class="data-table">
          <div class="dt-header"><span>类型</span><span>金额</span><span>收款方</span><span>状态</span><span>单据号</span><span>日期</span></div>
          <div v-for="t in expenseTxns" :key="t.transactionId" class="dt-row">
            <span><span class="type-tag expense">{{ txnTypeLabels[t.type] ?? t.type }}</span></span>
            <span class="amount expense-c">-{{ fmt(t.amount) }}</span>
            <span>{{ t.payerName ?? '—' }}</span>
            <span :style="{ color: statusColors[t.status] }">{{ statusLabels[t.status] ?? t.status }}</span>
            <span class="mono">{{ t.referenceNo ?? '—' }}</span>
            <span>{{ t.occurredAt?.substring(0, 10) }}</span>
          </div>
        </div>
        <!-- Expense summary by type -->
        <div v-if="expenseTxns.length" class="expense-summary">
          <h5>💰 费用构成</h5>
          <div class="expense-bars">
            <div v-for="et in expenseTypes.filter(t => expenseTxns.some(x => x.type === t.value))" :key="et.value" class="eb-row">
              <span class="eb-label">{{ et.label }}</span>
              <div class="eb-bar-wrap">
                <div class="eb-bar" :style="{ width: (totalExpenses > 0 ? expenseTxns.filter(x => x.type === et.value).reduce((s, x) => s + Number(x.amount), 0) / totalExpenses * 100 : 0) + '%' }"></div>
              </div>
              <span class="eb-val">{{ fmt(expenseTxns.filter(x => x.type === et.value).reduce((s, x) => s + Number(x.amount), 0)) }}</span>
            </div>
          </div>
        </div>
        <div v-if="!expenseTxns.length" class="empty-state"><div class="empty-icon">💸</div>暂无支出记录</div>
      </div>

      <!-- ════════ ALLOCATIONS ════════ -->
      <div v-if="activeView === 'allocations'" class="view-section">
        <div class="section-header">
          <h4>📊 分配方案 ({{ allocations.length }})</h4>
          <button class="btn-primary" @click="showAllocForm = !showAllocForm">{{ showAllocForm ? '取消' : '+ 新增分配' }}</button>
        </div>
        <div v-if="showAllocForm" class="create-form">
          <div class="form-grid">
            <div class="form-row"><label>来源流水</label><select v-model="allocForm.sourceTransactionId">
              <option value="">请选择已确认的回款</option>
              <option v-for="t in receiptTxns.filter(x => x.status === 'CONFIRMED')" :key="t.transactionId" :value="t.transactionId">
                {{ txnTypeLabels[t.type] }} · {{ fmt(t.amount) }} · {{ t.occurredAt?.substring(0, 10) }}
              </option>
            </select></div>
            <div class="form-row"><label>分配类型</label><select v-model="allocForm.allocationType">
              <option v-for="t in allocTypes" :key="t.value" :value="t.value">{{ t.label }}</option>
            </select></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>金额 (¥)</label><input v-model="allocForm.amount" type="number" step="0.01" placeholder="分配金额" /></div>
            <div class="form-row"><label>接收方</label><input v-model="allocForm.receiverName" placeholder="接收方名称" /></div>
          </div>
          <div class="form-row" style="margin-bottom:10px"><label>备注</label><input v-model="allocForm.note" placeholder="分配说明" style="width:100%" /></div>
          <button class="btn-primary" :disabled="creating || !allocForm.amount || !allocForm.receiverName" @click="createAlloc">{{ creating ? '提交中...' : '确认分配' }}</button>
        </div>
        <div v-if="allocations.length" class="data-table alloc-tbl">
          <div class="dt-header"><span>类型</span><span>金额</span><span>接收方</span><span>备注</span><span>日期</span></div>
          <div v-for="a in allocations" :key="a.allocationId" class="dt-row">
            <span><span class="type-tag alloc-type">{{ allocTypeLabels[a.allocationType] ?? a.allocationType }}</span></span>
            <span class="amount alloc-c">{{ fmt(a.amount) }}</span>
            <span>{{ a.receiverName }}</span>
            <span class="note-cell">{{ a.note || '—' }}</span>
            <span>{{ a.createdAt?.substring(0, 10) }}</span>
          </div>
        </div>
        <!-- Allocation pie chart -->
        <div v-if="allocations.length" class="alloc-chart">
          <h5>📊 分配构成</h5>
          <div class="alloc-pie-grid">
            <div v-for="at in allocTypes.filter(t => allocations.some(a => a.allocationType === t.value))" :key="at.value" class="ap-item">
              <div class="ap-bar-wrap">
                <div class="ap-bar" :style="{ width: (totalAllocated > 0 ? allocations.filter(a => a.allocationType === at.value).reduce((s, a) => s + Number(a.amount), 0) / totalAllocated * 100 : 0) + '%', background: getTypeColor(at.value) }"></div>
              </div>
              <span class="ap-label">{{ at.label }}</span>
              <span class="ap-val">{{ fmt(allocations.filter(a => a.allocationType === at.value).reduce((s, a) => s + Number(a.amount), 0)) }}</span>
              <span class="ap-pct">{{ totalAllocated > 0 ? Math.round(allocations.filter(a => a.allocationType === at.value).reduce((s, a) => s + Number(a.amount), 0) / totalAllocated * 100) : 0 }}%</span>
            </div>
          </div>
        </div>
        <div v-if="!allocations.length" class="empty-state"><div class="empty-icon">📊</div>暂无分配记录<div class="empty-hint">回款确认后可进行分配</div></div>
      </div>

      <!-- ════════ CLAIMS (债权明细) ════════ -->
      <div v-if="activeView === 'claims'" class="view-section">
        <div class="section-header">
          <h4>📋 债权明细 ({{ claimItems.length }}) &nbsp;<span class="summary-badge">合计: {{ fmt(totalClaimAmount) }}</span></h4>
          <button class="btn-primary" @click="showClaimForm = !showClaimForm">{{ showClaimForm ? '取消' : '+ 新增债权项' }}</button>
        </div>
        <div v-if="showClaimForm" class="create-form">
          <div class="form-grid">
            <div class="form-row"><label>债权类别</label>
              <select v-model="claimForm.category">
                <option v-for="c in claimCategories" :key="c.value" :value="c.value">{{ c.label }}</option>
              </select>
            </div>
            <div class="form-row"><label>名称</label><input v-model="claimForm.label" placeholder="如：借款本金" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>金额 (¥)</label><input v-model="claimForm.amount" type="number" step="0.01" placeholder="金额" /></div>
            <div class="form-row"><label>利率基准</label>
              <select v-model="claimForm.rateBasis">
                <option value="">不适用</option>
                <option value="FIXED">固定利率</option>
                <option value="LPR_PLUS">LPR加点</option>
                <option value="CUSTOM">自定义</option>
              </select>
            </div>
          </div>
          <div class="form-grid" v-if="claimForm.rateBasis">
            <div class="form-row"><label>利率值 (年利率小数)</label><input v-model="claimForm.rateValue" type="number" step="0.0001" placeholder="如 0.0385" /></div>
            <div class="form-row"><label>起算日</label><input v-model="claimForm.startDate" type="date" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>法律依据</label><input v-model="claimForm.legalRef" placeholder="如：合同第X条" /></div>
            <div class="form-row"><label>备注</label><input v-model="claimForm.note" placeholder="备注" /></div>
          </div>
          <button class="btn-primary" :disabled="creating || !claimForm.amount || !claimForm.label" @click="createClaimItem">{{ creating ? '提交中...' : '确认添加' }}</button>
        </div>
        <div v-if="claimItems.length" class="data-table claim-tbl">
          <div class="dt-header"><span>类别</span><span>名称</span><span>金额</span><span>利率</span><span>起算日</span><span>操作</span></div>
          <div v-for="ci in claimItems" :key="ci.id" class="dt-row">
            <span><span class="type-tag claim-tag">{{ claimCatLabels[ci.category] ?? ci.category }}</span></span>
            <span>{{ ci.label }}</span>
            <span class="amount">{{ fmt(ci.amount) }}</span>
            <span class="mono">{{ ci.rateValue ? (ci.rateValue * 100).toFixed(2) + '%' : '—' }}</span>
            <span>{{ ci.startDate ?? '—' }}</span>
            <span><button class="btn-danger-sm" @click="deleteClaimItem(ci.id)">删除</button></span>
          </div>
        </div>
        <div v-if="!claimItems.length" class="empty-state"><div class="empty-icon">📋</div>暂无债权明细<div class="empty-hint">添加本金、利息、费用等债权项</div></div>
      </div>

      <!-- ════════ INTEREST (利息事件 & 抵充) ════════ -->
      <div v-if="activeView === 'interest'" class="view-section">
        <div class="section-header">
          <h4>📐 利息事件 ({{ interestEvents.length }})</h4>
          <button class="btn-primary" @click="showEventForm = !showEventForm">{{ showEventForm ? '取消' : '+ 新增事件' }}</button>
        </div>
        <div v-if="showEventForm" class="create-form">
          <div class="form-grid">
            <div class="form-row"><label>事件类型</label>
              <select v-model="eventForm.eventType">
                <option v-for="et in eventTypes" :key="et.value" :value="et.value">{{ et.label }}</option>
              </select>
            </div>
            <div class="form-row"><label>事件日期</label><input v-model="eventForm.eventDate" type="date" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>金额 (如适用)</label><input v-model="eventForm.amount" type="number" step="0.01" placeholder="可选" /></div>
            <div class="form-row"><label>描述</label><input v-model="eventForm.description" placeholder="事件说明" /></div>
          </div>
          <button class="btn-primary" :disabled="creating || !eventForm.eventDate" @click="createInterestEvent">{{ creating ? '提交中...' : '确认添加' }}</button>
        </div>
        <div v-if="interestEvents.length" class="event-timeline">
          <div v-for="ev in interestEvents" :key="ev.id" class="event-item">
            <div class="event-dot" :class="ev.eventType === 'SUSPEND' ? 'pause' : ev.eventType === 'PAYMENT' ? 'payment' : ''"></div>
            <div class="event-content">
              <div class="event-head">
                <span class="type-tag event-tag">{{ eventTypeLabels[ev.eventType] ?? ev.eventType }}</span>
                <span class="event-date">{{ ev.eventDate }}</span>
                <span v-if="ev.amount" class="event-amount">{{ fmt(ev.amount) }}</span>
                <button class="btn-danger-sm" @click="deleteInterestEvent(ev.id)">×</button>
              </div>
              <div v-if="ev.description" class="event-desc">{{ ev.description }}</div>
            </div>
          </div>
        </div>
        <div v-if="!interestEvents.length" class="empty-state"><div class="empty-icon">📐</div>暂无利息事件<div class="empty-hint">添加执行依据生效日、履行期届满日等关键时间节点</div></div>

        <!-- Payment Applications -->
        <div class="section-divider"></div>
        <div class="section-header">
          <h4>💳 付款抵充 ({{ paymentApps.length }})</h4>
          <button class="btn-primary" @click="showPaymentForm = !showPaymentForm">{{ showPaymentForm ? '取消' : '+ 录入抵充' }}</button>
        </div>
        <div v-if="showPaymentForm" class="create-form">
          <div class="form-grid">
            <div class="form-row"><label>来源流水</label><select v-model="paymentForm.sourceTxnId">
              <option value="">无关联流水</option>
              <option v-for="t in receiptTxns.filter(x => x.status === 'CONFIRMED')" :key="t.transactionId" :value="t.transactionId">
                {{ txnTypeLabels[t.type] }} · {{ fmt(t.amount) }} · {{ t.occurredAt?.substring(0, 10) }}
              </option>
            </select></div>
            <div class="form-row"><label>生效日期</label><input v-model="paymentForm.effectiveDate" type="date" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>抵充金额 (¥)</label><input v-model="paymentForm.totalAmount" type="number" step="0.01" placeholder="金额" /></div>
            <div class="form-row"><label>备注</label><input v-model="paymentForm.note" placeholder="抵充说明" /></div>
          </div>
          <button class="btn-primary" :disabled="creating || !paymentForm.totalAmount || !paymentForm.effectiveDate" @click="createPaymentApp">{{ creating ? '提交中...' : '确认抵充' }}</button>
        </div>
        <div v-if="paymentApps.length" class="data-table">
          <div class="dt-header" style="grid-template-columns: 90px 110px 1fr 80px 80px"><span>日期</span><span>金额</span><span>备注</span><span>状态</span><span>操作</span></div>
          <div v-for="pa in paymentApps" :key="pa.id" class="dt-row" style="grid-template-columns: 90px 110px 1fr 80px 80px">
            <span>{{ pa.effectiveDate }}</span>
            <span class="amount">{{ fmt(pa.totalAmount) }}</span>
            <span class="note-cell">{{ pa.note || '—' }}</span>
            <span :style="{ color: pa.status === 'APPLIED' ? '#34c759' : '#8e8e93' }">{{ pa.status === 'APPLIED' ? '✅ 生效' : '❌ 已撤' }}</span>
            <span><button v-if="pa.status === 'APPLIED'" class="btn-danger-sm" @click="revokePaymentApp(pa.id)">撤销</button></span>
          </div>
        </div>
        <div v-if="!paymentApps.length" class="empty-state" style="padding:16px"><div class="empty-icon">💳</div>暂无抵充记录</div>
      </div>

      <div v-if="activeView === 'calculator'" class="view-section">
        <div class="section-header section-header--stacked">
          <div>
            <h4>🧮 计算工具</h4>
            <p class="section-subtitle">先试算，再选择是否确认采用；试算结果不会自动覆盖案件摘要，只有确认后才刷新详情结果。</p>
          </div>
          <button class="btn-primary fund-module-action-secondary" @click="openPanel('calcRuns')">查看历史计算</button>
        </div>
        <div class="calc-tool-callout">
          <div>
            <span class="calc-tool-callout-label">当前作用域</span>
            <strong class="calc-tool-callout-value">{{ selectedProceedingTitle || '案件级计算工具' }}</strong>
          </div>
          <span v-if="selectedProceedingId" class="calc-tool-callout-meta">程序ID：{{ selectedProceedingId }}</span>
          <span v-else class="calc-tool-callout-meta">未指定程序时，将按案件级数据进行试算</span>
        </div>
        <InterestCalcView
          embedded
          :proceedingId="selectedProceedingId"
          :proceedingTitle="selectedProceedingTitle"
          :key="'fund-calc-' + (selectedProceedingId || 'case')"
          @refresh-detail="handleCalcToolRefresh"
        />
      </div>

      <!-- ════════ CALC RUNS (利息计算) ════════ -->
      <div v-if="activeView === 'calcRuns'" class="view-section">
        <div class="section-header">
          <h4>🧮 利息计算 ({{ calcRuns.length }})</h4>
          <button class="btn-primary" @click="goToInterestCalcEngine">🧮 打开利息计算引擎</button>
        </div>

        <div v-if="calcRuns.length" class="calc-run-list">
          <div v-for="run in calcRuns" :key="run.id" class="calc-run-card" :class="{ selected: selectedRunId === run.id }" @click="loadRunLines(run.id)">
            <div class="cr-header">
              <span class="cr-date">截止 {{ run.calcDate }}</span>
              <span class="type-tag" :class="run.status === 'CONFIRMED' ? 'confirmed-tag' : 'preview-tag'">
                {{ run.status === 'CONFIRMED' ? '✅ 已确认' : '👁️ 预览' }}
              </span>
              <span v-if="(run as any).mode" class="type-tag" style="margin-left:4px; font-size:11px; opacity:0.7">{{ (run as any).mode }}</span>
              <button v-if="run.status === 'PREVIEW'" class="btn-confirm-sm" @click.stop="confirmCalcRun(run.id)">确认</button>
            </div>
            <div class="cr-metrics">
              <div class="cr-m"><span class="cr-ml">本金</span><span class="cr-mv">{{ fmt(run.totalPrincipal) }}</span></div>
              <div class="cr-m"><span class="cr-ml">利息</span><span class="cr-mv interest-c">{{ fmt(run.totalInterest) }}</span></div>
              <div class="cr-m"><span class="cr-ml">迟延利息</span><span class="cr-mv overdue-c">{{ fmt(run.totalOverdue) }}</span></div>
              <div class="cr-m"><span class="cr-ml">费用</span><span class="cr-mv">{{ fmt(run.totalFees) }}</span></div>
              <div class="cr-m" v-if="run.totalOtherMoney"><span class="cr-ml">其他款项</span><span class="cr-mv other-c">{{ fmt(run.totalOtherMoney) }}</span></div>
              <div class="cr-m"><span class="cr-ml">已付</span><span class="cr-mv paid-c">{{ fmt(run.totalPaid) }}</span></div>
              <div class="cr-m grand"><span class="cr-ml">💰 合计</span><span class="cr-mv">{{ fmt(run.grandTotal) }}</span></div>
            </div>
          </div>
        </div>

        <!-- Calc Run Lines Detail -->
        <div v-if="calcRunLines.length && selectedRunId" class="calc-lines-section">
          <h5>📊 计算明细</h5>
          <div class="data-table calc-lines-tbl">
            <div class="dt-header"><span>项目</span><span>类别</span><span>基数</span><span>利率</span><span>天数</span><span>利息</span><span>已付</span><span>未清</span></div>
            <div v-for="line in calcRunLines" :key="line.id" class="dt-row">
              <span>{{ line.label || '—' }}</span>
              <span><span class="type-tag claim-tag">{{ claimCatLabels[line.category] ?? line.category }}</span></span>
              <span class="amount">{{ fmt(line.baseAmount) }}</span>
              <span class="mono">{{ line.rateApplied ? (line.rateApplied * (line.rateApplied < 0.01 ? 10000 : 100)).toFixed(2) + (line.rateApplied < 0.01 ? '‱' : '%') : '—' }}</span>
              <span>{{ line.days ?? '—' }}</span>
              <span class="amount interest-c">{{ fmt(line.interestAmount) }}</span>
              <span class="amount paid-c">{{ fmt(line.paidAmount) }}</span>
              <span class="amount" :class="line.outstanding > 0 ? 'overdue-c' : ''">{{ fmt(line.outstanding) }}</span>
            </div>
          </div>
        </div>
        <div v-if="!calcRuns.length" class="empty-state"><div class="empty-icon">🧮</div>暂无计算记录<div class="empty-hint">点击"打开利息计算引擎"进行利息计算，结果将自动保存到此处</div></div>
      </div>

      <!-- ════════ DELAY INTEREST (迟延履行期间债务利息) ════════ -->
      <div v-if="activeView === 'delayInterest'" class="view-section">
        <div class="section-header">
          <h4>迟延履行期间债务利息（加倍利息）</h4>
          <div style="display:flex; gap:8px; align-items:center">
            <button class="btn-primary" @click="showDelayRuleForm = !showDelayRuleForm">保存</button>
            <button class="btn-primary" @click="showDelayDebtForm = !showDelayDebtForm">债务项维护</button>
            <button class="btn-primary" @click="showDelayDueNodeForm = !showDelayDueNodeForm">履行节点维护</button>
            <button class="btn-primary" @click="showDelayPaymentForm = !showDelayPaymentForm">新增回款</button>
          </div>
        </div>

        <div class="create-form">
          <div class="section-mini-title">1. 案件基础信息区</div>
          <div class="form-grid">
            <div class="form-row"><label>案件编号（case_id）</label><input :value="props.caseId" readonly /></div>
            <div class="form-row"><label>币种（currency）</label><input :value="summary?.currency || 'CNY'" readonly /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>实收总额（totalReceived）</label><input :value="fmt(summary?.totalReceived || 0)" readonly /></div>
            <div class="form-row"><label>已分配总额（totalAllocated）</label><input :value="fmt(summary?.totalAllocated || 0)" readonly /></div>
          </div>
        </div>

        <div class="create-form" v-if="showDelayRuleForm">
          <div class="section-mini-title">规则设置（InterestDelayRule）</div>
          <div class="form-grid">
            <div class="form-row"><label>规则版本</label><input v-model="delayRule.rule_version" placeholder="CN_EXEC_DELAY_V1" /></div>
            <div class="form-row"><label>固定日利率</label><input v-model="delayRule.daily_rate" type="number" step="0.000001" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>回款分配模式</label>
              <select v-model="delayRule.payment_allocation_mode">
                <option value="FIFO">FIFO（按债务顺序）</option>
              </select>
            </div>
            <div class="form-row"><label>取整规则</label>
              <select v-model="delayRule.calc_rounding_mode">
                <option value="HALF_UP_2">四舍五入到分</option>
              </select>
            </div>
          </div>
          <div class="form-row" style="margin-bottom:10px"><label><input type="checkbox" v-model="delayRule.lock_after_confirm" style="margin-right:6px" />锁定后禁止自动重算</label></div>
          <div class="form-grid">
            <div class="form-row"><label>法律关系类型</label>
              <select v-model="delayRule.legal_relation_type">
                <option value="LOAN">借贷</option>
                <option value="PURCHASE_SALE">买卖合同</option>
                <option value="CONSTRUCTION">建设工程</option>
                <option value="LABOR">劳动争议</option>
                <option value="TORT">侵权</option>
                <option value="OTHER">其他</option>
              </select>
            </div>
            <div class="form-row"><label>利率上限模式</label>
              <select v-model="delayRule.rate_cap_mode">
                <option value="NONE">不限制</option>
                <option value="LPR_4X">LPR四倍</option>
                <option value="LPR_CUSTOM_MULTIPLE">LPR自定义倍数</option>
                <option value="FIXED_CAP">固定上限</option>
              </select>
            </div>
          </div>
          <div class="form-grid" v-if="delayRule.rate_cap_mode && delayRule.rate_cap_mode !== 'NONE'">
            <div class="form-row"><label>上限值<template v-if="delayRule.rate_cap_mode === 'LPR_CUSTOM_MULTIPLE'">（倍数）</template><template v-else-if="delayRule.rate_cap_mode === 'FIXED_CAP'">（年利率）</template></label>
              <input v-model="delayRule.rate_cap_value" type="number" step="0.01" placeholder="如 4 或 0.24" />
            </div>
          </div>
          <button class="btn-primary" :disabled="creating" @click="saveDelayRule">{{ creating ? '保存中...' : '保存' }}</button>
        </div>

        <div class="create-form" v-if="showDelayDebtForm">
          <div class="section-mini-title">2. 债务项区</div>
          <div class="form-grid">
            <div class="form-row"><label>债务编码</label><input v-model="delayDebtForm.debt_code" placeholder="如 DEBT-001" /></div>
            <div class="form-row"><label>债务名称</label><input v-model="delayDebtForm.debt_name" placeholder="如 借款本金" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>本金</label><input v-model="delayDebtForm.principal_amount" type="number" step="0.01" /></div>
            <div class="form-row"><label>一般债务利息（固定额）</label><input v-model="delayDebtForm.general_interest_amount" type="number" step="0.01" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>违约金</label><input v-model="delayDebtForm.penalty_amount" type="number" step="0.01" /></div>
            <div class="form-row"><label>其他费用</label><input v-model="delayDebtForm.other_amount" type="number" step="0.01" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>文书生效日期</label><input v-model="delayDebtForm.title_effective_date" type="date" /></div>
            <div class="form-row"><label>履行期限届满日</label><input v-model="delayDebtForm.due_date" type="date" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>起算日期</label><input v-model="delayDebtForm.start_calc_date" type="date" /></div>
            <div class="form-row">
              <label>币种</label>
              <select v-model="delayDebtForm.currency">
                <option value="CNY">人民币 (CNY)</option>
                <option value="USD">美元 (USD)</option>
                <option value="EUR">欧元 (EUR)</option>
                <option value="HKD">港币 (HKD)</option>
                <option value="JPY">日元 (JPY)</option>
                <option value="GBP">英镑 (GBP)</option>
              </select>
            </div>
          </div>
          <div class="form-grid">
            <div class="form-row">
              <label>利率基准类型</label>
              <select v-model="delayDebtForm.rate_ref_type">
                <option value="">默认（跟随规则）</option>
                <option value="LPR_1Y">LPR 1年期</option>
                <option value="LPR_5Y">LPR 5年期</option>
                <option value="FIXED">固定利率</option>
                <option value="CONTRACT_RATE">合同约定利率</option>
              </select>
            </div>
            <div class="form-row"><label>利率表达式</label><input v-model="delayDebtForm.rate_expression" placeholder="如 LPR+150BP" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>关联诉请项ID</label><input v-model="delayDebtForm.claim_item_id" placeholder="可选，关联case_claim_items" /></div>
            <div class="form-row"><label>排序</label><input v-model="delayDebtForm.sort_order" type="number" step="1" /></div>
          </div>
          <button class="btn-primary" :disabled="creating || !delayDebtForm.debt_name || !delayDebtForm.debt_code" @click="createDelayDebt">{{ creating ? '提交中...' : '保存债务项' }}</button>
        </div>

        <div class="create-form" v-if="showDelayDueNodeForm">
          <div class="section-mini-title">3. 履行期限/分期节点区</div>
          <div class="form-grid">
            <div class="form-row">
              <label>所属债务（debt_id）</label>
              <select v-model="delayDueNodeForm.debt_id">
                <option value="" disabled>请选择债务项</option>
                <option v-for="d in delayDebts" :key="d.id" :value="d.id">{{ d.debt_code }} - {{ d.debt_name }}</option>
              </select>
            </div>
            <div class="form-row"><label>分期序号（installment_no）</label><input v-model="delayDueNodeForm.installment_no" type="number" min="1" /></div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>到期日（due_date）</label><input v-model="delayDueNodeForm.due_date" type="date" /></div>
            <div class="form-row"><label>分期金额（amount）</label><input v-model="delayDueNodeForm.amount" type="number" step="0.01" /></div>
          </div>
          <button class="btn-primary" :disabled="creating || !delayDueNodeForm.debt_id" @click="createDelayDueNode">{{ creating ? '提交中...' : '保存' }}</button>
        </div>

        <div class="create-form" v-if="showDelayPaymentForm">
          <div class="section-mini-title">4. 回款记录区</div>
          <div class="form-grid">
            <div class="form-row"><label>回款日期</label><input v-model="delayPaymentForm.event_date" type="date" /></div>
            <div class="form-row"><label>回款来源</label>
              <select v-model="delayPaymentForm.source_type">
                <option value="DEBTOR_PAYMENT">主动履行</option>
                <option value="COURT_TRANSFER">法院扣划</option>
                <option value="JUDICIAL_AUCTION">司法拍卖回款</option>
                <option value="PROPERTY_SALE">变卖回款</option>
                <option value="PROPERTY_OFFSET">以物抵债</option>
                <option value="OTHER">其他执行到款</option>
              </select>
            </div>
          </div>
          <div class="form-grid">
            <div class="form-row"><label>回款金额</label><input v-model="delayPaymentForm.amount" type="number" step="0.01" /></div>
            <div class="form-row"><label>凭证号</label><input v-model="delayPaymentForm.reference_no" placeholder="可选" /></div>
          </div>
          <div style="display:flex; gap:8px">
            <button class="btn-primary" :disabled="creating || !delayPaymentForm.event_date || !delayPaymentForm.amount" @click="createDelayPayment">{{ creating ? '提交中...' : '保存' }}</button>
            <button class="btn-primary" :disabled="creating || !editingDelayPaymentId" @click="saveEditDelayPayment">编辑回款</button>
          </div>
        </div>

        <div class="section-header" style="margin-top:8px">
          <h5>5. 计算结果汇总区</h5>
          <div style="display:flex; gap:8px; align-items:center">
            <input v-model="delayCalcForm.asOfDate" type="date" class="field-input" style="height:34px" />
            <button class="btn-primary" :disabled="creating || !delayDebts.length" @click="runDelayTrial">截至某日试算</button>
            <button class="btn-primary" :disabled="creating || !delayDebts.length" @click="runDelayRecalculate">重新计算</button>
          </div>
        </div>

        <div class="data-table" v-if="delayDebts.length">
          <div class="dt-header" style="grid-template-columns: 120px 1fr 100px 120px 120px 90px"><span>编码</span><span>债务名称</span><span>本金</span><span>一般利息</span><span>履行届满</span><span>排序</span></div>
          <div class="dt-row" style="grid-template-columns: 120px 1fr 100px 120px 120px 90px; cursor:pointer" v-for="d in delayDebts" :key="d.id" @click="selectedDelayDebtId = String(d.id || '')">
            <span class="mono">{{ d.debt_code }}</span>
            <span>{{ d.debt_name }}</span>
            <span class="amount">{{ fmt(d.principal_amount) }}</span>
            <span class="amount">{{ fmt(d.general_interest_amount) }}</span>
            <span>{{ d.due_date || d.title_effective_date || '—' }}</span>
            <span>{{ d.sort_order ?? 0 }}</span>
          </div>
        </div>

        <div class="data-table" v-if="selectedDelayDebtId && delayDueNodeMap[selectedDelayDebtId]?.length" style="margin-top:12px">
          <div class="dt-header" style="grid-template-columns: 120px 120px 120px"><span>债务ID</span><span>分期到期日</span><span>分期金额</span></div>
          <div class="dt-row" style="grid-template-columns: 120px 120px 120px" v-for="n in delayDueNodeMap[selectedDelayDebtId]" :key="n.id">
            <span class="mono">{{ n.debt_id }}</span>
            <span>{{ n.due_date }}</span>
            <span class="amount">{{ fmt(n.amount) }}</span>
          </div>
        </div>

        <div class="data-table" v-if="delayPayments.length" style="margin-top:12px">
          <div class="dt-header" style="grid-template-columns: 120px 140px 120px 1fr 180px"><span>回款日期</span><span>来源</span><span>金额</span><span>备注</span><span>操作</span></div>
          <div class="dt-row" style="grid-template-columns: 120px 140px 120px 1fr 180px" v-for="p in delayPayments" :key="p.id">
            <span>{{ p.event_date }}</span>
            <span>{{ p.source_type }}</span>
            <span class="amount paid-c">{{ fmt(p.amount) }}</span>
            <span>{{ p.note || '—' }}</span>
            <span style="display:flex; gap:6px">
              <button class="btn-confirm-sm" @click="openEditDelayPayment(p)">编辑回款</button>
              <button class="btn-confirm-sm" @click="deleteDelayPayment(p.id)">删除回款</button>
            </span>
          </div>
        </div>

        <div class="calc-run-list" v-if="delayRuns.length" style="margin-top:12px">
          <div v-for="r in delayRuns" :key="r.id" class="calc-run-card" :class="{ selected: selectedDelayRunId === r.id }" @click="loadDelayRun(r.id)">
            <div class="cr-header">
              <span class="cr-date">截至 {{ r.as_of_date }}</span>
              <span class="type-tag" :class="r.status === 'LOCKED' ? 'confirmed-tag' : 'preview-tag'">{{ r.status === 'LOCKED' ? '🔒 已锁定' : '👁️ 可重算' }}</span>
              <button v-if="r.status !== 'LOCKED'" class="btn-confirm-sm" @click.stop="lockDelayRun(r.id)">锁定结果</button>
              <button class="btn-confirm-sm" @click.stop="openDelayExplanationDrawer(r.id)">导出计算说明</button>
            </div>
            <div class="cr-metrics">
              <div class="cr-m"><span class="cr-ml">本金总额</span><span class="cr-mv">{{ fmt(r.principal_total) }}</span></div>
              <div class="cr-m"><span class="cr-ml">一般利息总额</span><span class="cr-mv interest-c">{{ fmt(r.general_interest_total) }}</span></div>
              <div class="cr-m"><span class="cr-ml">加倍利息总额</span><span class="cr-mv overdue-c">{{ fmt(r.doubled_interest_total) }}</span></div>
              <div class="cr-m"><span class="cr-ml">截至某日总应付</span><span class="cr-mv">{{ fmt(r.total_payable) }}</span></div>
              <div class="cr-m"><span class="cr-ml">已回款总额</span><span class="cr-mv paid-c">{{ fmt(r.total_paid) }}</span></div>
              <div class="cr-m"><span class="cr-ml">当前未清偿</span><span class="cr-mv">{{ fmt(r.outstanding_total) }}</span></div>
            </div>
          </div>
        </div>

        <div v-if="selectedDelayRunId && delayLines.length" class="calc-lines-section" style="margin-top:12px">
          <h5>6. 逐段计算明细区</h5>
          <div class="data-table calc-lines-tbl">
            <div class="dt-header" :style="{ 'grid-template-columns': delayLinesHasFx ? '70px 95px 95px 60px 120px 80px 130px 130px 80px 90px 80px 120px 1fr' : '70px 95px 95px 60px 120px 80px 130px 130px 120px 1fr' }"><span>期间序号</span><span>起始日</span><span>截止日</span><span>天数</span><span>未清偿基数</span><span>日利率</span><span>本段一般债务利息</span><span>本段加倍部分债务利息</span><template v-if="delayLinesHasFx"><span>原币种</span><span>原币金额</span><span>汇率</span></template><span>触发事件</span><span>备注</span></div>
            <div class="dt-row" :style="{ 'grid-template-columns': delayLinesHasFx ? '70px 95px 95px 60px 120px 80px 130px 130px 80px 90px 80px 120px 1fr' : '70px 95px 95px 60px 120px 80px 130px 130px 120px 1fr' }" v-for="(ln, idx) in delayLines" :key="ln.id">
              <span>{{ idx + 1 }}</span>
              <span>{{ ln.period_start }}</span>
              <span>{{ ln.period_end }}</span>
              <span>{{ ln.days }}</span>
              <span class="amount">{{ fmt(ln.unpaid_base) }}</span>
              <span>{{ (ln.daily_rate * 100).toFixed(6) }}%</span>
              <span class="amount interest-c">{{ fmt(ln.general_interest_amount) }}</span>
              <span class="amount overdue-c">{{ fmt(ln.doubled_interest_amount) }}</span>
              <template v-if="delayLinesHasFx">
                <span>{{ ln.original_currency || '—' }}</span>
                <span class="amount">{{ ln.original_amount ? fmt(ln.original_amount) : '—' }}</span>
                <span>{{ ln.fx_rate_applied || '—' }}</span>
              </template>
              <span>{{ ln.trigger_event_type || 'AS_OF_DATE' }}</span>
              <span>{{ ln.explanation || '—' }}</span>
            </div>
          </div>
        </div>

        <div v-if="showDelayExplanationDrawer" class="modal-overlay" @click.self="showDelayExplanationDrawer = false">
          <div class="modal-box" style="max-width: 860px; width: 90vw;">
            <h3 style="margin-top:0">7. 计算说明预览/导出区</h3>
            <div class="form-row" style="margin-bottom: 12px;">
              <label>计算说明</label>
              <textarea v-model="exportExplanationText" rows="14" class="field-input" style="width:100%"></textarea>
            </div>
            <div class="modal-actions">
              <button class="btn-cancel" @click="showDelayExplanationDrawer = false">关闭</button>
              <button class="btn-confirm" @click="exportDelayExplanation">导出计算说明</button>
            </div>
          </div>
        </div>

        <div v-if="!delayDebts.length" class="empty-state"><div class="empty-icon">⏱️</div>尚未录入迟延履行债务项<div class="empty-hint">请先新增债务并录入回款，再执行试算</div></div>
      </div>

      <!-- ════════ FLOW VISUALIZATION ════════ -->
      <div v-if="activeView === 'flow'" class="view-section">
        <h4 class="flow-title">🔀 资金流向图</h4>
        <div class="flow-diagram">
          <!-- Left: Sources -->
          <div class="flow-col sources">
            <div class="flow-col-title">资金来源</div>
            <div v-for="(amt, type) in flowData.incomeByType" :key="type" class="flow-node source-node">
              <span class="fn-label">{{ txnTypeLabels[type as string] || type }}</span>
              <span class="fn-amount">{{ fmt(amt as number) }}</span>
            </div>
            <div v-if="!Object.keys(flowData.incomeByType).length" class="flow-empty">暂无</div>
          </div>
          <!-- Center: Pool -->
          <div class="flow-col center-pool">
            <div class="flow-arrows">→</div>
            <div class="pool-box">
              <div class="pool-title">💰 资金池</div>
              <div class="pool-amount">{{ fmt(totalReceived) }}</div>
              <div class="pool-sub">已分配 {{ fmt(totalAllocated) }}</div>
              <div class="pool-sub pending-sub" v-if="unallocated > 0">待分配 {{ fmt(unallocated) }}</div>
            </div>
            <div class="flow-arrows">→</div>
          </div>
          <!-- Right: Distribution -->
          <div class="flow-col targets">
            <div class="flow-col-title">资金去向</div>
            <div v-for="(amt, type) in flowData.allocByType" :key="type" class="flow-node target-node">
              <span class="fn-label">{{ allocTypeLabels[type as string] || type }}</span>
              <span class="fn-amount">{{ fmt(amt as number) }}</span>
            </div>
            <div v-if="expenseTxns.filter(t => t.status === 'CONFIRMED').length" class="flow-node expense-node">
              <span class="fn-label">💸 费用支出</span>
              <span class="fn-amount expense-c">{{ fmt(totalExpenses) }}</span>
            </div>
            <div v-if="!Object.keys(flowData.allocByType).length && !expenseTxns.length" class="flow-empty">暂无</div>
          </div>
        </div>
      </div>

      <!-- §3.5 Settlement view -->
      <div v-if="activeView === 'settlement'" class="view-section">
        <h4 class="section-title">🧾 项目结算</h4>
        <div v-if="!settlementData" style="text-align:center;padding:24px;color:#94a3b8;">暂无结算数据</div>
        <div v-else class="settlement-wrap">
          <div class="sett-cards">
            <div class="sett-card">
              <span class="sett-label">回款总额</span>
              <b class="sett-val green">¥{{ fmt(settlementData.totalRecovery) }}</b>
            </div>
            <div class="sett-card">
              <span class="sett-label">支出总额</span>
              <b class="sett-val orange">¥{{ fmt(settlementData.totalExpenses) }}</b>
            </div>
            <div class="sett-card">
              <span class="sett-label">净回款</span>
              <b class="sett-val" :class="settlementData.netRecovery >= 0 ? 'green' : 'red'">¥{{ fmt(settlementData.netRecovery) }}</b>
            </div>
            <div class="sett-card highlight">
              <span class="sett-label">应收律师费</span>
              <b class="sett-val primary">¥{{ fmt(settlementData.calculatedFee) }}</b>
            </div>
          </div>
          <div v-if="settlementData.formula" class="sett-formula">
            <span class="sett-formula-label">计算公式：</span>
            <code>{{ settlementData.formula }}</code>
          </div>
          <div v-if="settlementData.feeAgreement" class="sett-agreement">
            <span class="sett-agr-label">收费模式：</span>
            <span class="sett-agr-type">{{ { FIXED:'固定收费', RISK:'风险代理', HYBRID:'混合收费', HOURLY:'计时收费' }[settlementData.feeAgreement.feeType] || settlementData.feeAgreement.feeType }}</span>
          </div>
          <div v-if="!settlementData.feeAgreement" class="sett-warn">
            ⚠ 当前仅展示已登记回款与支出结果，未配置可自动估算律师费的收费约定
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
const typeColors: Record<string, string> = {
  to_applicant: '#34c759', lawyer_fee: '#007aff', court_exec_fee: '#5856d6',
  preservation_fee: '#ff9500', appraisal_fee: '#af52de', travel_cost: '#ff6482',
  tax: '#8e8e93', other: '#a1a1a6',
}
function getTypeColor(type: string): string { return typeColors[type] || '#007aff' }
</script>

<style scoped>
.fund-tab { position: relative; }
.fund-tab.theme-ops-density { font-family: 'PingFang SC', 'Manrope', sans-serif; }
.error-banner { background: rgba(255,59,48,0.15); color: #ff3b30; padding: 8px 12px; border-radius: 6px; margin-bottom: 12px; font-size: 13px; }
.loading-state { text-align: center; padding: 40px; color: var(--color-text-secondary); font-size: 13px; }

.fund-module-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 18px 20px;
  margin-bottom: 16px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: linear-gradient(135deg, rgba(15, 76, 129, 0.08), rgba(22, 33, 62, 0.02));
}

.fund-module-copy {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 760px;
}

.fund-module-kicker,
.fund-stage-kicker {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-primary);
}

.fund-module-title,
.fund-stage-title {
  margin: 0;
  font-size: 22px;
  line-height: 1.3;
  font-weight: 800;
  color: var(--color-text);
}

.fund-module-description {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--color-text-secondary);
}

.fund-module-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.fund-module-action-secondary {
  background: rgba(15, 76, 129, 0.1);
  color: var(--color-primary);
}

.fund-module-action-secondary:hover {
  box-shadow: none;
  background: rgba(15, 76, 129, 0.16);
}

.fund-summary-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.fund-summary-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 118px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  box-shadow: 0 1px 4px rgba(10, 55, 240, 0.04);
}

.fund-summary-card--primary { border-color: rgba(15, 76, 129, 0.18); }
.fund-summary-card--income { border-color: rgba(22, 163, 74, 0.18); }
.fund-summary-card--alloc { border-color: rgba(2, 132, 199, 0.18); }
.fund-summary-card--warn { border-color: rgba(234, 88, 12, 0.18); }

.fund-summary-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--color-text-secondary);
}

.fund-summary-value {
  font-size: 22px;
  line-height: 1.25;
  font-weight: 800;
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}

.fund-summary-note {
  font-size: 12px;
  line-height: 1.5;
  color: var(--color-text-secondary);
}

.fund-results-stage {
  margin-bottom: 12px;
}

.fund-stage-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  margin-bottom: 10px;
}

.fund-stage-rate {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.fund-stage-rate-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.fund-stage-rate-value {
  font-size: 28px;
  font-weight: 800;
  color: #15803d;
  font-variant-numeric: tabular-nums;
}

.fund-sub-nav--results {
  margin-bottom: 8px;
}

.accordion-section--module {
  margin-bottom: 12px;
}

.fund-panel-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.fund-panel-grid--tools {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.fund-panel-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
}

.fund-panel-card:hover {
  border-color: rgba(15, 76, 129, 0.24);
  transform: translateY(-1px);
}

.fund-panel-card--tool {
  background: linear-gradient(180deg, rgba(15, 76, 129, 0.04), rgba(15, 76, 129, 0.01));
}

.fund-panel-card--active {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px rgba(15, 76, 129, 0.12);
}

.fund-panel-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.fund-panel-card-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text);
}

.fund-panel-card-count {
  min-width: 24px;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(15, 76, 129, 0.08);
  color: var(--color-primary);
  font-size: 11px;
  font-weight: 700;
  text-align: center;
}

.fund-panel-card-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--color-text-secondary);
}

.section-header--stacked {
  align-items: flex-start;
  gap: 12px;
}

.section-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--color-text-secondary);
}

.calc-tool-callout {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 12px 14px;
  margin-bottom: 12px;
  border-radius: 10px;
  border: 1px solid rgba(15, 76, 129, 0.12);
  background: rgba(15, 76, 129, 0.04);
}

.calc-tool-callout-label {
  display: block;
  margin-bottom: 4px;
  font-size: 11px;
  font-weight: 700;
  color: var(--color-text-secondary);
}

.calc-tool-callout-value {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text);
}

.calc-tool-callout-meta {
  font-size: 12px;
  color: var(--color-text-secondary);
}

/* ── Hero Banner ── */
.hero-banner { display: flex; align-items: center; gap: 28px; background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%); border-radius: 6px; padding: 24px 28px; margin-bottom: 16px; color: #fff; box-shadow: 0 2px 8px rgba(10,55,240,0.04); }
.hero-left { text-align: center; min-width: 120px; }
.hero-rate-ring { position: relative; width: 100px; height: 100px; margin: 0 auto 6px; }
.rate-svg { width: 100%; height: 100%; }
.rate-text { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
.rate-number { font-size: 28px; font-weight: 800; color: #34c759; }
.rate-pct { font-size: 14px; font-weight: 600; color: #34c759; margin-top: 6px; }
.hero-label { font-size: 12px; color: rgba(255,255,255,0.6); font-weight: 600; }
.hero-right { flex: 1; }
.hero-metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.hm { display: flex; flex-direction: column; gap: 2px; }
.hm-label { font-size: 11px; color: rgba(255,255,255,0.5); font-weight: 600; }
.hm-val { font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; color: rgba(255,255,255,0.95); }
.income-c { color: #34c759 !important; }
.expense-c { color: #ff6482 !important; }
.alloc-c { color: #64d2ff !important; }
.pending-c { color: #ffd60a !important; }

/* ── Sub-navigation ── */
.sub-nav { display: flex; gap: 4px; margin-bottom: 16px; background: var(--color-layer, var(--color-bg)); border-radius: 6px; padding: 4px; }
.sub-nav button { flex: 1; padding: 8px 12px; border: none; background: transparent; border-radius: 4px; cursor: pointer; font-size: 13px; font-weight: 600; color: var(--color-text-secondary); transition: all 0.15s; display: flex; align-items: center; justify-content: center; gap: 6px; }
.sub-nav button:hover { background: var(--color-surface); }
.sub-nav button.active { background: var(--color-surface); color: var(--color-text); box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
.nav-badge { font-size: 10px; padding: 1px 5px; border-radius: 4px; font-weight: 700; }
.nav-badge.income { background: rgba(52,199,89,0.12); color: #34c759; }
.nav-badge.expense { background: rgba(255,100,130,0.12); color: #ff6482; }
.nav-badge.alloc { background: rgba(0,122,255,0.12); color: #007aff; }

/* ── Accordion ── */
.accordion-section { margin-bottom: 8px; }
.accordion-trigger { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 12px; border: none; background: var(--color-surface, #fff); border-radius: 6px; cursor: pointer; font-size: 13px; font-weight: 700; color: var(--color-text-secondary); transition: all 0.15s; }
.accordion-trigger:hover { background: rgba(0,55,208,0.04); }
.accordion-trigger.open { color: var(--color-text); }
.accordion-icon { font-size: 14px; }
.accordion-title { flex: 1; text-align: left; }
.accordion-count { font-size: 10px; padding: 1px 6px; border-radius: 4px; background: rgba(0,55,208,0.08); color: var(--color-primary, #0037d0); font-weight: 700; }
.accordion-chevron { font-size: 12px; transition: transform 0.2s; }
.accordion-chevron.open { transform: rotate(90deg); }
.accordion-body { padding: 4px 0 8px; }
.accordion-sub-nav { display: flex; gap: 4px; padding: 4px; background: var(--color-layer, var(--color-bg)); border-radius: 8px; }
.accordion-sub-nav button { flex: 1; padding: 6px 10px; border: none; background: transparent; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 600; color: var(--color-text-secondary); transition: all 0.15s; display: flex; align-items: center; justify-content: center; gap: 4px; }
.accordion-sub-nav button:hover { background: var(--color-surface); }
.accordion-sub-nav button.active { background: var(--color-surface); color: var(--color-text); box-shadow: 0 1px 3px rgba(0,0,0,0.04); }

/* ── Overview Grid ── */
.overview-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.overview-card--full { grid-column: span 2; }
.overview-type { font-size: 12px; font-weight: 600; }
.overview-type--income { color: #15803d; }
.overview-type--expense { color: #c2410c; }
.overview-type--alloc { color: var(--wb-primary, #0f4c81); }
.overview-amount { font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
.overview-amount--income { color: #15803d; }
.overview-amount--expense { color: #c2410c; }
.overview-amount--alloc { color: var(--wb-primary, #0f4c81); }

/* ── Section ── */
.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.section-header h4 { font-size: 15px; font-weight: 700; margin: 0; }
.btn-primary { background: var(--color-primary); color: #fff; border: none; border-radius: 6px; padding: 6px 14px; cursor: pointer; font-size: 13px; font-weight: 600; transition: all 0.15s; }
.btn-primary:hover { transform: translateY(-1px); box-shadow: 0 2px 8px rgba(88,86,214,0.2); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

/* ── Form ── */
.create-form { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 6px; padding: 14px; margin-bottom: 14px; box-shadow: 0 1px 4px rgba(10,55,240,0.04); }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 8px; }
.form-row { display: flex; flex-direction: column; gap: 3px; }
.form-row label { font-size: 11px; color: var(--color-text-secondary); font-weight: 600; }
.form-row input, .form-row select { padding: 6px 10px; border: 1px solid var(--color-border); border-radius: 6px; background: var(--color-layer, var(--color-bg)); color: var(--color-text); font-size: 13px; font-family: inherit; }

/* ── Data Table ── */
.data-table { border: 1px solid var(--color-border); border-radius: 8px; overflow: hidden; }
.dt-header { display: grid; grid-template-columns: 160px 110px 1fr 90px 130px 90px; padding: 8px 12px; background: var(--color-surface); font-size: 11px; font-weight: 700; color: var(--color-text-secondary); border-bottom: 1px solid var(--color-border); }
.alloc-tbl .dt-header { grid-template-columns: 150px 110px 1fr 1fr 90px; }
.dt-row { display: grid; grid-template-columns: 160px 110px 1fr 90px 130px 90px; padding: 8px 12px; font-size: 12px; border-bottom: 1px solid var(--color-border); align-items: center; }
.alloc-tbl .dt-row { grid-template-columns: 150px 110px 1fr 1fr 90px; }
.dt-row:last-child { border-bottom: none; }
.dt-row:hover { background: rgba(0,0,0,0.01); }
.type-tag { padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.type-tag.income { background: rgba(52,199,89,0.12); color: #34c759; }
.type-tag.expense { background: rgba(255,100,130,0.12); color: #ff6482; }
.type-tag.alloc-type { background: rgba(0,122,255,0.1); color: #007aff; }
.alloc-tag { background: rgba(0,122,255,0.08); color: #007aff; font-size: 11px; }
.amount { font-weight: 600; font-variant-numeric: tabular-nums; }
.mono { font-family: monospace; font-size: 11px; color: var(--color-text-secondary); }
.note-cell { font-size: 11px; color: var(--color-text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* ── Expense Summary Bars ── */
.expense-summary { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 6px; padding: 14px 16px; margin-top: 14px; box-shadow: 0 1px 4px rgba(10,55,240,0.04); }
.expense-summary h5 { font-size: 13px; font-weight: 700; margin: 0 0 10px; }
.expense-bars { display: flex; flex-direction: column; gap: 8px; }
.eb-row { display: grid; grid-template-columns: 120px 1fr 90px; gap: 10px; align-items: center; font-size: 12px; }
.eb-label { font-size: 11px; }
.eb-bar-wrap { height: 14px; background: rgba(0,0,0,0.04); border-radius: 7px; overflow: hidden; }
.eb-bar { height: 100%; background: linear-gradient(90deg, #ff6482, #ff3b30); border-radius: 7px; transition: width 0.5s; min-width: 3px; }
.eb-val { font-weight: 600; font-variant-numeric: tabular-nums; font-size: 12px; text-align: right; }

/* ── Alloc Chart Bars ── */
.alloc-chart { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 6px; padding: 14px 16px; margin-top: 14px; box-shadow: 0 1px 4px rgba(10,55,240,0.04); }
.alloc-chart h5 { font-size: 13px; font-weight: 700; margin: 0 0 10px; }
.alloc-pie-grid { display: flex; flex-direction: column; gap: 8px; }
.ap-item { display: grid; grid-template-columns: 1fr 120px 80px 40px; gap: 10px; align-items: center; font-size: 12px; }
.ap-bar-wrap { height: 14px; background: rgba(0,0,0,0.04); border-radius: 7px; overflow: hidden; }
.ap-bar { height: 100%; border-radius: 7px; transition: width 0.5s; min-width: 3px; }
.ap-label { font-size: 11px; }
.ap-val { font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
.ap-pct { font-size: 11px; color: var(--color-text-secondary); text-align: right; }

/* ── Flow Diagram ── */
.flow-title { font-size: 15px; font-weight: 700; margin: 0 0 16px; }
.flow-diagram { display: grid; grid-template-columns: 1fr auto 1fr; gap: 0; min-height: 200px; }
.flow-col { display: flex; flex-direction: column; gap: 6px; }
.flow-col-title { font-size: 12px; font-weight: 700; color: var(--color-text-secondary); margin-bottom: 8px; text-align: center; }
.flow-node { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 8px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; }
.source-node { border-left: 3px solid #34c759; }
.target-node { border-right: 3px solid #007aff; }
.expense-node { border-right: 3px solid #ff6482; }
.fn-label { font-size: 11px; font-weight: 600; }
.fn-amount { font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
.center-pool { align-items: center; justify-content: center; padding: 0 16px; }
.flow-arrows { font-size: 24px; color: var(--color-text-secondary); opacity: 0.3; text-align: center; }
.pool-box { background: linear-gradient(135deg, rgba(52,199,89,0.08), rgba(0,122,255,0.06)); border: 2px solid rgba(52,199,89,0.3); border-radius: 12px; padding: 16px 20px; text-align: center; min-width: 140px; }
.pool-title { font-size: 13px; font-weight: 700; margin-bottom: 4px; }
.pool-amount { font-size: 20px; font-weight: 800; color: #34c759; font-variant-numeric: tabular-nums; }
.pool-sub { font-size: 11px; color: var(--color-text-secondary); margin-top: 2px; }
.pending-sub { color: #ff9500; font-weight: 600; }
.flow-empty { text-align: center; padding: 20px; color: var(--color-text-secondary); font-size: 12px; }

/* ── Empty State ── */
.empty-state { text-align: center; padding: 40px; color: var(--color-text-secondary); font-size: 13px; }
.empty-icon { font-size: 36px; margin-bottom: 8px; }
.empty-hint { font-size: 11px; margin-top: 4px; opacity: 0.6; }

/* ── New badge colors ── */
.nav-badge.claim { background: rgba(175,82,222,0.12); color: #af52de; }
.nav-badge.interest { background: rgba(255,149,0,0.12); color: #ff9500; }
.nav-badge.calc { background: rgba(90,200,250,0.12); color: #5ac8fa; }
.nav-badge.delay { background: rgba(255,59,48,0.12); color: #ff3b30; }

/* ── Claim table ── */
.claim-tbl .dt-header { grid-template-columns: 140px 1fr 110px 80px 90px 60px; }
.claim-tbl .dt-row { grid-template-columns: 140px 1fr 110px 80px 90px 60px; }
.type-tag.claim-tag { background: rgba(175,82,222,0.1); color: #af52de; }
.summary-badge { font-size: 12px; font-weight: 600; color: var(--color-primary); }
.btn-danger-sm { background: rgba(255,59,48,0.1); color: #ff3b30; border: none; border-radius: 4px; padding: 2px 8px; cursor: pointer; font-size: 11px; font-weight: 600; }

/* ── Pending confirm row ── */
.pending-confirm-row { background: rgba(255,149,0,0.04); border-left: 3px solid #ff9500; }
.action-btns { display: flex; gap: 4px; align-items: center; }
.btn-confirm-sm { background: rgba(52,199,89,0.1); color: #34c759; border: none; border-radius: 4px; padding: 2px 8px; cursor: pointer; font-size: 11px; font-weight: 600; }
.btn-confirm-sm:hover { background: rgba(52,199,89,0.2); }
.btn-danger-sm:hover { background: rgba(255,59,48,0.2); }

/* ── Interest event timeline ── */
.event-timeline { display: flex; flex-direction: column; gap: 0; padding-left: 16px; border-left: 2px solid var(--color-border); margin: 12px 0; }
.event-item { display: flex; gap: 12px; padding: 8px 0; position: relative; }
.event-dot { width: 10px; height: 10px; border-radius: 50%; background: #007aff; margin-top: 4px; flex-shrink: 0; position: relative; left: -21px; }
.event-dot.pause { background: #ff9500; }
.event-dot.payment { background: #34c759; }
.event-content { flex: 1; margin-left: -10px; }
.event-head { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.type-tag.event-tag { background: rgba(0,122,255,0.08); color: #007aff; }
.event-date { color: var(--color-text-secondary); font-size: 11px; }
.event-amount { font-weight: 600; font-variant-numeric: tabular-nums; }
.event-desc { font-size: 11px; color: var(--color-text-secondary); margin-top: 2px; }
.section-divider { border-top: 1px dashed var(--color-border); margin: 16px 0; }

/* ── Calc runs ── */
.calc-run-list { display: flex; flex-direction: column; gap: 10px; }
.calc-run-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 14px 16px; cursor: pointer; transition: all 0.15s; }
.calc-run-card:hover { border-color: var(--color-primary); }
.calc-run-card.selected { border-color: var(--color-primary); box-shadow: 0 0 0 2px rgba(0,122,255,0.15); }
.cr-header { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.cr-date { font-size: 13px; font-weight: 700; }
.type-tag.preview-tag { background: rgba(255,149,0,0.1); color: #ff9500; }
.type-tag.confirmed-tag { background: rgba(52,199,89,0.1); color: #34c759; }
.btn-confirm-sm { background: #34c759; color: #fff; border: none; border-radius: 4px; padding: 3px 10px; cursor: pointer; font-size: 11px; font-weight: 600; margin-left: auto; }
.btn-confirm-sm:hover { background: #30d158; }
.cr-metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 16px; }
.cr-m { display: flex; justify-content: space-between; font-size: 12px; }
.cr-m.grand { grid-column: span 3; border-top: 1px solid var(--color-border); padding-top: 6px; margin-top: 2px; font-size: 14px; font-weight: 700; }
.cr-ml { color: var(--color-text-secondary); }
.cr-mv { font-weight: 600; font-variant-numeric: tabular-nums; }
.interest-c { color: #ff9500 !important; }
.overdue-c { color: #ff3b30 !important; }
.paid-c { color: #34c759 !important; }
.other-c { color: #af52de !important; }

.section-mini-title { font-size: 12px; font-weight: 700; color: var(--color-text-secondary); margin-bottom: 8px; letter-spacing: 0.2px; }

.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1400;
}

.modal-box {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 10px;
  padding: 14px;
}

.modal-actions { display: flex; justify-content: flex-end; gap: 8px; }

.btn-cancel {
  border: 1px solid var(--color-border);
  background: transparent;
  color: var(--color-text);
  border-radius: 6px;
  padding: 6px 12px;
  cursor: pointer;
}

.btn-confirm {
  border: none;
  background: var(--color-primary);
  color: #fff;
  border-radius: 6px;
  padding: 6px 12px;
  cursor: pointer;
}

.calc-lines-section { margin-top: 16px; }
.calc-lines-section h5 { font-size: 13px; font-weight: 700; margin: 0 0 8px; }
.calc-lines-tbl .dt-header { grid-template-columns: 1fr 100px 90px 70px 50px 90px 80px 90px; }
.calc-lines-tbl .dt-row { grid-template-columns: 1fr 100px 90px 70px 50px 90px 80px 90px; }
.calc-prereq { background: rgba(255,149,0,0.08); border: 1px solid rgba(255,149,0,0.2); border-radius: 8px; padding: 10px 14px; margin-bottom: 10px; font-size: 12px; color: #ff9500; }
.calc-prereq ul { margin: 4px 0 0 16px; padding: 0; }
.calc-prereq li { margin: 2px 0; }

@media (max-width: 768px) {
  .fund-module-header,
  .fund-stage-header,
  .calc-tool-callout,
  .section-header--stacked {
    flex-direction: column;
    align-items: stretch;
  }

  .fund-summary-strip,
  .fund-panel-grid,
  .fund-panel-grid--tools,
  .sett-cards {
    grid-template-columns: 1fr;
  }

  .fund-stage-rate {
    align-items: flex-start;
  }

  .hero-banner { flex-direction: column; }
  .hero-metrics { grid-template-columns: repeat(2, 1fr); }
  .overview-grid { grid-template-columns: 1fr; }
  .overview-card--full { grid-column: span 1; }
  .sub-nav { flex-wrap: wrap; }
  .cr-metrics { grid-template-columns: repeat(2, 1fr); }
  .cr-m.grand { grid-column: span 2; }
}

/* §3.5 Settlement */
.settlement-wrap { padding: 8px 0; }
.sett-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
.sett-card { border: 1px solid var(--color-border, #e2e8f0); border-radius: 10px; padding: 14px; text-align: center; background: var(--color-surface, #fff); }
.sett-card.highlight { border-color: var(--color-primary, #5856d6); background: linear-gradient(135deg, #f0f4ff, #eff6ff); }
.sett-label { display: block; font-size: 11px; color: var(--color-text-secondary, #64748b); margin-bottom: 6px; }
.sett-val { display: block; font-size: 18px; font-variant-numeric: tabular-nums; }
.sett-val.green { color: #16a34a; }
.sett-val.orange { color: #ea580c; }
.sett-val.red { color: #dc2626; }
.sett-val.primary { color: var(--color-primary, #5856d6); }
.sett-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; margin-bottom: 10px; font-size: 12px; }
.sett-formula-label { color: #64748b; font-weight: 500; }
.sett-formula code { background: #e2e8f0; padding: 2px 6px; border-radius: 4px; font-size: 12px; }
.sett-agreement { font-size: 12px; color: #64748b; }
.sett-agr-label { font-weight: 500; }
.sett-agr-type { color: var(--color-primary, #5856d6); font-weight: 600; }
.sett-warn { background: #fffbeb; border: 1px solid #fbbf24; border-radius: 8px; padding: 10px 14px; font-size: 12px; color: #92400e; }
</style>
