<script setup lang="ts">
/**
 * InterestCalcView — 利息计算引擎主页面
 * 案件金额层的动态计算引擎，绑定案件维度
 * 全功能单模式：金额构成 → 迟延配置 → 回款与事件 → 计算结果
 */
import { ref, computed, watch, watchEffect, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fundApi } from '../api/funds'
import { caseApi } from '../api/cases'
import { extractApiError } from '../composables/useApiError'
import type {
  CalcRun, RateIndexEntry,
} from '../api/funds'
import {
  type AmountCategory, type AmountLineItem,
  type AmountValueType, type DelayInterestStartConfig,
  type DelayInterestRateConfig, type DelayRateScheme,
  type RepaymentRecord, type CalcResultSummary,
  type TimelineEvent, type TimelineEventType,
  type CalcPeriodLine,
  type GeneralInterestConfig,
  type CaseType, type CaseTypeTemplate,
  type RateCapMode, type InterestCalcMethod, type AutoLegalConfig,
  type AmountSourceMode,
  AMOUNT_CATEGORY_LABELS, TIMELINE_EVENT_LABELS,
  DEFAULT_OFFSET_ORDER, LPR_INDEX_LABELS,
  DOUBLE_INTEREST_DAILY_RATE, DOUBLE_BASE_RULES,
  CASE_TYPE_TEMPLATES, RATE_CAP_LABELS,
  INTEREST_CALC_METHOD_LABELS, BASE_REDUCE_MODE_LABELS,
  PBOC_LOAN_TENOR_LABELS,
  LPR_REFORM_DATE, PRIVATE_LENDING_NEW_RULE_DATE, CIVIL_CODE_DATE,
} from '../types/interest-calc'
import { computeGeneralInterest } from '../utils/interest-calc-engine'
import type { RateEntry } from '../utils/interest-calc-engine'
import AmountComposition from '../components/interest/AmountComposition.vue'
import InterestConfigPanel from '../components/interest/InterestConfigPanel.vue'
import RepaymentEventPanel from '../components/interest/RepaymentEventPanel.vue'
import CalcResultPanel from '../components/interest/CalcResultPanel.vue'
import BusinessBackButton from '../components/common/BusinessBackButton.vue'
import type { JudgmentPattern } from '../components/interest/types'

const props = withDefaults(defineProps<{ embedded?: boolean; proceedingId?: string; proceedingTitle?: string }>(), { embedded: false, proceedingId: '', proceedingTitle: '' })
const emit = defineEmits<{ (e: 'refresh-detail'): void }>()

const route = useRoute()
const router = useRouter()
const caseId = computed(() => (route.params.caseId ? String(route.params.caseId) : ''))
const isStandaloneToolMode = computed(() => !props.embedded && (route.name === 'ToolsInterestCalc' || route.path === '/app/tools/interest-calc'))
const exportScopeId = computed(() => caseId.value || 'TOOL')
type EntrySource = 'tools' | 'battle'
const entrySource = computed<EntrySource>(() => (String(route.query.source || '') === 'battle' ? 'battle' : 'tools'))
const entrySourceLabel = computed(() => (entrySource.value === 'battle' ? '执行盘快捷入口' : '统一工具入口'))

// ── State ──
const loading = ref(false)
const error = ref('')
const calculating = ref(false)

// ── Phase 1: 案件类型引导 + 计算截止日 ──
const selectedCaseType = ref<CaseType | ''>('')
const showGuide = ref(false)
const asOfDate = ref(fmtDate(new Date()))

/** 快捷日期按钮 */
function setAsOfToday() { asOfDate.value = fmtDate(new Date()) }
function setAsOfMonthEnd() {
  const d = new Date(); d.setDate(0) // last day of prev month
  asOfDate.value = fmtDate(d)
}
function setAsOfQuarterEnd() {
  const d = new Date()
  const q = Math.floor(d.getMonth() / 3)
  const qEnd = new Date(d.getFullYear(), q * 3, 0)
  asOfDate.value = fmtDate(qEnd)
}
function setAsOfYearEnd() {
  const d = new Date(new Date().getFullYear() - 1, 11, 31)
  asOfDate.value = fmtDate(d)
}

/** 选择案件类型并预填模板 */
function applyCaseTypeTemplate(tpl: CaseTypeTemplate) {
  selectedCaseType.value = tpl.type
  showGuide.value = false
  // 预填一般利率配置
  generalInterestConfig.value.scheme = tpl.defaultScheme
  if (tpl.defaultAnnualRate != null) generalInterestConfig.value.annualRate = tpl.defaultAnnualRate
  if (tpl.defaultMultiple != null) generalInterestConfig.value.lprMultiple = tpl.defaultMultiple
  // 利率上限
  generalInterestConfig.value.rateCap = tpl.defaultRateCap
  // 复利
  generalInterestConfig.value.compoundEnabled = tpl.compoundDefault || false
  if (tpl.compoundPeriod) generalInterestConfig.value.compoundPeriod = tpl.compoundPeriod
  // AUTO_LEGAL 配置
  if (tpl.defaultScheme === 'AUTO_LEGAL') {
    generalInterestConfig.value.autoLegalConfig = {
      pbocTenor: 'PBOC_LOAN_1Y',
      lprTenor: 'LPR_1Y',
      multiple: tpl.defaultMultiple || 1,
      switchDate: LPR_REFORM_DATE,
    }
  }
  // 预填金额行
  const firstAmountLine = amountLines.value[0]
  if (amountLines.value.length === 1 && firstAmountLine && !firstAmountLine.amount) {
    amountLines.value = tpl.defaultCategories.map((cat, i) => ({
      id: String(Date.now() + i),
      category: cat,
      label: AMOUNT_CATEGORY_LABELS[cat] || cat,
      amount: 0, valueType: 'EXACT' as AmountValueType,
      inDelayBase: DOUBLE_BASE_RULES[cat] === 'AUTO_INCLUDE',
      note: '', sortOrder: i + 1,
      sourceMode: 'MANUAL' as const,
    }))
  }
}

function skipGuide() { showGuide.value = false }
function toggleGuide() { showGuide.value = !showGuide.value }

// 点击外部关闭模板下拉
function closeTplDropdown(e: MouseEvent) {
  const el = (e.target as HTMLElement).closest('.ic-tpl-dropdown')
  if (!el) showGuide.value = false
}
onMounted(() => document.addEventListener('click', closeTplDropdown))
onUnmounted(() => document.removeEventListener('click', closeTplDropdown))

// ── Collapsible sections ──
const repaymentsExpanded = ref(false)
const timelineExpanded = ref(false)

// ── Layer 2: Amount Structure ──
const amountLines = ref<AmountLineItem[]>([
  { id: '1', category: 'PRINCIPAL', label: '本金', amount: 0, valueType: 'EXACT', inDelayBase: true, note: '', sortOrder: 1, sourceMode: 'MANUAL' },
])

function addAmountLine(cat: AmountCategory = 'PRINCIPAL') {
  const id = String(Date.now())
  const rule = DOUBLE_BASE_RULES[cat]
  amountLines.value.push({
    id, category: cat,
    label: AMOUNT_CATEGORY_LABELS[cat] || '新项目',
    amount: 0, valueType: 'EXACT',
    inDelayBase: rule === 'AUTO_INCLUDE',
    note: '', sortOrder: amountLines.value.length + 1,
    sourceMode: 'MANUAL',
  })
}
function removeAmountLine(idx: number) {
  if (amountLines.value.length <= 1) return
  amountLines.value.splice(idx, 1)
}

// ── Computed subtotals ──
const principalTotal = computed(() =>
  amountLines.value.filter(l => l.category === 'PRINCIPAL').reduce((s, l) => s + (l.amount || 0), 0)
)
const generalInterestTotal = computed(() =>
  amountLines.value.filter(l => l.category.startsWith('GENERAL_INTEREST')).reduce((s, l) => s + (l.amount || 0), 0)
)
const penaltyTotal = computed(() =>
  amountLines.value.filter(l => l.category === 'PENALTY').reduce((s, l) => s + (l.amount || 0), 0)
)
const feesTotal = computed(() =>
  amountLines.value.filter(l => ['CASE_FEE', 'PRESERVATION_FEE', 'APPRAISAL_FEE', 'AUCTION_FEE', 'ANNOUNCEMENT_FEE', 'EXECUTION_FEE_ADVANCE', 'LAWYER_FEE'].includes(l.category))
    .reduce((s, l) => s + (l.amount || 0), 0)
)
const delayBaseTotal = computed(() =>
  amountLines.value.filter(l => l.inDelayBase).reduce((s, l) => s + (l.amount || 0), 0)
)
/** 两分法：加倍部分基数 = 自动纳入项 + 手动勾选的律师费/执行费 */
const doubleBaseTotal = computed(() =>
  amountLines.value.filter(l => {
    const rule = DOUBLE_BASE_RULES[l.category]
    if (rule === 'AUTO_INCLUDE') return true
    if (rule === 'MANUAL_DEFAULT_EXCLUDE') return l.inDelayBase
    return false
  }).reduce((s, l) => s + (l.amount || 0), 0)
)
const allLinesTotal = computed(() =>
  amountLines.value.reduce((s, l) => s + (l.amount || 0), 0)
)
const hasEstimates = computed(() => amountLines.value.some(l => l.valueType === 'ESTIMATE' && l.amount > 0))

// ── Layer 3: Delay Interest Config ──
const delayStartConfig = ref<DelayInterestStartConfig>({
  deriveMode: 'AUTO',
  effectiveDate: '',
  autoFulfillDays: 15,
  fulfillmentDeadline: '',
  delayStartDate: '',
})

const delayRateConfig = ref<DelayInterestRateConfig>({
  scheme: 'DAILY_RATE',
  dailyRate: 1.75,     // 日万分之1.75 = 年约6.39%
  lprTenor: 'LPR_1Y',
  lprMultiple: 1,
})

// ── 两分法：一般债务利息配置 ──
const generalInterestConfig = ref<GeneralInterestConfig>({
  scheme: 'FIXED_ANNUAL',
  annualRate: 6.0,
  lprTenor: 'LPR_1Y',
  lprMultiple: 1,
  startDate: '',
  endDate: '',
  rateCap: 'NONE',
  calcMethod: 'DAILY',
  baseReduceMode: 'FIXED',
  compoundEnabled: false,
  compoundPeriod: 'MONTHLY',
  hasOverdueRate: false,
  contractEndDate: '',
  autoLegalConfig: {
    pbocTenor: 'PBOC_LOAN_1Y',
    lprTenor: 'LPR_1Y',
    multiple: 1,
    switchDate: LPR_REFORM_DATE,
  },
})

// ── PBOC贷款基准利率 ──
const pbocLoanRates = ref<Record<string, RateIndexEntry[]>>({})

async function loadPbocRates() {
  const tenors = ['PBOC_LOAN_6M', 'PBOC_LOAN_1Y', 'PBOC_LOAN_1_3Y', 'PBOC_LOAN_3_5Y', 'PBOC_LOAN_5Y_PLUS']
  const results = await Promise.all(tenors.map(t => fundApi.listRateIndex(t).catch((): RateIndexEntry[] => [])))
  tenors.forEach((t, i) => { pbocLoanRates.value[t] = results[i] ?? [] })
}

// Auto-derive delay start date
watch([() => delayStartConfig.value.effectiveDate, () => delayStartConfig.value.autoFulfillDays, () => delayStartConfig.value.deriveMode], () => {
  if (delayStartConfig.value.deriveMode !== 'AUTO') return
  if (!delayStartConfig.value.effectiveDate) return
  const base = new Date(delayStartConfig.value.effectiveDate)
  if (isNaN(base.getTime())) return
  base.setDate(base.getDate() + delayStartConfig.value.autoFulfillDays)
  delayStartConfig.value.fulfillmentDeadline = fmtDate(base)
  base.setDate(base.getDate() + 1) // 次日起算
  delayStartConfig.value.delayStartDate = fmtDate(base)
}, { immediate: true })

// ── Layer 4: Repayments ──
const repayments = ref<RepaymentRecord[]>([])

function addRepayment() {
  repaymentsExpanded.value = true
  repayments.value.push({
    id: String(Date.now()),
    date: fmtDate(new Date()),
    amount: 0,
    offsetMode: 'AUTO',
    offsets: [],
    note: '',
  })
}
function removeRepayment(idx: number) { repayments.value.splice(idx, 1) }

function addManualOffset(rep: RepaymentRecord) {
  rep.offsets.push({ target: 'PRINCIPAL', amount: 0 })
}
function removeOffset(rep: RepaymentRecord, idx: number) { rep.offsets.splice(idx, 1) }

const totalPaid = computed(() => repayments.value.reduce((s, r) => s + (r.amount || 0), 0))

// ── Layer 4b: Timeline Events ──
const timelineEvents = ref<TimelineEvent[]>([])

function addTimelineEvent(type: string = 'SUSPEND') {
  timelineExpanded.value = true
  timelineEvents.value.push({
    id: String(Date.now()),
    type: type as TimelineEventType,
    startDate: '',
    endDate: '',
    pauseDelayInterest: true,
    reason: '',
    note: '',
  })
}
function removeTimelineEvent(idx: number) { timelineEvents.value.splice(idx, 1) }

// ── Layer 5: Calculation Result ──
const calcResult = ref<{
  calcScope?: string
  summary: CalcResultSummary
  delayPeriods: CalcPeriodLine[]
  generalInterestPeriods?: CalcPeriodLine[]
  doubleInterestPeriods?: CalcPeriodLine[]
  outstandingBreakdown: Array<{
    category: AmountCategory; label: string; original: number; paid: number; outstanding: number; valueType: AmountValueType
  }>
} | null>(null)

const calcHistoryRuns = ref<CalcRun[]>([])
const activeRunId = ref<string | null>(null)

// ── Toast notification ──
const toastMsg = ref('')
const toastType = ref<'success' | 'error'>('success')
const toastVisible = ref(false)
function showToast(msg: string, type: 'success' | 'error' = 'success', duration = 3000) {
  toastMsg.value = msg
  toastType.value = type
  toastVisible.value = true
  if (duration > 0) setTimeout(() => { toastVisible.value = false }, duration)
}
function closeToast() { toastVisible.value = false }

// ── LPR Rates ──
const lprRates = ref<RateIndexEntry[]>([])
const lprRates5Y = ref<RateIndexEntry[]>([])

function parsePositiveNumber(raw: unknown): number | null {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}

function applyEntryContextPrefill() {
  const principalSeed = parsePositiveNumber(route.query.principal)
  if (principalSeed != null) {
    const principalLine = amountLines.value.find(l => l.category === 'PRINCIPAL')
    if (principalLine && !(principalLine.amount > 0)) {
      principalLine.amount = principalSeed
      if (!principalLine.label || principalLine.label === AMOUNT_CATEGORY_LABELS.PRINCIPAL) {
        principalLine.label = '本金（来自案件标的）'
      }
    }
  }
}

// ── Init ──
onMounted(async () => {
  loading.value = true
  error.value = ''
  try {
    if (!isStandaloneToolMode.value && caseId.value) {
      // 先校验案件存在性，避免无效 caseId 被下游接口“空数组”静默吞掉。
      await caseApi.getCaseDetail(caseId.value)

      const [claims, runs, rates, rates5y] = await Promise.all([
        fundApi.listClaimItems(caseId.value),
        fundApi.listCalcRuns(caseId.value, props.proceedingId || undefined),
        fundApi.listLprRates('LPR_1Y').catch(() => []),
        fundApi.listLprRates('LPR_5Y').catch(() => []),
      ])
      // Populate amounts from existing claims
      if (claims.length > 0) {
        amountLines.value = claims.map((c, i): AmountLineItem => ({
          id: c.id,
          category: (c.category || 'PRINCIPAL') as AmountCategory,
          label: c.label || AMOUNT_CATEGORY_LABELS[c.category as AmountCategory] || c.category,
          amount: c.amount || 0,
          valueType: 'EXACT' as AmountValueType,
          inDelayBase: (DOUBLE_BASE_RULES[c.category as AmountCategory] === 'AUTO_INCLUDE') || (DOUBLE_BASE_RULES[c.category as AmountCategory] === 'MANUAL_DEFAULT_EXCLUDE' && !!c.inDelayBase),
          rateBasis: c.rateBasis || undefined,
          rateValue: c.rateValue || undefined,
          note: c.note || '',
          sortOrder: c.sortOrder || i + 1,
          sourceMode: (c.sourceMode === 'ENGINE' ? 'ENGINE' : 'MANUAL') as AmountSourceMode,
          titleSourceType: (c.titleSourceType as AmountLineItem['titleSourceType']) || null,
          titleSourceNo: c.titleSourceNo || null,
          sourceReference: (c.sourceReference as AmountLineItem['sourceReference']) || {},
        }))
        showGuide.value = false
      }
      calcHistoryRuns.value = runs
      lprRates.value = rates
      lprRates5Y.value = rates5y
    } else {
      const [rates, rates5y] = await Promise.all([
        fundApi.listLprRates('LPR_1Y').catch(() => []),
        fundApi.listLprRates('LPR_5Y').catch(() => []),
      ])
      lprRates.value = rates
      lprRates5Y.value = rates5y
      calcHistoryRuns.value = []
    }
    applyEntryContextPrefill()
    loadJudgmentPatterns()
    loadPbocRates()
  } catch (e: unknown) {
    error.value = extractApiError(e).message || '加载失败'
  } finally {
    loading.value = false
  }
})

// ── Perform local calculation ──
async function performCalc() {
  if (isStandaloneToolMode.value || !caseId.value) {
    performCalcLocal()
    return
  }
  calculating.value = true
  try {
    const result = await fundApi.calcUnified(caseId.value, {
      asOfDate: asOfDate.value || fmtDate(new Date()),
      amountLines: amountLines.value.filter(l => (l.amount || 0) > 0).map(l => ({
        category: l.category,
        label: l.label,
        amount: l.amount,
        valueType: l.valueType,
        inDelayBase: l.inDelayBase,
        rateValue: l.rateValue || 0,
        startDate: l.startDate || null,
        sourceMode: l.sourceMode || 'MANUAL',
      })),
      delayStartConfig: delayStartConfig.value,
      delayRateConfig: delayRateConfig.value,
      generalInterestConfig: generalInterestConfig.value,
      doubleBaseTotal: doubleBaseTotal.value,
      repayments: repayments.value.map(r => ({
        id: r.id, date: r.date, amount: r.amount,
        offsetMode: r.offsetMode,
        offsets: r.offsets.map(o => ({ target: o.target, amount: o.amount })),
      })),
      timelineEvents: timelineEvents.value,
      hasEstimates: hasEstimates.value,
      persist: false,
      proceedingId: props.proceedingId || undefined,
    })
    calcResult.value = {
      calcScope: result.calcScope || 'ESTIMATION',
      summary: result.summary,
      delayPeriods: result.delayPeriods || [],
      generalInterestPeriods: result.generalInterestPeriods || [],
      doubleInterestPeriods: result.doubleInterestPeriods || [],
      outstandingBreakdown: result.outstandingBreakdown || [],
    }
  } catch (e: any) {
    console.error('Server calc failed, falling back to local', e)
    performCalcLocal()
  } finally {
    calculating.value = false
  }
}

/** 构建 LPR 利率条目（供 computeGeneralInterest 使用） */
function buildLprEntries(): RateEntry[] {
  const gConf = generalInterestConfig.value
  const tenor = gConf.lprTenor || 'LPR_1Y'
  return (tenor === 'LPR_5Y' ? lprRates5Y.value : lprRates.value)
    .map(r => ({ effectiveDate: r.effectiveDate.includes('T') ? r.effectiveDate.slice(0, 10) : r.effectiveDate, rateValue: r.rateValue }))
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))
}

/** 构建 PBOC 利率条目（供 computeGeneralInterest 使用） */
function buildPbocEntries(): RateEntry[] {
  const gConf = generalInterestConfig.value
  const pbocTenor = gConf.autoLegalConfig?.pbocTenor || 'PBOC_LOAN_1Y'
  return (pbocLoanRates.value[pbocTenor] || [])
    .map(r => ({ effectiveDate: r.effectiveDate.includes('T') ? r.effectiveDate.slice(0, 10) : r.effectiveDate, rateValue: r.rateValue }))
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))
}

// ── 实时响应式：ENGINE 模式自动计算一般利息 ──
const autoGeneralInterest = ref<{ total: number; periods: CalcPeriodLine[]; summaryNote: string } | null>(null)

watchEffect(() => {
  // 只要有 ENGINE 模式的一般利息行或利率/本金发生变化，立即重算
  const engineGiLines = amountLines.value.filter(l => l.category.startsWith('GENERAL_INTEREST') && l.sourceMode === 'ENGINE')
  // 优先取 generalInterestConfig.startDate，其次取行级 line.startDate
  const lineStartDate = engineGiLines.find(l => l.startDate)?.startDate || ''
  const effectiveStartDate = generalInterestConfig.value.startDate || lineStartDate
  if (!engineGiLines.length && !effectiveStartDate) {
    autoGeneralInterest.value = null
    return
  }
  const lprArr = buildLprEntries()
  const pbocArr = buildPbocEntries()
  if (principalTotal.value <= 0) {
    autoGeneralInterest.value = { total: 0, periods: [], summaryNote: '本金为0' }
    // 回写到 ENGINE 行
    for (const line of amountLines.value) {
      if (line.category.startsWith('GENERAL_INTEREST') && line.sourceMode === 'ENGINE') {
        line.autoCalcAmount = 0
        line.autoCalcNote = '本金为0'
      }
    }
    return
  }
  const giResult = computeGeneralInterest({
    config: generalInterestConfig.value,
    principalTotal: principalTotal.value,
    lprEntries: lprArr,
    pbocEntries: pbocArr,
    repayments: repayments.value,
    startDateFallback: effectiveStartDate,
    asOfDate: asOfDate.value || fmtDate(new Date()),
  })
  autoGeneralInterest.value = { total: giResult.total, periods: giResult.periods, summaryNote: giResult.summaryNote }
  // 回写到所有 ENGINE 模式的一般利息行
  for (const line of amountLines.value) {
    if (line.category.startsWith('GENERAL_INTEREST') && line.sourceMode === 'ENGINE') {
      line.autoCalcAmount = giResult.total
      line.autoCalcNote = giResult.summaryNote
      line.amount = giResult.total  // ENGINE 模式下直接同步金额
    }
  }
})

/** Local fallback calc — 两分法 (general interest + double interest) */
function performCalcLocal() {
  const asOf = asOfDate.value || fmtDate(new Date())
  const breakdown = amountLines.value.filter(l => (l.amount || 0) > 0).map(l => ({
    category: l.category, label: l.label, original: l.amount || 0, paid: 0, outstanding: l.amount || 0, valueType: l.valueType,
  }))

  // ── 回款冲抵（法释〔2014〕8号第四条：费用→一般利息→本金→加倍利息）──
  for (const rep of repayments.value) {
    const repAmt = rep.amount || 0
    if (repAmt <= 0) continue
    if (rep.offsetMode === 'MANUAL') {
      for (const off of rep.offsets) {
        const offAmt = off.amount || 0
        const line = breakdown.find(b => b.category === off.target && b.outstanding > 0)
        if (line) { const apply = Math.min(offAmt, line.outstanding); line.paid += apply; line.outstanding -= apply }
      }
    } else {
      let remaining = repAmt
      for (const cat of DEFAULT_OFFSET_ORDER) {
        if (remaining <= 0) break
        const line = breakdown.find(b => b.category === cat && b.outstanding > 0)
        if (line) { const apply = Math.min(remaining, line.outstanding); line.paid += apply; line.outstanding -= apply; remaining -= apply }
      }
    }
  }

  const startDate = delayStartConfig.value.delayStartDate
  const suspensions = timelineEvents.value
    .filter(e => e.pauseDelayInterest && e.startDate)
    .map(e => ({ start: new Date(e.startDate), end: e.endDate ? new Date(e.endDate) : new Date(asOf) }))
    .sort((a, b) => a.start.getTime() - b.start.getTime())

  // ── 一般债务利息计算（委托给提取的纯函数）──
  // 起算日优先级：generalInterestConfig.startDate > 行级 line.startDate > delayStartDate
  const giLineStart = amountLines.value.find(l => l.category.startsWith('GENERAL_INTEREST') && l.startDate)?.startDate || ''
  const giFallback = generalInterestConfig.value.startDate || giLineStart || startDate
  const giResult = computeGeneralInterest({
    config: generalInterestConfig.value,
    principalTotal: principalTotal.value,
    lprEntries: buildLprEntries(),
    pbocEntries: buildPbocEntries(),
    repayments: repayments.value,
    startDateFallback: giFallback,
    asOfDate: asOf,
  })
  const generalTotal = giResult.total
  const generalInterestPeriods = giResult.periods

  // ── 加倍部分债务利息计算（法定日万分之1.75）──
  let doubleTotal = 0
  const doubleInterestPeriods: CalcPeriodLine[] = []
  if (startDate && doubleBaseTotal.value > 0) {
    const start = new Date(startDate)
    const end = new Date(asOf)
    if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end > start) {
      const startStr = fmtDate(start), endStr = fmtDate(end)
      const cutPoints = new Set<string>([startStr, endStr])
      for (const s of suspensions) { const ss = fmtDate(s.start), se = fmtDate(s.end); if (ss > startStr && ss < endStr) cutPoints.add(ss); if (se > startStr && se < endStr) cutPoints.add(se) }
      // 部分履行扣减基数的切点
      for (const rep of repayments.value) {
        if (rep.date > startStr && rep.date < endStr && (rep.amount || 0) > 0) cutPoints.add(rep.date)
      }
      const sortedPoints = Array.from(cutPoints).sort()
      const dailyRate = DOUBLE_INTEREST_DAILY_RATE / 10000
      // 计算每段基数（考虑部分履行扣减）
      let cumulativePaid = 0
      for (let i = 0; i < sortedPoints.length - 1; i++) {
        const from = sortedPoints[i], to = sortedPoints[i + 1]
        if (!from || !to) continue
        const days = daysBetween(new Date(from), new Date(to))
        if (days <= 0) continue
        // 在此段开始前的回款累计
        for (const rep of repayments.value) {
          if (rep.date === from && (rep.amount || 0) > 0) {
            cumulativePaid += rep.amount || 0
          }
        }
        const effectiveBase = Math.max(0, doubleBaseTotal.value - cumulativePaid)
        const isSuspended = suspensions.some(s => { const ss = fmtDate(s.start), se = fmtDate(s.end); return from >= ss && from < se })
        if (isSuspended) {
          doubleInterestPeriods.push({ periodStart: from, periodEnd: to, days, baseAmount: effectiveBase, dailyRate: 0, interestAmount: 0, eventNote: '暂停计息' })
          continue
        }
        const interest = Math.round(effectiveBase * dailyRate * days * 100) / 100
        doubleTotal += interest
        doubleInterestPeriods.push({ periodStart: from, periodEnd: to, days, baseAmount: effectiveBase, dailyRate, interestAmount: interest, eventNote: `法定日万分之${DOUBLE_INTEREST_DAILY_RATE}` })
      }
    }
  }

  // 兼容旧格式：合并所有期间
  const delayPeriods = [...generalInterestPeriods, ...doubleInterestPeriods]
  const delayTotal = generalTotal + doubleTotal

  const principalSum = breakdown.filter(b => b.category === 'PRINCIPAL').reduce((s, b) => s + b.original, 0)
  const interestSum = breakdown.filter(b => b.category.startsWith('GENERAL_INTEREST')).reduce((s, b) => s + b.original, 0)
  const penaltySum = breakdown.filter(b => b.category === 'PENALTY').reduce((s, b) => s + b.original, 0)
  const feeSum = breakdown.filter(b => ['CASE_FEE', 'PRESERVATION_FEE', 'APPRAISAL_FEE', 'AUCTION_FEE', 'ANNOUNCEMENT_FEE', 'EXECUTION_FEE_ADVANCE', 'LAWYER_FEE'].includes(b.category)).reduce((s, b) => s + b.original, 0)
  const otherSum = breakdown.filter(b => b.category === 'OTHER_MONEY').reduce((s, b) => s + b.original, 0)
  const totalPaidVal = breakdown.reduce((s, b) => s + b.paid, 0)
  const grand = principalSum + interestSum + penaltySum + feeSum + otherSum + delayTotal
  calcResult.value = {
    calcScope: 'ESTIMATION',
    summary: {
      principalTotal: principalSum, generalInterestTotal: interestSum, penaltyTotal: penaltySum,
      feesTotal: feeSum, otherTotal: otherSum, delayInterestTotal: delayTotal,
      generalDebtInterestTotal: generalTotal, doubleInterestTotal: doubleTotal,
      totalPaid: totalPaidVal, grandTotal: grand, outstandingTotal: grand - totalPaidVal,
      hasEstimates: hasEstimates.value, asOfDate: asOf,
    },
    delayPeriods, generalInterestPeriods, doubleInterestPeriods, outstandingBreakdown: breakdown,
  }
}

// ── Server-side calc run (persist to DB) ──
async function triggerServerCalc() {
  if (!caseId.value) return
  calculating.value = true
  try {
    const result = await fundApi.calcUnified(caseId.value, {
      asOfDate: asOfDate.value || fmtDate(new Date()),
      amountLines: amountLines.value.filter(l => (l.amount || 0) > 0).map(l => ({
        category: l.category, label: l.label, amount: l.amount,
        valueType: l.valueType, inDelayBase: l.inDelayBase,
        rateValue: l.rateValue || 0, startDate: l.startDate || null,
        sourceMode: l.sourceMode || 'MANUAL',
        titleSourceType: l.titleSourceType || null,
        titleSourceNo: l.titleSourceNo || null,
        sourceReference: l.sourceReference || {},
      })),
      delayStartConfig: delayStartConfig.value,
      delayRateConfig: delayRateConfig.value,
      generalInterestConfig: generalInterestConfig.value,
      doubleBaseTotal: doubleBaseTotal.value,
      repayments: repayments.value.map(r => ({
        id: r.id, date: r.date, amount: r.amount,
        offsetMode: r.offsetMode, offsets: r.offsets.map(o => ({ target: o.target, amount: o.amount })),
      })),
      timelineEvents: timelineEvents.value,
      hasEstimates: hasEstimates.value,
      persist: true,
    })
    calcResult.value = {
      calcScope: result.calcScope || 'ESTIMATION',
      summary: result.summary,
      delayPeriods: result.delayPeriods || [],
      generalInterestPeriods: result.generalInterestPeriods || [],
      doubleInterestPeriods: result.doubleInterestPeriods || [],
      outstandingBreakdown: result.outstandingBreakdown || [],
    }
    if (result.runId) {
      const run = { id: result.runId, status: 'PREVIEW', calcDate: fmtDate(new Date()), ...result.summary }
      calcHistoryRuns.value.unshift(run as any)
      activeRunId.value = result.runId
      showToast(`✅ 已存档，编号 ${result.runId}，即将返回案款页…`)
      setTimeout(() => {
        router.push({ path: `/app/cases/${caseId.value}/detail`, query: { tab: 'funds', view: 'calcRuns' } })
      }, 2000)
    } else {
      showToast('⚠ 计算成功但存档未生成编号', 'error', 5000)
    }
  } catch (e: any) {
    console.error('Server calc failed', e)
    showToast(`❌ 存档失败：${extractApiError(e)}`, 'error', 0)
  } finally {
    calculating.value = false
  }
}

// ── Export helpers ──
function describeRateScheme(): string {
  const g = generalInterestConfig.value
  const label = rateSchemeLabels[g.scheme] || g.scheme
  if (g.scheme === 'AUTO_LEGAL') {
    const mul = g.autoLegalConfig?.multiple || g.lprMultiple || 1
    return `${label}（切换日${g.autoLegalConfig?.switchDate || '2019-08-20'}，倍数${mul}）`
  }
  if (g.scheme === 'LPR_MULTIPLE') return `${label}（${g.lprTenor || 'LPR_1Y'}×${g.lprMultiple || 1}）`
  if (g.scheme === 'FIXED_ANNUAL') return `${label}（${g.annualRate || 0}%）`
  if (g.scheme === 'DAILY_RATE') return `${label}（万分之${g.dailyRate || 0}）`
  return label
}
function describeRateCap(): string {
  const cap = generalInterestConfig.value.rateCap || 'NONE'
  if (cap === 'NONE') return '无'
  if (cap === 'FIXED_24PCT') return '24%（旧民间借贷保护线）'
  if (cap === 'FIXED_36PCT') return '36%（旧无效线）'
  if (cap === 'LPR_4X') return 'LPR四倍（新民间借贷）'
  if (cap === 'AUTO_LEGAL_CAP') return '自动法定上限（2020.08.20前24%/后LPR×4）'
  if (cap === 'CUSTOM') return `自定义 ${generalInterestConfig.value.rateCapCustomValue || 0}%`
  return cap
}

// ── 打印工具栏 HTML（嵌入弹出窗口，避免 auto-print 阻塞父窗口）──
const printToolbarHtml = `
<div id="print-toolbar" style="position:fixed;top:0;left:0;right:0;z-index:9999;background:#f8fafc;border-bottom:2px solid #e2e8f0;padding:8px 20px;display:flex;align-items:center;gap:12px;font-family:sans-serif;">
  <button onclick="window.print()" style="padding:8px 20px;background:#1e40af;color:#fff;border:none;border-radius:6px;font-size:14px;font-weight:600;cursor:pointer;">🖨 打印 / 保存PDF</button>
  <button onclick="window.close()" style="padding:8px 16px;background:#fff;color:#475569;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;cursor:pointer;">关闭窗口</button>
  <span style="color:#94a3b8;font-size:12px;margin-left:auto;">点击"打印"按钮或按 Ctrl+P 打印</span>
</div>
<div style="height:50px;"></div>
<style>@media print { #print-toolbar, #print-toolbar + div { display: none !important; } }</style>`

// ── Export: Excel (增强版) ──
async function exportToExcel() {
  if (!calcResult.value) return
  const r = calcResult.value
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()

  // Sheet 1: 金额构成
  const amountData = r.outstandingBreakdown.map(b => ({
    '项目': b.label,
    '原始金额': b.original,
    '已冲抵': b.paid,
    '剩余': b.outstanding,
    '类型': b.valueType === 'EXACT' ? '准确' : '预估',
  }))
  const ws1 = XLSX.utils.json_to_sheet(amountData)
  XLSX.utils.book_append_sheet(wb, ws1, '金额构成')

  // Sheet 2: 一般债务利息明细
  const gPeriods = r.generalInterestPeriods || []
  if (gPeriods.length > 0) {
    const gData = gPeriods.map(p => ({
      '开始日期': p.periodStart,
      '结束日期': p.periodEnd,
      '天数': p.days,
      '计息基数': p.baseAmount,
      '日利率(‱)': p.dailyRate > 0 ? +(p.dailyRate * 10000).toFixed(2) : 0,
      '年化利率(%)': p.dailyRate > 0 ? +(p.dailyRate * 365 * 100).toFixed(2) : 0,
      '利息': p.interestAmount,
      '备注': p.eventNote || '',
    }))
    const ws2 = XLSX.utils.json_to_sheet(gData)
    XLSX.utils.book_append_sheet(wb, ws2, '一般债务利息')
  }

  // Sheet 3: 加倍部分利息明细
  const dPeriods = r.doubleInterestPeriods || []
  if (dPeriods.length > 0) {
    const dData = dPeriods.map(p => ({
      '开始日期': p.periodStart,
      '结束日期': p.periodEnd,
      '天数': p.days,
      '计息基数': p.baseAmount,
      '日利率(‱)': p.dailyRate > 0 ? +(p.dailyRate * 10000).toFixed(2) : 0,
      '利息': p.interestAmount,
      '备注': p.eventNote || '',
    }))
    const ws3 = XLSX.utils.json_to_sheet(dData)
    XLSX.utils.book_append_sheet(wb, ws3, '加倍部分利息')
  }

  // Legacy fallback
  if (gPeriods.length === 0 && dPeriods.length === 0 && r.delayPeriods.length > 0) {
    const periodData = r.delayPeriods.map(p => ({
      '开始日期': p.periodStart,
      '结束日期': p.periodEnd,
      '天数': p.days,
      '计息基数': p.baseAmount,
      '日利率(‱)': p.dailyRate > 0 ? +(p.dailyRate * 10000).toFixed(2) : 0,
      '利息': p.interestAmount,
      '备注': p.eventNote || '',
    }))
    const ws2 = XLSX.utils.json_to_sheet(periodData)
    XLSX.utils.book_append_sheet(wb, ws2, '迟延利息时间轴')
  }

  // Sheet 4: 汇总
  const summaryData = [
    { '项目': '本金合计', '金额': r.summary.principalTotal },
    { '项目': '一般利息（录入）', '金额': r.summary.generalInterestTotal },
    { '项目': '违约金', '金额': r.summary.penaltyTotal },
    { '项目': '诉讼及其他费用', '金额': r.summary.feesTotal },
    { '项目': '一般债务利息（计算）', '金额': r.summary.generalDebtInterestTotal || 0 },
    { '项目': '加倍部分利息（法定）', '金额': r.summary.doubleInterestTotal || 0 },
    { '项目': '迟延利息合计', '金额': r.summary.delayInterestTotal },
    { '项目': '总应收', '金额': r.summary.grandTotal },
    { '项目': '已回款', '金额': r.summary.totalPaid },
    { '项目': '剩余未清', '金额': r.summary.outstandingTotal },
  ]
  const ws4 = XLSX.utils.json_to_sheet(summaryData)
  XLSX.utils.book_append_sheet(wb, ws4, '汇总')

  // Sheet 5: 计算配置
  const configData = [
    { '配置项': '利率方案', '值': describeRateScheme() },
    { '配置项': '利率上限', '值': describeRateCap() },
    { '配置项': '计息起始日', '值': generalInterestConfig.value.startDate || '-' },
    { '配置项': '计息截止日', '值': generalInterestConfig.value.endDate || r.summary.asOfDate },
    { '配置项': '基数递减模式', '值': generalInterestConfig.value.baseReduceMode === 'REDUCE_ON_REPAY' ? '回款递减' : '固定基数' },
    { '配置项': '复利', '值': generalInterestConfig.value.compoundEnabled ? `已启用（${generalInterestConfig.value.compoundPeriod === 'MONTHLY' ? '月' : generalInterestConfig.value.compoundPeriod === 'QUARTERLY' ? '季' : '年'}复利）` : '未启用' },
    { '配置项': '逾期利率分段', '值': generalInterestConfig.value.hasOverdueRate ? `已启用（合同到期日${generalInterestConfig.value.contractEndDate}）` : '未启用' },
    { '配置项': '计算日期', '值': r.summary.asOfDate },
    { '配置项': '案件类型', '值': selectedCaseType.value ? (CASE_TYPE_TEMPLATES.find(t => t.type === selectedCaseType.value)?.label || selectedCaseType.value) : '自定义' },
  ]
  const ws5 = XLSX.utils.json_to_sheet(configData)
  XLSX.utils.book_append_sheet(wb, ws5, '计算配置')

  XLSX.writeFile(wb, `利息计算明细_${exportScopeId.value}_${r.summary.asOfDate}.xlsx`)
  showToast('已导出 Excel 文件')
}

// ── Export: Print / PDF (增强版) ──
function exportToPDF() {
  if (!calcResult.value) return
  const r = calcResult.value
  const printWin = window.open('', '_blank')
  if (!printWin) { showToast('无法打开打印窗口，请允许弹窗', 'error'); return }
  const moneyFmt = (v: number) => v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  let html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>利息计算明细</title>
<style>
body{font-family:'SimSun','Songti SC',serif;font-size:12px;color:#000;padding:20px 40px;}
h1{font-size:18px;text-align:center;margin-bottom:4px;}
h2{font-size:14px;margin:16px 0 8px;border-bottom:1px solid #000;padding-bottom:4px;}
.meta{text-align:center;font-size:12px;color:#555;margin-bottom:20px;}
table{width:100%;border-collapse:collapse;margin-bottom:12px;}
th,td{border:1px solid #333;padding:4px 8px;text-align:left;font-size:11px;}
th{background:#f0f0f0;font-weight:bold;}
td.num{text-align:right;font-variant-numeric:tabular-nums;}
.warn{color:#c00;font-size:11px;margin-top:10px;}
.legal{font-size:10px;color:#666;margin-top:6px;font-style:italic;}
.config-box{background:#f8f8f8;border:1px solid #ddd;padding:8px 12px;margin:8px 0 16px;font-size:11px;line-height:1.6;}
.config-box b{display:inline-block;min-width:80px;}
@media print{body{padding:0;} @page{margin:15mm;}}
</style></head><body>
<h1>利息计算明细表</h1>
<div class="meta">${caseId.value ? `案件ID：${caseId.value}` : '工具模式（未绑定案件）'} ｜ 计算日期：${r.summary.asOfDate}${r.summary.hasEstimates ? ' ｜ ⚠ 含预估值' : ''}</div>`

  // 计算配置摘要
  html += `<div class="config-box">
<b>利率方案：</b>${describeRateScheme()}<br>
<b>利率上限：</b>${describeRateCap()}<br>
<b>基数递减：</b>${generalInterestConfig.value.baseReduceMode === 'REDUCE_ON_REPAY' ? '回款递减' : '固定基数'}
${generalInterestConfig.value.compoundEnabled ? `<br><b>复利：</b>${generalInterestConfig.value.compoundPeriod === 'MONTHLY' ? '月' : generalInterestConfig.value.compoundPeriod === 'QUARTERLY' ? '季' : '年'}复利` : ''}
${generalInterestConfig.value.hasOverdueRate ? `<br><b>逾期分段：</b>合同到期日 ${generalInterestConfig.value.contractEndDate}` : ''}
</div>`

  html += `<div class="legal">依据：《最高人民法院关于执行程序中计算迟延履行期间的债务利息适用法律若干问题的解释》（法释〔2014〕8号）</div>`

  // 金额构成
  html += `<h2>一、金额构成</h2><table><tr><th>项目</th><th>原始金额</th><th>已冲抵</th><th>剩余</th><th>类型</th></tr>`
  for (const b of r.outstandingBreakdown) {
    html += `<tr><td>${b.label}</td><td class="num">¥${moneyFmt(b.original)}</td><td class="num">${b.paid > 0 ? '¥' + moneyFmt(b.paid) : '-'}</td><td class="num">¥${moneyFmt(b.outstanding)}</td><td>${b.valueType === 'EXACT' ? '准确' : '预估'}</td></tr>`
  }
  html += `</table>`

  // 一般债务利息
  const gPeriods = r.generalInterestPeriods || []
  if (gPeriods.length > 0) {
    html += `<h2>二、一般债务利息明细</h2><table><tr><th>期间</th><th>天数</th><th>计息基数</th><th>日利率</th><th>年化(%)</th><th>利息</th><th>备注</th></tr>`
    for (const p of gPeriods) {
      html += `<tr><td>${p.periodStart} ~ ${p.periodEnd}</td><td>${p.days}</td><td class="num">¥${moneyFmt(p.baseAmount)}</td><td>${p.dailyRate > 0 ? (p.dailyRate * 10000).toFixed(2) + '‱' : '-'}</td><td>${p.dailyRate > 0 ? (p.dailyRate * 365 * 100).toFixed(2) : '-'}</td><td class="num">¥${moneyFmt(p.interestAmount)}</td><td>${p.eventNote || ''}</td></tr>`
    }
    html += `</table>`
  }

  // 加倍部分利息
  const dPeriods = r.doubleInterestPeriods || []
  if (dPeriods.length > 0) {
    html += `<h2>${gPeriods.length > 0 ? '三' : '二'}、加倍部分债务利息明细（法定日万分之${DOUBLE_INTEREST_DAILY_RATE}）</h2><table><tr><th>期间</th><th>天数</th><th>计息基数</th><th>日利率</th><th>利息</th><th>备注</th></tr>`
    for (const p of dPeriods) {
      html += `<tr><td>${p.periodStart} ~ ${p.periodEnd}</td><td>${p.days}</td><td class="num">¥${moneyFmt(p.baseAmount)}</td><td>${p.dailyRate > 0 ? (p.dailyRate * 10000).toFixed(2) + '‱' : '-'}</td><td class="num">¥${moneyFmt(p.interestAmount)}</td><td>${p.eventNote || ''}</td></tr>`
    }
    html += `</table>`
  }

  // Legacy fallback
  if (gPeriods.length === 0 && dPeriods.length === 0 && r.delayPeriods.length > 0) {
    html += `<h2>二、迟延履行利息 · 时间轴明细</h2><table><tr><th>期间</th><th>天数</th><th>计息基数</th><th>日利率</th><th>利息</th><th>备注</th></tr>`
    for (const p of r.delayPeriods) {
      html += `<tr><td>${p.periodStart} ~ ${p.periodEnd}</td><td>${p.days}</td><td class="num">¥${moneyFmt(p.baseAmount)}</td><td>${p.dailyRate > 0 ? (p.dailyRate * 10000).toFixed(2) + '‱' : '-'}</td><td class="num">¥${moneyFmt(p.interestAmount)}</td><td>${p.eventNote || ''}</td></tr>`
    }
    html += `</table>`
  }

  // 汇总
  const secNum = gPeriods.length > 0 && dPeriods.length > 0 ? '四' : gPeriods.length > 0 || dPeriods.length > 0 ? '三' : '二'
  html += `<h2>${secNum}、汇总</h2><table><tr><th>项目</th><th>金额</th></tr>`
  const sumRows: Array<[string, number]> = [
    ['本金合计', r.summary.principalTotal],
    ['一般利息（录入）', r.summary.generalInterestTotal],
    ['违约金', r.summary.penaltyTotal],
    ['诉讼及其他费用', r.summary.feesTotal],
    ['一般债务利息（计算）', r.summary.generalDebtInterestTotal || 0],
    ['加倍部分利息（法定日万分之1.75）', r.summary.doubleInterestTotal || 0],
    ['迟延利息合计', r.summary.delayInterestTotal],
    ['总应收', r.summary.grandTotal],
    ['已回款', r.summary.totalPaid],
    ['剩余未清', r.summary.outstandingTotal],
  ]
  for (const [label, val] of sumRows) {
    html += `<tr><td>${label}</td><td class="num">¥${moneyFmt(val)}</td></tr>`
  }
  html += `</table>`
  if (r.summary.hasEstimates) html += `<div class="warn">⚠ 本报告含预估值，仅供测算参考，不作为法律意见依据。</div>`
  html += printToolbarHtml
  html += `</body></html>`

  printWin.document.write(html)
  printWin.document.close()
}

// ── Export: 法院计算书 ──
function exportCourtDoc() {
  if (!calcResult.value) return
  const r = calcResult.value
  const printWin = window.open('', '_blank')
  if (!printWin) { showToast('无法打开打印窗口，请允许弹窗', 'error'); return }
  const moneyFmt = (v: number) => v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const moneyUpper = (v: number) => {
    const digits = ['零','壹','贰','叁','肆','伍','陆','柒','捌','玖']
    const units = ['','拾','佰','仟']
    const bigUnits = ['','万','亿']
    if (v === 0) return '零元整'
    const neg = v < 0 ? '负' : ''
    v = Math.abs(v)
    const intPart = Math.floor(v)
    const decPart = Math.round((v - intPart) * 100)
    const jiao = Math.floor(decPart / 10)
    const fen = decPart % 10
    let intStr = ''
    const s = String(intPart)
    const groups: number[][] = []
    for (let i = s.length; i > 0; i -= 4) {
      groups.unshift(s.substring(Math.max(0, i - 4), i).split('').map(Number))
    }
    groups.forEach((g, gi) => {
      let groupStr = ''
      let zeroFlag = false
      const offset = 4 - g.length
      g.forEach((d, di) => {
        const pos = 3 - offset - di
        if (d === 0) { zeroFlag = true }
        else { if (zeroFlag) { groupStr += '零'; zeroFlag = false }; groupStr += (digits[d] ?? '') + (pos >= 0 ? (units[pos] ?? '') : '') }
      })
      if (groupStr) intStr += groupStr + bigUnits[groups.length - 1 - gi]
    })
    if (!intStr) intStr = '零'
    let result = neg + intStr + '元'
    if (jiao === 0 && fen === 0) result += '整'
    else { if (jiao > 0) result += digits[jiao] + '角'; if (fen > 0) result += digits[fen] + '分' }
    return result
  }

  const today = new Date()
  const dateStr = `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日`

  let html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>利息计算书</title>
<style>
body{font-family:'SimSun','Songti SC',serif;font-size:14px;color:#000;padding:30px 60px;line-height:2;}
h1{font-size:22px;text-align:center;margin:0 0 4px;letter-spacing:6px;}
h2{font-size:16px;margin:24px 0 10px;font-weight:bold;}
.subtitle{text-align:center;font-size:13px;color:#555;margin-bottom:24px;}
.indent{text-indent:2em;}
table{width:100%;border-collapse:collapse;margin:10px 0 16px;}
th,td{border:1px solid #000;padding:5px 10px;font-size:13px;}
th{background:#f0f0f0;font-weight:bold;text-align:center;}
td.num{text-align:right;font-variant-numeric:tabular-nums;}
td.center{text-align:center;}
.total-row td{font-weight:bold;border-top:2px solid #000;}
.signature{margin-top:60px;display:flex;justify-content:space-between;}
.signature div{width:40%;}
.legal-refs{font-size:12px;color:#444;margin-top:20px;border-top:1px solid #ccc;padding-top:10px;}
.legal-refs p{margin:3px 0;text-indent:2em;}
@media print{body{padding:0;} @page{margin:20mm 25mm;size:A4;}}
</style></head><body>
<h1>利 息 计 算 书</h1>
<div class="subtitle">（截至${r.summary.asOfDate}）</div>`

  // 正文
  const outstandingAmt = r.summary.outstandingTotal
  html += `<p class="indent">根据生效法律文书确定的义务，现就债务利息计算情况列明如下：</p>`

  // 一、债务本金及费用构成
  html += `<h2>一、债务本金及费用构成</h2>`
  html += `<table><tr><th style="width:40%">项目</th><th style="width:20%">金额（元）</th><th style="width:20%">已清偿</th><th style="width:20%">尚欠</th></tr>`
  for (const b of r.outstandingBreakdown) {
    html += `<tr><td>${b.label}</td><td class="num">${moneyFmt(b.original)}</td><td class="num">${b.paid > 0 ? moneyFmt(b.paid) : '-'}</td><td class="num">${moneyFmt(b.outstanding)}</td></tr>`
  }
  html += `</table>`

  // 二、一般债务利息
  const gPeriods2 = r.generalInterestPeriods || []
  if (gPeriods2.length > 0) {
    html += `<h2>二、一般债务利息计算</h2>`
    html += `<p class="indent">利率方案：${describeRateScheme()}；利率上限：${describeRateCap()}。</p>`
    if (generalInterestConfig.value.compoundEnabled) html += `<p class="indent">本案约定复利计算，以${generalInterestConfig.value.compoundPeriod === 'MONTHLY' ? '月' : generalInterestConfig.value.compoundPeriod === 'QUARTERLY' ? '季' : '年'}为周期，到期利息转入本金继续计息。</p>`
    if (generalInterestConfig.value.hasOverdueRate) html += `<p class="indent">合同约定到期日为${generalInterestConfig.value.contractEndDate}，逾期后按约定逾期利率计算。</p>`
    html += `<table><tr><th>序号</th><th>计息期间</th><th>天数</th><th>计息基数（元）</th><th>适用利率</th><th>利息（元）</th></tr>`
    let gIdx = 0
    for (const p of gPeriods2) {
      if (p.days === 0 && p.interestAmount === 0) {
        html += `<tr><td class="center" colspan="6" style="background:#fffbe6;font-size:12px;">${p.eventNote || ''}</td></tr>`
        continue
      }
      gIdx++
      html += `<tr><td class="center">${gIdx}</td><td class="center">${p.periodStart} 至 ${p.periodEnd}</td><td class="center">${p.days}</td><td class="num">${moneyFmt(p.baseAmount)}</td><td class="center">${p.eventNote || ''}</td><td class="num">${moneyFmt(p.interestAmount)}</td></tr>`
    }
    html += `<tr class="total-row"><td colspan="5" style="text-align:right">一般债务利息小计：</td><td class="num">${moneyFmt(r.summary.generalDebtInterestTotal || 0)}</td></tr></table>`
  }

  // 三、加倍部分利息
  const dPeriods2 = r.doubleInterestPeriods || []
  if (dPeriods2.length > 0) {
    const secN = gPeriods2.length > 0 ? '三' : '二'
    html += `<h2>${secN}、加倍部分债务利息计算</h2>`
    html += `<p class="indent">依据法释〔2014〕8号第一条，加倍部分债务利息按日万分之一点七五计算。</p>`
    html += `<table><tr><th>序号</th><th>计息期间</th><th>天数</th><th>计息基数（元）</th><th>日利率</th><th>利息（元）</th><th>备注</th></tr>`
    let dIdx = 0
    for (const p of dPeriods2) {
      dIdx++
      html += `<tr><td class="center">${dIdx}</td><td class="center">${p.periodStart} 至 ${p.periodEnd}</td><td class="center">${p.days}</td><td class="num">${moneyFmt(p.baseAmount)}</td><td class="center">${p.dailyRate > 0 ? (p.dailyRate * 10000).toFixed(2) + '‱' : '-'}</td><td class="num">${moneyFmt(p.interestAmount)}</td><td>${p.eventNote || ''}</td></tr>`
    }
    html += `<tr class="total-row"><td colspan="5" style="text-align:right">加倍部分利息小计：</td><td class="num">${moneyFmt(r.summary.doubleInterestTotal || 0)}</td><td></td></tr></table>`
  }

  // 四、汇总
  const secTotal = gPeriods2.length > 0 && dPeriods2.length > 0 ? '四' : gPeriods2.length > 0 || dPeriods2.length > 0 ? '三' : '二'
  html += `<h2>${secTotal}、债务汇总</h2>`
  html += `<table>
<tr><th style="width:60%">项目</th><th style="width:40%">金额（元）</th></tr>
<tr><td>本金</td><td class="num">${moneyFmt(r.summary.principalTotal)}</td></tr>`
  if (r.summary.generalInterestTotal > 0) html += `<tr><td>约定利息（录入）</td><td class="num">${moneyFmt(r.summary.generalInterestTotal)}</td></tr>`
  if (r.summary.penaltyTotal > 0) html += `<tr><td>违约金</td><td class="num">${moneyFmt(r.summary.penaltyTotal)}</td></tr>`
  if (r.summary.feesTotal > 0) html += `<tr><td>诉讼及其他费用</td><td class="num">${moneyFmt(r.summary.feesTotal)}</td></tr>`
  if ((r.summary.generalDebtInterestTotal || 0) > 0) html += `<tr><td>一般债务利息（计算）</td><td class="num">${moneyFmt(r.summary.generalDebtInterestTotal || 0)}</td></tr>`
  if ((r.summary.doubleInterestTotal || 0) > 0) html += `<tr><td>加倍部分债务利息</td><td class="num">${moneyFmt(r.summary.doubleInterestTotal || 0)}</td></tr>`
  if (r.summary.totalPaid > 0) html += `<tr><td>已清偿金额</td><td class="num">-${moneyFmt(r.summary.totalPaid)}</td></tr>`
  html += `<tr class="total-row"><td><b>尚欠金额合计</b></td><td class="num"><b>${moneyFmt(outstandingAmt)}</b></td></tr></table>`
  html += `<p class="indent">综上，截至${r.summary.asOfDate}，债务人尚欠金额共计人民币<b>${moneyFmt(outstandingAmt)}</b>元（大写：<b>${moneyUpper(outstandingAmt)}</b>）。</p>`

  // 法律依据
  html += `<div class="legal-refs">
<p><b>法律依据：</b></p>
<p>1. 《最高人民法院关于执行程序中计算迟延履行期间的债务利息适用法律若干问题的解释》（法释〔2014〕8号）</p>
<p>2. 《中华人民共和国民法典》第六百七十六条（借款利息）、第六百八十条（利率限制）</p>
<p>3. 《最高人民法院关于审理民间借贷案件适用法律若干问题的规定》（2020年修正）</p>
<p>4. 中国人民银行贷款市场报价利率（LPR）公告</p>
</div>`

  // 签章
  html += `<div class="signature">
<div>计算人：_______________<br>日期：${dateStr}</div>
<div>审核人：_______________<br>日期：_______________</div>
</div>`

  html += printToolbarHtml
  html += `</body></html>`
  printWin.document.write(html)
  printWin.document.close()
}

// ── Export: 复制汇总到剪贴板 ──
async function copyResultSummary() {
  if (!calcResult.value) return
  const r = calcResult.value
  const moneyFmt = (v: number) => v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const lines: string[] = []
  lines.push(`【利息计算汇总】截至 ${r.summary.asOfDate}`)
  lines.push(`利率方案：${describeRateScheme()}`)
  lines.push(`利率上限：${describeRateCap()}`)
  lines.push('')
  lines.push(`本金：¥${moneyFmt(r.summary.principalTotal)}`)
  if (r.summary.generalInterestTotal > 0) lines.push(`约定利息：¥${moneyFmt(r.summary.generalInterestTotal)}`)
  if (r.summary.penaltyTotal > 0) lines.push(`违约金：¥${moneyFmt(r.summary.penaltyTotal)}`)
  if (r.summary.feesTotal > 0) lines.push(`费用：¥${moneyFmt(r.summary.feesTotal)}`)
  if ((r.summary.generalDebtInterestTotal || 0) > 0) lines.push(`一般债务利息（计算）：¥${moneyFmt(r.summary.generalDebtInterestTotal || 0)}`)
  if ((r.summary.doubleInterestTotal || 0) > 0) lines.push(`加倍部分利息：¥${moneyFmt(r.summary.doubleInterestTotal || 0)}`)
  lines.push(`总应收：¥${moneyFmt(r.summary.grandTotal)}`)
  if (r.summary.totalPaid > 0) lines.push(`已回款：¥${moneyFmt(r.summary.totalPaid)}`)
  lines.push(`剩余未清：¥${moneyFmt(r.summary.outstandingTotal)}`)
  try {
    await navigator.clipboard.writeText(lines.join('\n'))
    showToast('已复制到剪贴板')
  } catch { showToast('复制失败，请手动复制', 'error') }
}

// ── Confirm a PREVIEW run ──
async function confirmRun(run: CalcRun) {
  if (!caseId.value || !run.id) return
  try {
    await fundApi.confirmCalcRun(caseId.value, run.id)
    run.status = 'CONFIRMED'
    emit('refresh-detail')
    showToast('✅ 已确认该计算记录')
  } catch (e: any) {
    showToast(`❌ 确认失败：${extractApiError(e)}`, 'error', 5000)
  }
}

// ── Helpers ──
function money(v: number | string) {
  const n = Number(v || 0)
  if (Number.isNaN(n)) return '0.00'
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function fmtDate(d: Date) {
  return d.toISOString().slice(0, 10)
}
function daysBetween(a: Date, b: Date) {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86400000))
}

// Category options for adding
const addCategoryOptions: Array<{ value: AmountCategory; label: string }> = [
  { value: 'PRINCIPAL', label: '本金' },
  { value: 'GENERAL_INTEREST_FIXED', label: '一般利息（固定）' },
  { value: 'GENERAL_INTEREST_FLOATING', label: '一般利息（浮动）' },
  { value: 'PENALTY', label: '违约金' },
  { value: 'CASE_FEE', label: '诉讼/仲裁费' },
  { value: 'PRESERVATION_FEE', label: '保全费' },
  { value: 'APPRAISAL_FEE', label: '评估费' },
  { value: 'AUCTION_FEE', label: '拍卖费' },
  { value: 'ANNOUNCEMENT_FEE', label: '公告费' },
  { value: 'EXECUTION_FEE_ADVANCE', label: '执行费垫付' },
  { value: 'LAWYER_FEE', label: '律师费' },
  { value: 'OTHER_MONEY', label: '其他' },
]

const offsetTargetOptions = addCategoryOptions // same categories

// Rate scheme labels
const rateSchemeLabels: Record<DelayRateScheme, string> = {
  DAILY_RATE: '日万分比',
  LPR_MULTIPLE: 'LPR倍数',
  FIXED_ANNUAL: '固定年利率',
  TABLE_FLOAT: '利率表浮动',
  SNAPSHOT_LOCK: '利率锁定',
  SEGMENT_SWITCH: '分段计算',
  AUTO_LEGAL: '自动法定（PBOC→LPR）',
}

// V1.1: judgment pattern list
const judgmentPatterns = ref<JudgmentPattern[]>([])
const ratePreviewText = ref('')

// V1.1: Rate table code options
const rateTableOptions = [
  { value: 'LPR_1Y', label: '一年期LPR' },
  { value: 'LPR_5Y', label: '五年期以上LPR' },
  { value: 'PBOC_LOAN_6M', label: 'PBOC贷款基准(6个月以内)' },
  { value: 'PBOC_LOAN_1Y', label: 'PBOC贷款基准(1年以内)' },
  { value: 'PBOC_LOAN_1_3Y', label: 'PBOC贷款基准(1-3年)' },
  { value: 'PBOC_LOAN_3_5Y', label: 'PBOC贷款基准(3-5年)' },
  { value: 'PBOC_LOAN_5Y_PLUS', label: 'PBOC贷款基准(5年以上)' },
  { value: 'PBOC_BENCH_6M', label: '央行基准(6个月以内)' },
  { value: 'PBOC_BENCH_1Y', label: '央行基准(6个月-1年)' },
  { value: 'PBOC_BENCH_1_3Y', label: '央行基准(1-3年)' },
  { value: 'PBOC_BENCH_3_5Y', label: '央行基准(3-5年)' },
  { value: 'PBOC_BENCH_5Y_PLUS', label: '央行基准(5年以上)' },
  { value: 'PBOC_BENCH_1_5Y', label: '央行基准(1-5年)' },
  { value: 'PBOC_DEPOSIT_DEMAND', label: '央行活期存款' },
  { value: 'PBOC_DEPOSIT_1Y', label: '央行一年期存款' },
]

async function loadJudgmentPatterns() {
  try { judgmentPatterns.value = await fundApi.listJudgmentPatterns() } catch (_) { /* optional */ }
}

function applyPattern(pat: JudgmentPattern) {
  delayRateConfig.value.rateSourceType = pat.rateSourceType
  delayRateConfig.value.rateTableCode = pat.rateTableCode
  delayRateConfig.value.rateApplyMode = pat.rateApplyMode
  delayRateConfig.value.rateSpreadMode = pat.rateSpreadMode
  delayRateConfig.value.rateSpreadValue = pat.rateSpreadValue
  delayRateConfig.value.judgmentPatternCode = pat.code
  if (pat.segmentRuleType === 'DATE_SWITCH') {
    delayRateConfig.value.scheme = 'SEGMENT_SWITCH'
  } else if (pat.rateApplyMode === 'SNAPSHOT_LOCK') {
    delayRateConfig.value.scheme = 'SNAPSHOT_LOCK'
  } else {
    delayRateConfig.value.scheme = 'TABLE_FLOAT'
  }
  fetchRatePreview()
}

function applyPatternToGeneral(pat: JudgmentPattern) {
  generalInterestConfig.value.rateSourceType = pat.rateSourceType
  generalInterestConfig.value.rateTableCode = pat.rateTableCode
  generalInterestConfig.value.rateApplyMode = pat.rateApplyMode
  generalInterestConfig.value.rateSpreadMode = pat.rateSpreadMode
  generalInterestConfig.value.rateSpreadValue = pat.rateSpreadValue
  generalInterestConfig.value.judgmentPatternCode = pat.code
  if (pat.segmentRuleType === 'DATE_SWITCH') {
    generalInterestConfig.value.scheme = 'SEGMENT_SWITCH'
  } else if (pat.rateApplyMode === 'SNAPSHOT_LOCK') {
    generalInterestConfig.value.scheme = 'SNAPSHOT_LOCK'
  } else {
    generalInterestConfig.value.scheme = 'TABLE_FLOAT'
  }
}

async function fetchRatePreview() {
  try {
    const resp = await fundApi.getRatePreview(delayRateConfig.value as Record<string, unknown>)
    ratePreviewText.value = resp.preview || ''
  } catch (_) { ratePreviewText.value = '' }
}
</script>

<template>
  <div class="ic-root" :class="{ 'ic-root--embedded': embedded }">
    <!-- ═══ Layer 1: Head (hidden in embedded mode) ═══ -->
    <header v-if="!embedded" class="ic-header">
      <div class="ic-header__left">
        <BusinessBackButton class="btn-back" />
        <h1 class="ic-title">利息计算引擎</h1>
        <span class="ic-case-tag" v-if="caseId">案件 {{ caseId.slice(0, 8) }}</span>
        <span class="ic-tool-tag" v-else>独立工具模式</span>
        <span class="ic-entry-tag" :class="entrySource">{{ entrySourceLabel }}</span>
      </div>
      <div class="ic-header__actions">
        <div class="ic-tpl-dropdown">
          <button class="btn-tpl-trigger" @click="toggleGuide">
            📋 {{ selectedCaseType ? CASE_TYPE_TEMPLATES.find(t => t.type === selectedCaseType)?.label || '快捷模板' : '快捷模板' }}
            <span class="tpl-arrow" :class="{ open: showGuide }">▼</span>
          </button>
          <div v-if="showGuide" class="ic-tpl-panel" @click.stop>
            <div class="ic-tpl-panel__grid">
              <button v-for="tpl in CASE_TYPE_TEMPLATES" :key="tpl.type" class="ic-tpl-card"
                :class="{ active: selectedCaseType === tpl.type }" @click="applyCaseTypeTemplate(tpl)">
                <span class="ic-tpl-card__icon">{{ tpl.icon }}</span>
                <span class="ic-tpl-card__label">{{ tpl.label }}</span>
                <span class="ic-tpl-card__hint">{{ tpl.hint }}</span>
              </button>
            </div>
          </div>
        </div>
        <button class="btn-calc" @click="performCalc" :disabled="calculating">
          {{ calculating ? '计算中…' : '📐 立即计算' }}
        </button>
      </div>
    </header>

    <div v-if="!embedded && isStandaloneToolMode" class="ic-standalone-tip">
      当前为独立工具模式：可直接计算并导出，不关联案件存档。
    </div>

    <!-- ═══ 程序上下文 ═══ -->
    <div v-if="proceedingId" class="ic-proceeding-ctx">
      <span class="ic-proceeding-ctx__icon">⊞</span>
      <span class="ic-proceeding-ctx__label">当前程序：</span>
      <strong class="ic-proceeding-ctx__title">{{ proceedingTitle || proceedingId.slice(0, 8) }}</strong>
      <span class="ic-proceeding-ctx__hint">（计算结果将绑定此程序）</span>
    </div>

    <!-- ═══ 计算截止日 ═══ -->
    <div class="ic-asof-bar" v-if="!loading && !error">
      <label class="ic-asof-label">计算截止日</label>
      <input type="date" v-model="asOfDate" class="ic-asof-input" />
      <div class="ic-asof-btns">
        <button class="ic-asof-btn" @click="setAsOfToday">今天</button>
        <button class="ic-asof-btn" @click="setAsOfMonthEnd">月末</button>
        <button class="ic-asof-btn" @click="setAsOfQuarterEnd">季末</button>
        <button class="ic-asof-btn" @click="setAsOfYearEnd">年末</button>
      </div>
      <span v-if="selectedCaseType" class="ic-asof-casetype">案件类型: {{ CASE_TYPE_TEMPLATES.find(t => t.type === selectedCaseType)?.label || selectedCaseType }}</span>
    </div>

    <div v-if="loading" class="ic-loading">载入中…</div>
    <div v-else-if="error" class="ic-error">{{ error }}</div>

    <div v-else class="ic-body">
      <section class="ic-section">
        <AmountComposition
          :amountLines="amountLines"
          :hasEstimates="hasEstimates"
          :principalTotal="principalTotal"
          :generalInterestTotal="generalInterestTotal"
          :penaltyTotal="penaltyTotal"
          :feesTotal="feesTotal"
          :allLinesTotal="allLinesTotal"
          :doubleBaseTotal="doubleBaseTotal"
          :autoGeneralInterest="autoGeneralInterest"
          :addCategoryOptions="addCategoryOptions"
          @addLine="addAmountLine"
          @removeLine="removeAmountLine"
        />
        <InterestConfigPanel
          :generalInterestConfig="generalInterestConfig"
          :delayStartConfig="delayStartConfig"
          :delayRateConfig="delayRateConfig"
          :doubleBaseTotal="doubleBaseTotal"
          :judgmentPatterns="judgmentPatterns"
          :ratePreviewText="ratePreviewText"
          :lprRates="lprRates"
          :lprRates5Y="lprRates5Y"
          :rateSchemeLabels="rateSchemeLabels"
          :rateTableOptions="rateTableOptions"
          @applyPattern="applyPattern"
          @applyPatternToGeneral="applyPatternToGeneral"
          @fetchRatePreview="fetchRatePreview"
        />
      </section>

      <RepaymentEventPanel
        :repayments="repayments"
        :timelineEvents="timelineEvents"
        :repaymentsExpanded="repaymentsExpanded"
        :timelineExpanded="timelineExpanded"
        :totalPaid="totalPaid"
        :offsetTargetOptions="offsetTargetOptions"
        @addRepayment="addRepayment"
        @removeRepayment="removeRepayment"
        @addManualOffset="addManualOffset"
        @removeOffset="removeOffset"
        @addTimelineEvent="addTimelineEvent"
        @removeTimelineEvent="removeTimelineEvent"
        @update:repaymentsExpanded="v => repaymentsExpanded = v"
        @update:timelineExpanded="v => timelineExpanded = v"
      />

      <CalcResultPanel
        :calcResult="calcResult"
        :calcHistoryRuns="calcHistoryRuns"
        :isStandaloneToolMode="isStandaloneToolMode"
        :calculating="calculating"
        @exportExcel="exportToExcel"
        @exportPdf="exportToPDF"
        @exportCourtDoc="exportCourtDoc"
        @copyResult="copyResultSummary"
        @serverCalc="triggerServerCalc"
        @confirmRun="confirmRun"
      />
    </div>

    <!-- Toast -->
    <Transition name="toast-fade">
      <div v-if="toastVisible" class="ic-toast" :class="'ic-toast--' + toastType" @click="closeToast">
        <span>{{ toastMsg }}</span>
        <button class="ic-toast__close" @click.stop="closeToast">×</button>
      </div>
    </Transition>
  </div>
</template>

<style>
/* ── Root ── */
.ic-root { padding: 20px 0 60px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
.ic-root--embedded { padding: 0 0 40px; }

/* ── Proceeding Context Banner ── */
.ic-proceeding-ctx { display: flex; align-items: center; gap: 8px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; padding: 8px 14px; margin-bottom: 16px; font-size: 0.8125rem; color: #1e40af; }
.ic-proceeding-ctx__icon { font-size: 1rem; }
.ic-proceeding-ctx__label { color: #3b82f6; }
.ic-proceeding-ctx__title { color: #1e3a5f; }
.ic-proceeding-ctx__hint { color: #64748b; font-size: 0.75rem; }

/* ── Header ── */
.ic-header { display: flex; align-items: center; gap: 16px; padding: 16px 0; border-bottom: 2px solid #e2e8f0; margin-bottom: 24px; flex-wrap: wrap; justify-content: space-between; }
.ic-header__left { display: flex; align-items: center; gap: 12px; flex-shrink: 0; }
.btn-back { background: none; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 12px; cursor: pointer; font-size: 13px; color: #475569; }
.btn-back:hover { background: #f1f5f9; }
.ic-title { font-size: 20px; font-weight: 700; color: #0f172a; margin: 0; }
.ic-case-tag { font-size: 12px; background: #e0e7ff; color: #3730a3; padding: 2px 8px; border-radius: 4px; }
.ic-tool-tag { font-size: 12px; background: #eff6ff; color: #1d4ed8; padding: 2px 8px; border-radius: 4px; }
.ic-entry-tag { font-size: 12px; padding: 2px 8px; border-radius: 4px; }
.ic-entry-tag.tools { background: #ecfeff; color: #155e75; }
.ic-entry-tag.battle { background: #fff7ed; color: #9a3412; }
.ic-header__actions { display: flex; gap: 8px; flex-shrink: 0; }
.btn-calc { padding: 8px 20px; background: #1e40af; color: #fff; border: none; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; }
.btn-calc:hover { background: #1e3a8a; }
.btn-calc:disabled { opacity: 0.5; cursor: not-allowed; }

.ic-standalone-tip { margin: 0 0 14px; padding: 10px 14px; border-radius: 8px; border: 1px solid #bfdbfe; background: #eff6ff; color: #1e40af; font-size: 13px; }

.ic-loading { text-align: center; padding: 60px; color: #94a3b8; font-size: 15px; }
.ic-error { text-align: center; padding: 24px; border: 1px solid #fecaca; border-radius: 10px; color: #b91c1c; background: #fef2f2; margin-bottom: 16px; font-size: 14px; }

/* ── Sections ── */
.ic-section { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px 24px; margin-bottom: 20px; }
.ic-section__head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
.ic-section__head h2 { font-size: 16px; font-weight: 700; color: #0f172a; margin: 0; }
.ic-section__summary { display: flex; gap: 8px; flex-wrap: wrap; margin-left: auto; }

/* ── Collapsible sections ── */
.ic-section--collapsible { }
.ic-section__head--toggle { cursor: pointer; user-select: none; }
.ic-section__head--toggle:hover { opacity: 0.85; }
.ic-toggle-icon { display: inline-block; width: 14px; font-size: 11px; color: #94a3b8; margin-right: 4px; transition: transform 0.15s; }

.sum-badge { font-size: 12px; padding: 3px 10px; border-radius: 12px; background: #f1f5f9; color: #475569; }
.sum-badge.total { background: #dbeafe; color: #1e40af; font-weight: 600; }

.ic-estimate-warn { background: #fef3c7; border: 1px solid #fbbf24; border-radius: 8px; padding: 8px 14px; font-size: 13px; color: #92400e; margin-bottom: 12px; }

/* ── Amount Cards ── */
.ic-amount-list { display: flex; flex-direction: column; gap: 10px; }
.ic-amount-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 16px; background: #fafbfc; }
.ic-amount-card__row1 { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.ic-amount-card__row2 { display: flex; align-items: end; gap: 12px; flex-wrap: wrap; }
.ic-amount-card__mode-toggle { display: flex; align-items: center; gap: 12px; margin-top: 6px; padding: 4px 8px; background: #f8fafc; border-radius: 6px; font-size: 13px; }
.mode-label { color: #64748b; font-size: 12px; }
.mode-radio { display: flex; align-items: center; gap: 3px; cursor: pointer; font-size: 13px; color: #334155; }
.mode-radio input[type="radio"] { margin: 0; }
.engine-value-badge { background: #dbeafe; color: #1d4ed8; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 600; }
.engine-value-hint { color: #94a3b8; font-size: 12px; }
.ic-input--amount:disabled { background: #f1f5f9; color: #64748b; cursor: not-allowed; }
.ic-amount-card__row3 { display: flex; align-items: end; gap: 12px; flex-wrap: wrap; margin-top: 8px; padding-top: 8px; border-top: 1px dashed #e2e8f0; }
.ic-amount-card__source-toggle { display: flex; align-items: center; gap: 6px; margin-top: 6px; padding: 4px 8px; cursor: pointer; font-size: 12px; color: #64748b; border-radius: 4px; transition: background 0.15s; }
.ic-amount-card__source-toggle:hover { background: #f1f5f9; }
.source-toggle-icon { font-size: 10px; width: 12px; }
.source-toggle-label { font-weight: 500; }
.source-badge { background: #dbeafe; color: #1d4ed8; padding: 1px 6px; border-radius: 4px; font-size: 11px; margin-left: 4px; }
.ic-amount-card__source-row { display: flex; align-items: end; gap: 12px; flex-wrap: wrap; margin-top: 4px; padding: 8px 8px 4px; background: #f8fafc; border-radius: 6px; border: 1px dashed #cbd5e1; }
.ic-amount-field { display: flex; flex-direction: column; gap: 4px; }
.ic-amount-field label { font-size: 12px; color: #64748b; }
.ic-amount-field--type { flex: 0 0 100px; }
.ic-amount-field--check { display: flex; align-items: center; padding-bottom: 2px; }
.ic-amount-field--check label { display: flex; align-items: center; gap: 4px; font-size: 12px; color: #475569; cursor: pointer; white-space: nowrap; }
.ic-amount-field--note { flex: 1; min-width: 150px; }

.ic-select { padding: 6px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px; background: #fff; }
.ic-select--cat { min-width: 160px; }
.ic-input { padding: 6px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px; }
.ic-input--label { flex: 1; min-width: 120px; }
.ic-input--amount { width: 140px; text-align: right; font-variant-numeric: tabular-nums; }
.ic-input--date { width: 150px; }
.ic-input--note { width: 100%; margin-top: 6px; }
.ic-input--reason { width: 100%; margin-top: 6px; }

.btn-remove-sm { background: none; border: none; color: #dc2626; font-size: 16px; cursor: pointer; padding: 4px 8px; border-radius: 4px; }
.btn-remove-sm:hover { background: #fef2f2; }
.btn-add-sm { background: none; border: 1px dashed #94a3b8; color: #475569; padding: 4px 12px; border-radius: 6px; font-size: 12px; cursor: pointer; }
.btn-add-sm:hover { border-color: #1e40af; color: #1e40af; }

.ic-add-row { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 12px; }
.btn-add-line { font-size: 12px; padding: 5px 12px; border: 1px dashed #cbd5e1; border-radius: 6px; background: #fff; color: #475569; cursor: pointer; }
.btn-add-line:hover { border-color: #1e40af; color: #1e40af; }

.ic-delay-base-bar { display: flex; align-items: center; gap: 8px; margin-top: 14px; padding: 10px 14px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; }
.dbb-label { font-size: 13px; font-weight: 600; color: #1e40af; }
.dbb-value { font-size: 15px; font-weight: 700; color: #1e3a8a; font-variant-numeric: tabular-nums; }
.dbb-items { font-size: 12px; color: #64748b; }

/* Rate scheme inline (embedded in amount section) */
.ic-rate-inline { margin-top: 16px; padding-top: 16px; border-top: 1px dashed #cbd5e1; }
.ic-rate-inline__title { font-size: 14px; font-weight: 600; color: #1e3a8a; margin: 0 0 10px; }
.ic-delay-block--full { width: 100%; }

/* ── 两分法利率配置 ── */
.ic-two-part-rate { margin-top: 16px; padding-top: 16px; border-top: 1px dashed #cbd5e1; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
@media (max-width: 900px) { .ic-two-part-rate { grid-template-columns: 1fr; } }
.ic-rate-block { border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; background: #fafbfc; }
.ic-rate-block--general { border-color: #bfdbfe; background: #f0f7ff; }
.ic-rate-block--double { border-color: #fde68a; background: #fffbeb; }
.ic-rate-block__title { font-size: 14px; font-weight: 600; color: #0f172a; margin: 0 0 4px; }
.ic-rate-block__hint { font-size: 12px; color: #64748b; margin-bottom: 10px; }
.ic-double-info { display: flex; flex-direction: column; gap: 8px; }
.ic-double-row { display: flex; align-items: center; gap: 8px; }
.ic-double-label { font-size: 13px; color: #64748b; min-width: 70px; }
.ic-double-value { font-size: 15px; font-weight: 700; color: #92400e; font-variant-numeric: tabular-nums; }
.ic-double-note { font-size: 12px; color: #94a3b8; }
.ic-double-delay-cfg { margin-top: 14px; padding-top: 12px; border-top: 1px dashed #fcd34d; }
.ic-form-grid--dates { margin-top: 10px; }

/* V1.1: Pattern bar + preview */
.ic-pattern-bar { display: flex; align-items: center; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
.ic-pattern-label { font-size: 12px; color: #64748b; white-space: nowrap; }
.btn-pattern { font-size: 12px; padding: 4px 10px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; cursor: pointer; color: #475569; transition: all 0.15s; }
.btn-pattern:hover { border-color: #3b82f6; color: #1d4ed8; }
.btn-pattern.active { background: #eff6ff; border-color: #3b82f6; color: #1d4ed8; font-weight: 600; }
.ic-rate-preview { margin-top: 8px; padding: 8px 12px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; font-size: 13px; color: #166534; }

/* ── Delay Config ── */
.ic-delay-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
@media (max-width: 768px) { .ic-delay-grid { grid-template-columns: 1fr; } }
.ic-delay-block { border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; background: #fafbfc; }
.ic-delay-block__title { font-size: 14px; font-weight: 600; color: #0f172a; margin: 0 0 12px; }
.ic-delay-row { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; }
.ic-radio-label { display: flex; align-items: center; gap: 4px; font-size: 13px; color: #475569; cursor: pointer; }
.ic-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.ic-form-field { display: flex; flex-direction: column; gap: 4px; }
.ic-form-field label { font-size: 12px; color: #64748b; }
.ic-form-field--highlight label { color: #1e40af; font-weight: 600; }
.ic-form-field--highlight .ic-input { border-color: #3b82f6; background: #eff6ff; }
.ic-rate-detail { margin-top: 4px; }
.ic-lpr-hint { font-size: 12px; color: #059669; margin-top: 6px; }

/* ── Repayments ── */
.ic-empty { font-size: 13px; color: #94a3b8; text-align: center; padding: 20px; }
.ic-repay-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 16px; margin-bottom: 10px; background: #fafbfc; }
.ic-repay-card__head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.repay-seq { font-size: 12px; font-weight: 700; color: #64748b; background: #e2e8f0; padding: 2px 8px; border-radius: 4px; flex-shrink: 0; }
.ic-repay-amount-group { display: flex; align-items: center; gap: 2px; }
.ic-repay-amount-group span { font-size: 14px; color: #475569; }
.ic-select--mode { min-width: 100px; }
.ic-offsets { padding: 10px 0 4px 20px; display: flex; flex-direction: column; gap: 6px; }
.ic-offset-row { display: flex; align-items: center; gap: 8px; }
.ic-select--target { min-width: 140px; }
.ic-auto-hint { font-size: 12px; color: #94a3b8; padding: 6px 0; }
.ic-paid-total { text-align: right; font-size: 14px; color: #0f172a; padding: 8px 0; }
.ic-paid-total b { font-variant-numeric: tabular-nums; }

/* ── Timeline Events ── */
.ic-event-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 16px; margin-bottom: 10px; background: #fafbfc; }
.ic-event-card__head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ic-to { font-size: 13px; color: #94a3b8; }
.ic-check-label { display: flex; align-items: center; gap: 4px; font-size: 12px; color: #475569; white-space: nowrap; }

/* ── Result ── */
.ic-section--result { border-color: #bfdbfe; background: #f0f7ff; }
.ic-asof { font-size: 12px; color: #64748b; margin-left: auto; }
.ic-estimate-tag { font-size: 11px; background: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 4px; }

.ic-result-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; margin-bottom: 20px; }
.ic-result-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; text-align: center; }
.rc-label { display: block; font-size: 12px; color: #64748b; margin-bottom: 4px; }
.rc-value { display: block; font-size: 18px; font-weight: 700; color: #0f172a; font-variant-numeric: tabular-nums; }
.ic-result-card--delay { border-color: #fbbf24; background: #fffbeb; }
.ic-result-card--delay .rc-value { color: #b45309; }
.ic-result-card--general-interest { border-color: #93c5fd; background: #eff6ff; }
.ic-result-card--general-interest .rc-value { color: #1d4ed8; }
.ic-result-card--double-interest { border-color: #fcd34d; background: #fffbeb; }
.ic-result-card--double-interest .rc-value { color: #b45309; }
.ic-result-card--grand { border-color: #1e40af; background: #eff6ff; }
.ic-result-card--grand .rc-value { color: #1e40af; }
.ic-result-card--paid { background: #ecfdf5; border-color: #6ee7b7; }
.ic-result-card--paid .rc-value { color: #059669; }
.ic-result-card--outstanding { background: #fef2f2; border-color: #fca5a5; }
.ic-result-card--outstanding .rc-value { color: #dc2626; }

/* ── Tables ── */
.ic-delay-table, .ic-breakdown { margin-top: 16px; }
.ic-delay-table h3, .ic-breakdown h3 { font-size: 14px; font-weight: 600; color: #0f172a; margin: 0 0 10px; }
.ic-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.ic-table th { text-align: left; padding: 8px 12px; background: #f1f5f9; color: #475569; font-weight: 600; border-bottom: 2px solid #e2e8f0; white-space: nowrap; }
.ic-table td { padding: 8px 12px; border-bottom: 1px solid #f1f5f9; color: #0f172a; }
.ic-table tr.paused td { background: #fef3c7; color: #92400e; }
.ic-table tr.compound-row td, .ic-table tr.compound-row .compound-note { background: #eff6ff; color: #1e40af; font-size: 12px; text-align: center; font-style: italic; }
.ic-table tr.overdue-row td { background: #fff7ed; }
.ic-table .compound-note { padding: 6px 12px; }
.ic-table td.highlight { font-weight: 600; color: #dc2626; }
.vtype-tag { font-size: 11px; padding: 1px 6px; border-radius: 3px; }
.vtype-tag.exact { background: #dcfce7; color: #166534; }
.vtype-tag.estimate { background: #fef3c7; color: #92400e; }

/* ── Action Bar ── */
.ic-action-bar { display: flex; align-items: center; justify-content: space-between; margin-top: 20px; padding: 16px 0 0; border-top: 1px solid #e2e8f0; flex-wrap: wrap; gap: 8px; }
.ic-action-bar__left { display: flex; gap: 8px; flex-wrap: wrap; }

/* ── DESIGN.md Buttons ── */
.ic-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 18px; border-radius: 0.25rem; font-size: 13px; font-weight: 600; cursor: pointer; transition: all 0.15s; border: none; line-height: 1.4; }
.ic-btn--text { background: none; color: #475569; padding: 8px 12px; }
.ic-btn--text:hover { background: #f1f5f9; }
.ic-btn--court { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; }
.ic-btn--court:hover { background: #fde68a; }
.ic-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.ic-btn__icon { font-size: 15px; }
.ic-btn--primary { background: linear-gradient(135deg, #0037d0, #1b4dff); color: #fff; box-shadow: 0 1px 3px rgba(0,55,208,0.2); }
.ic-btn--primary:hover:not(:disabled) { background: linear-gradient(135deg, #002bb0, #1540e0); box-shadow: 0 2px 6px rgba(0,55,208,0.3); }
.ic-btn--secondary { background: #f8fafc; color: #334155; border: 1px solid rgba(0,0,0,0.06); box-shadow: 0 0 0 1px rgba(0,0,0,0.04); }
.ic-btn--secondary:hover:not(:disabled) { background: #f1f5f9; }

/* ── Toast ── */
.ic-toast { position: fixed; top: 24px; left: 50%; transform: translateX(-50%); z-index: 9999; display: flex; align-items: center; gap: 12px; padding: 12px 20px; border-radius: 0.25rem; font-size: 14px; font-weight: 500; box-shadow: 0 4px 16px rgba(0,0,0,0.12); max-width: 520px; }
.ic-toast--success { background: #ecfdf5; color: #065f46; border: 1px solid #6ee7b7; }
.ic-toast--error { background: #fef2f2; color: #991b1b; border: 1px solid #fca5a5; }
.ic-toast__close { background: none; border: none; font-size: 18px; cursor: pointer; color: inherit; opacity: 0.6; padding: 0 0 0 4px; }
.ic-toast__close:hover { opacity: 1; }
.toast-fade-enter-active, .toast-fade-leave-active { transition: all 0.3s ease; }
.toast-fade-enter-from, .toast-fade-leave-to { opacity: 0; transform: translateX(-50%) translateY(-12px); }

.ic-section--history { background: #f8fafc; }
.ic-history-list { display: flex; flex-direction: column; gap: 6px; }
.ic-history-card { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; font-size: 13px; }
.hc-date { color: #0f172a; font-weight: 500; }
.hc-status { padding: 2px 8px; border-radius: 4px; font-size: 11px; }
.hc-status.confirmed { background: #dcfce7; color: #166534; }
.hc-status.draft { background: #f1f5f9; color: #64748b; }
.hc-total { color: #1e40af; font-weight: 600; font-variant-numeric: tabular-nums; margin-left: auto; }
.hc-outstanding { color: #dc2626; font-variant-numeric: tabular-nums; }
.hc-confirm-btn { padding: 4px 12px !important; font-size: 12px !important; margin-left: 8px; }

/* ── Template Dropdown ── */
.ic-tpl-dropdown { position: relative; }
.btn-tpl-trigger { display: flex; align-items: center; gap: 6px; padding: 7px 14px; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; font-weight: 500; color: #334155; cursor: pointer; transition: all 0.15s; white-space: nowrap; }
.btn-tpl-trigger:hover { border-color: #3b82f6; color: #1e40af; background: #f0f7ff; }
.tpl-arrow { font-size: 10px; transition: transform 0.2s; }
.tpl-arrow.open { transform: rotate(180deg); }
.ic-tpl-panel { position: absolute; top: calc(100% + 6px); right: 0; z-index: 200; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 8px 32px rgba(0,0,0,0.12); padding: 12px; min-width: 400px; }
.ic-tpl-panel__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
.ic-tpl-card { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 8px; border: 1px solid #e2e8f0; border-radius: 10px; background: #fafbfc; cursor: pointer; transition: all 0.15s; }
.ic-tpl-card:hover { border-color: #3b82f6; background: #eff6ff; box-shadow: 0 2px 8px rgba(59,130,246,0.1); }
.ic-tpl-card.active { border-color: #1e40af; background: #dbeafe; }
.ic-tpl-card__icon { font-size: 22px; }
.ic-tpl-card__label { font-size: 12px; font-weight: 600; color: #0f172a; text-align: center; }
.ic-tpl-card__hint { font-size: 10px; color: #94a3b8; text-align: center; line-height: 1.3; }

/* ── AsOf Date Bar ── */
.ic-asof-bar { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; padding: 10px 16px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; flex-wrap: wrap; }
.ic-asof-label { font-size: 13px; font-weight: 600; color: #92400e; white-space: nowrap; }
.ic-asof-input { padding: 5px 10px; border: 1px solid #fbbf24; border-radius: 6px; font-size: 13px; background: #fff; }
.ic-asof-btns { display: flex; gap: 4px; }
.ic-asof-btn { font-size: 12px; padding: 4px 10px; border: 1px solid #fbbf24; border-radius: 6px; background: #fff; color: #92400e; cursor: pointer; transition: all 0.12s; }
.ic-asof-btn:hover { background: #fef3c7; }
.ic-asof-casetype { font-size: 12px; color: #64748b; margin-left: auto; }

/* ── Enhanced Config Rows ── */
.ic-cap-row, .ic-reduce-row, .ic-compound-row, .ic-overdue-row { margin-top: 10px; padding-top: 10px; border-top: 1px dashed #bfdbfe; display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-start; }
.ic-checkbox-label { display: flex; align-items: center; gap: 6px; font-size: 13px; color: #475569; cursor: pointer; white-space: nowrap; }
.ic-checkbox-label input[type="checkbox"] { accent-color: #1e40af; }
.ic-hint { font-size: 11px; color: #94a3b8; margin-top: 2px; }
</style>
