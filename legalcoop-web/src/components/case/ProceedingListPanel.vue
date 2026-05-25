<script setup lang="ts">
/**
 * ProceedingListPanel — 程序分支面板
 * 嵌入案件详情页，展示项目下所有程序的列表
 * 支持：查看/新建/编辑/删除程序
 */
import { ref, onMounted, computed, watch } from 'vue'
import { proceedingApi, proceedingWorkflowApi, type Proceeding, type ProceedingCreateRequest, type InterestSummary, type ProceedingCalcSummary, type CaseWorkflowSummaryItem } from '../../api/proceedings'
import { extractApiError } from '../../composables/useApiError'
import ProceedingNodeTimeline from './ProceedingNodeTimeline.vue'
import NodeTaskPanel from './NodeTaskPanel.vue'
import WorkflowTemplateSelectDialog from './WorkflowTemplateSelectDialog.vue'
import WorkflowTemplateEditDialog from './WorkflowTemplateEditDialog.vue'
import type { WorkflowTemplate } from './WorkflowTemplateSelectDialog.vue'

type PreferredBranchKind = 'execution' | 'litigation' | 'arbitration' | 'nonlit' | ''

const props = defineProps<{ caseId: string; creditorDocType?: string; selectedProceedingId?: string; preferredBranchKind?: PreferredBranchKind }>()
const emit = defineEmits<{
  (e: 'select', proceeding: Proceeding): void
  (e: 'navigate', tab: string, subView?: string): void
}>()

const loading = ref(false)
const error = ref('')
const items = ref<Proceeding[]>([])
const showForm = ref(false)
const saving = ref(false)
const formError = ref('')
const summary = ref<InterestSummary | null>(null)
const workflowMap = ref<Record<string, CaseWorkflowSummaryItem>>({})
const initingWf = ref<Record<string, boolean>>({})
const showWfSelectDialog = ref(false)
const showWfEditDialog = ref(false)
const wfEditTemplate = ref<WorkflowTemplate | null>(null)
const wfTargetProcId = ref<string | null>(null)
const wfTargetProcType = ref<string | null>(null)
const selectedProcId = ref<string | null>(null)
const selectedProc = computed(() => items.value.find(p => p.id === selectedProcId.value) ?? null)
const calcMap = computed<Record<string, ProceedingCalcSummary>>(() => {
  if (!summary.value) return {}
  const m: Record<string, ProceedingCalcSummary> = {}
  for (const p of summary.value.proceedings) {
    if (p.latestCalc) m[p.id] = p.latestCalc
  }
  return m
})

const form = ref<ProceedingCreateRequest>({
  title: '',
  procedureCategoryL1: '',
  procedureCategoryL2: '',
  proceedingNo: '',
  filingCourt: '',
  causeOfAction: '',
  principalAmount: undefined,
  filedAt: '',
})

const CATEGORY_L1 = [
  { code: 'LITIGATION', label: '诉讼' },
  { code: 'ARBITRATION', label: '仲裁' },
  { code: 'NON_LITIGATION', label: '非诉' },
  { code: 'OTHER_PROCEDURE', label: '其他' },
]

/* ── §3.3 程序类型推荐引擎 ── */
interface ProcSuggestion {
  title: string
  l1: string
  l2: string
  hint?: string       // 提示/风险说明
  isRisk?: boolean     // true = 黄色风险提示而非推荐
}
const PROC_SUGGESTIONS: Record<string, ProcSuggestion[]> = {
  JUDGMENT: [
    { title: '执行程序', l1: 'NON_LITIGATION', l2: 'NOTARIZED_DEBT_EXEC' },
  ],
  ARBITRATION: [
    { title: '执行程序', l1: 'NON_LITIGATION', l2: 'NOTARIZED_DEBT_EXEC' },
    { title: '仲裁裁决撤销之诉', l1: 'LITIGATION', l2: 'CIVIL_LITIGATION', hint: '对方可能提起撤销仲裁裁决之诉', isRisk: true },
  ],
  NOTARIZED_DEBT: [
    { title: '执行程序', l1: 'NON_LITIGATION', l2: 'NOTARIZED_DEBT_EXEC' },
    { title: '公证执行异议', l1: 'LITIGATION', l2: 'CIVIL_LITIGATION', hint: '注意公证执行异议风险', isRisk: true },
  ],
  MEDIATION: [
    { title: '执行程序', l1: 'NON_LITIGATION', l2: 'NOTARIZED_DEBT_EXEC' },
  ],
  OTHER: [
    { title: '一审诉讼程序', l1: 'LITIGATION', l2: 'CIVIL_LITIGATION' },
    { title: '诉前保全', l1: 'NON_LITIGATION', l2: 'SECURITY_REALIZATION', hint: '建议同步申请诉前保全' },
    { title: '判决后执行程序', l1: 'NON_LITIGATION', l2: 'NOTARIZED_DEBT_EXEC', hint: '判决生效后启动' },
  ],
}
const suggestions = computed<ProcSuggestion[]>(() => {
  const dt = props.creditorDocType
  if (!dt) return []
  return PROC_SUGGESTIONS[dt] || []
})
const suggestionsVisible = ref(true)
function applySuggestion(s: ProcSuggestion) {
  form.value.title = s.title
  form.value.procedureCategoryL1 = s.l1
  form.value.procedureCategoryL2 = s.l2
  openForm()
}
const CATEGORY_L2: Record<string, Array<{ code: string; label: string }>> = {
  LITIGATION: [
    { code: 'CIVIL_LITIGATION', label: '民事诉讼' },
    { code: 'CRIMINAL_LITIGATION', label: '刑事诉讼' },
    { code: 'ADMIN_LITIGATION', label: '行政诉讼' },
    { code: 'MARITIME_LITIGATION', label: '海事诉讼' },
  ],
  ARBITRATION: [
    { code: 'COMMERCIAL_ARBITRATION', label: '民商事仲裁' },
    { code: 'LABOR_ARBITRATION', label: '劳动仲裁' },
    { code: 'INTL_COMMERCIAL_ARBITRATION', label: '国际商事仲裁' },
  ],
  NON_LITIGATION: [
    { code: 'PAYMENT_ORDER', label: '支付令' },
    { code: 'SECURITY_REALIZATION', label: '实现担保物权' },
    { code: 'NOTARIZED_DEBT_EXEC', label: '公证债权文书执行' },
    { code: 'JUDICIAL_CONFIRMATION', label: '司法确认' },
  ],
  OTHER_PROCEDURE: [
    { code: 'OTHER_PROCEDURE_GENERAL', label: '其他程序' },
  ],
}

const l2Options = computed(() => {
  const l1 = form.value.procedureCategoryL1
  return l1 ? (CATEGORY_L2[l1] || []) : []
})

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: '进行中',
  SUSPENDED: '中止',
  CLOSED: '已结案',
}
const STATUS_COLORS: Record<string, string> = {
  ACTIVE: '#16a34a',
  SUSPENDED: '#d97706',
  CLOSED: '#6b7280',
}

function categoryLabel(l1: string | null, l2: string | null): string {
  if (!l1) return '—'
  const l1Item = CATEGORY_L1.find(c => c.code === l1)
  const l1Label = l1Item?.label || l1
  if (!l2) return l1Label
  const l2Items = CATEGORY_L2[l1] || []
  const l2Item = l2Items.find(c => c.code === l2)
  return l2Item ? `${l1Label} / ${l2Item.label}` : l1Label
}

function money(v: number | null): string {
  if (v == null) return '—'
  return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// 将任意日期字符串统一格式化为 YYYY-MM-DD，屏蔽时间/毫秒部分
function formatDate(v: string | null | undefined): string {
  if (!v) return '—'
  const m = v.match(/(\d{4})[\s\-\/](\d{2})[\s\-\/](\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  return v.slice(0, 10)
}

// 金额紧凑显示（万/亿单位）
function moneyCompact(v: number | null): string {
  if (v == null) return '—'
  if (Math.abs(v) >= 100_000_000) return (v / 100_000_000).toFixed(2) + '亿'
  if (Math.abs(v) >= 10_000) return (v / 10_000).toFixed(1) + '万'
  return v.toLocaleString('zh-CN', { minimumFractionDigits: 0 })
}

function mapProceedingToBranchKind(proc: Proceeding | null): PreferredBranchKind {
  if (!proc) return ''
  const l1 = String(proc.procedureCategoryL1 || '').trim().toUpperCase()
  const l2 = String(proc.procedureCategoryL2 || '').trim().toUpperCase()
  const stageCode = String(proc.stageCode || '').trim().toUpperCase()
  const title = `${proc.title || ''} ${proc.proceedingNo || ''}`

  if (l1.includes('ARBITRATION') || l2.includes('ARBITRATION')) return 'arbitration'
  if (l1.includes('NON_LITIGATION')) return /(EXEC|ENFORCEMENT)/.test(l2) || /执行/.test(title) ? 'execution' : 'nonlit'
  if (l1.includes('LITIGATION') || l2.includes('LITIGATION')) return 'litigation'
  if (/(EXEC|ENFORCEMENT)/.test(l2) || /(EXEC|ENFORCEMENT)/.test(stageCode) || /执行/.test(title)) return 'execution'
  return ''
}

function resolvePreferredProceeding(list: Proceeding[]) {
  const requestedId = String(props.selectedProceedingId || '').trim()
  if (requestedId) {
    const requested = list.find((proc) => proc.id === requestedId)
    if (requested) return requested
  }

  if (selectedProcId.value) {
    const current = list.find((proc) => proc.id === selectedProcId.value)
    if (current) return current
  }

  const primary = list.find((proc) => proc.isPrimary)
  if (primary) return primary

  const preferredBranchKind = String(props.preferredBranchKind || '').trim() as PreferredBranchKind
  if (preferredBranchKind) {
    const branchMatch = list.find((proc) => mapProceedingToBranchKind(proc) === preferredBranchKind)
    return branchMatch || null
  }

  return list[0] || null
}

const hasCurrentBranchGap = computed(() => {
  const preferredBranchKind = String(props.preferredBranchKind || '').trim() as PreferredBranchKind
  if (!preferredBranchKind || !items.value.length) return false
  if (items.value.some((proc) => proc.isPrimary)) return false
  return !items.value.some((proc) => mapProceedingToBranchKind(proc) === preferredBranchKind)
})

const emptyDetailTitle = computed(() => {
  if (!items.value.length) return '当前案件暂未建立程序分支。'
  if (hasCurrentBranchGap.value) return '当前案件暂无与现阶段口径匹配的主程序分支。'
  return '请从左侧选择一个程序'
})

const emptyDetailHint = computed(() => {
  if (!items.value.length) return '如需进入当前程序，请使用上方推荐程序或“+ 新增”建立对应分支。'
  if (hasCurrentBranchGap.value) return '左侧已有分支会继续保留为历史链路；如需进入当前程序，请使用上方推荐程序或“+ 新增”。'
  return ''
})

function syncSelectedProceeding(list = items.value) {
  const nextProceeding = resolvePreferredProceeding(list)
  if (!nextProceeding) {
    selectedProcId.value = null
    return
  }
  if (selectedProcId.value === nextProceeding.id) return
  selectedProcId.value = nextProceeding.id
  emit('select', nextProceeding)
}

async function fetchList() {
  loading.value = true
  error.value = ''
  try {
    const [procList, calcSummary, wfSummary] = await Promise.all([
      proceedingApi.list(props.caseId),
      proceedingApi.getInterestSummary(props.caseId).catch(() => null),
      proceedingWorkflowApi.caseSummary(props.caseId).catch(() => []),
    ])
    items.value = procList
    summary.value = calcSummary
    const m: Record<string, CaseWorkflowSummaryItem> = {}
    for (const w of wfSummary) { m[w.proceedingId] = w }
    workflowMap.value = m
    syncSelectedProceeding(procList)
  } catch (e: any) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

function openForm() {
  form.value = {
    title: '',
    procedureCategoryL1: '',
    procedureCategoryL2: '',
    proceedingNo: '',
    filingCourt: '',
    causeOfAction: '',
    principalAmount: undefined,
    filedAt: '',
  }
  formError.value = ''
  showForm.value = true
}

async function submitCreate() {
  if (!form.value.title?.trim()) {
    formError.value = '请填写程序标题'
    return
  }
  saving.value = true
  formError.value = ''
  try {
    await proceedingApi.create(props.caseId, {
      ...form.value,
      procedureCategoryL1: form.value.procedureCategoryL1 || undefined,
      procedureCategoryL2: form.value.procedureCategoryL2 || undefined,
      proceedingNo: form.value.proceedingNo || undefined,
      filingCourt: form.value.filingCourt || undefined,
      causeOfAction: form.value.causeOfAction || undefined,
      principalAmount: form.value.principalAmount || undefined,
      filedAt: form.value.filedAt || undefined,
    })
    showForm.value = false
    await fetchList()
  } catch (e: any) {
    formError.value = extractApiError(e).message
  } finally {
    saving.value = false
  }
}

async function removeProceeding(proc: Proceeding) {
  if (proc.isPrimary) return
  if (!confirm(`确认删除程序「${proc.title || proc.proceedingNo || proc.id.slice(0, 8)}」？`)) return
  try {
    await proceedingApi.remove(props.caseId, proc.id)
    await fetchList()
  } catch (e: any) {
    error.value = extractApiError(e).message
  }
}

function initWorkflow(proc: Proceeding) {
  wfTargetProcId.value = proc.id
  wfTargetProcType.value = proc.procedureCategoryL2 || proc.procedureCategoryL1 || null
  showWfSelectDialog.value = true
}

function onWfInited(_data: { instanceId: string; templateId: string; nodeCount: number }) {
  showWfSelectDialog.value = false
  fetchList()
}

function onWfCreateTemplate() {
  wfEditTemplate.value = null
  showWfEditDialog.value = true
}

function onWfEditTemplate(tpl: WorkflowTemplate) {
  wfEditTemplate.value = tpl
  showWfEditDialog.value = true
}

function onWfTemplateSaved() {
  showWfEditDialog.value = false
  // 重新打开选择弹窗时会自动刷新，此处无需额外操作
}

function navigateToCalc(proc: Proceeding) {
  emit('select', proc) // let parent know the proceeding context (id + title)
  emit('navigate', 'interest', proc.id)
}

function selectProc(proc: Proceeding) {
  selectedProcId.value = proc.id
  emit('select', proc)
}

function onNodeAdvanced(_data?: { progress: number; status: string; currentNode: string }) {
  // refresh workflow summary badges on cards
  fetchList()
}

watch(() => props.selectedProceedingId, () => {
  syncSelectedProceeding(items.value)
})

watch(() => props.caseId, () => {
  selectedProcId.value = null
  fetchList()
})

onMounted(fetchList)
</script>

<template>
  <div class="proc-panel">
    <!-- ── Left: compact list ── -->
    <div class="proc-panel__left">
      <div class="proc-panel__header">
        <h3 class="proc-panel__title">程序分支</h3>
        <span class="proc-panel__count">{{ items.length }} 个</span>
        <button class="proc-panel__add" @click="openForm">+ 新增</button>
      </div>

      <!-- §3.3 程序推荐 (compact) -->
      <div v-if="suggestions.length && suggestionsVisible && !loading" class="proc-suggest">
        <div class="proc-suggest__header">
          <span class="proc-suggest__icon">💡</span>
          <span class="proc-suggest__title">推荐程序组合</span>
          <button class="proc-suggest__close" @click="suggestionsVisible = false" title="关闭推荐">✕</button>
        </div>
        <div class="proc-suggest__list">
          <div v-for="(s, i) in suggestions" :key="i"
            class="proc-suggest__item" :class="{ 'proc-suggest__item--risk': s.isRisk }">
            <div class="proc-suggest__item-main">
              <span class="proc-suggest__item-title">{{ s.title }}</span>
              <button v-if="!s.isRisk" class="proc-suggest__apply" @click.stop="applySuggestion(s)">快速创建</button>
            </div>
            <div v-if="s.hint" class="proc-suggest__hint">⚠ {{ s.hint }}</div>
          </div>
        </div>
      </div>

      <div v-if="loading" class="proc-panel__loading">加载中…</div>
      <div v-else-if="error" class="proc-panel__error">{{ error }}</div>

      <!-- Compact card list -->
      <div v-else class="proc-cards">
        <div
          v-for="proc in items" :key="proc.id"
          class="proc-card"
          :class="{ 'proc-card--primary': proc.isPrimary, 'proc-card--active': selectedProcId === proc.id }"
          @click="selectProc(proc)"
        >
          <!-- 第一行：状态点 + 标题 + 主/删除 -->
          <div class="proc-card__top">
            <span class="proc-card__status-dot" :style="{ background: STATUS_COLORS[proc.status] || '#6b7280' }"></span>
            <span class="proc-card__name">{{ proc.title || proc.proceedingNo || '未命名程序' }}</span>
            <span class="proc-card__primary-badge" v-if="proc.isPrimary">主</span>
            <button v-if="!proc.isPrimary" class="proc-card__remove" @click.stop="removeProceeding(proc)" title="删除">×</button>
          </div>
          <!-- 第二行：分类 + 状态文字 -->
          <div class="proc-card__cat-row">
            <span class="proc-card__cat">{{ categoryLabel(proc.procedureCategoryL1, proc.procedureCategoryL2) }}</span>
            <span class="proc-card__status-text" :style="{ color: STATUS_COLORS[proc.status] || '#6b7280' }">{{ STATUS_LABELS[proc.status] || proc.status }}</span>
          </div>
          <!-- 第三行：案号（如有） -->
          <div v-if="proc.proceedingNo" class="proc-card__no">📋 {{ proc.proceedingNo }}</div>
          <!-- 第四行：法院（如有） -->
          <div v-if="proc.filingCourt" class="proc-card__court">🏛 {{ proc.filingCourt }}</div>
          <!-- 第五行：标的+立案日期 -->
          <div class="proc-card__amounts">
            <span v-if="proc.principalAmount != null" class="proc-card__amount">¥{{ moneyCompact(proc.principalAmount) }}</span>
            <span v-if="proc.filedAt" class="proc-card__filed">立案 {{ formatDate(proc.filedAt) }}</span>
          </div>
          <!-- 工作流进度条 -->
          <div v-if="workflowMap[proc.id]" class="proc-card__wf-mini">
            <div class="proc-card__wf-mini-bar">
              <div class="proc-card__wf-mini-fill"
                   :style="{ width: (workflowMap[proc.id]?.progress ?? 0) + '%' }"
                   :class="{ 'proc-card__wf-mini-fill--done': workflowMap[proc.id]?.status === 'COMPLETED' }"></div>
            </div>
            <span class="proc-card__wf-mini-node">{{ workflowMap[proc.id]?.currentNodeName || '—' }} · {{ workflowMap[proc.id]?.progress ?? 0 }}%</span>
          </div>
          <div v-else-if="proc.procedureCategoryL2" class="proc-card__no-wf">⚡ 点击右侧初始化工作流</div>
        </div>

        <div v-if="!items.length" class="proc-panel__empty">暂无程序</div>
      </div>

      <!-- 项目级标的汇总 (compact) -->
      <div v-if="summary && summary.projectTotal.calcCount > 0" class="proc-totals">
        <div class="proc-totals__row"><span>本金</span><b>¥{{ money(summary.projectTotal.totalPrincipal) }}</b></div>
        <div class="proc-totals__row"><span>利息</span><b>¥{{ money(summary.projectTotal.totalInterest + summary.projectTotal.totalOverdue) }}</b></div>
        <div class="proc-totals__row"><span>已回款</span><b class="proc-totals__paid">¥{{ money(summary.projectTotal.totalPaid) }}</b></div>
        <div class="proc-totals__row proc-totals__row--total"><span>应收总计</span><b>¥{{ money(summary.projectTotal.grandTotal) }}</b></div>
      </div>
    </div><!-- /proc-panel__left -->

    <!-- ── Right: detail panel ── -->
    <div class="proc-panel__right">
      <!-- Empty state -->
      <div v-if="!selectedProcId" class="proc-detail--empty">
        <div class="proc-detail__empty-icon">⚖</div>
        <p>{{ emptyDetailTitle }}</p>
        <p v-if="emptyDetailHint" class="proc-detail__empty-hint">{{ emptyDetailHint }}</p>
      </div>

      <!-- Detail view -->
      <template v-else-if="selectedProc">
        <div class="proc-detail">
          <!-- Header -->
          <div class="proc-detail__hd">
            <div class="proc-detail__title-row">
              <span class="proc-detail__title">{{ selectedProc.title || selectedProc.proceedingNo || '未命名程序' }}</span>
              <span v-if="selectedProc.isPrimary" class="proc-detail__primary-badge">主程序</span>
              <span class="proc-detail__status" :style="{ color: STATUS_COLORS[selectedProc.status] }">{{ STATUS_LABELS[selectedProc.status] }}</span>
            </div>
            <div class="proc-detail__meta">
              <span><b>分类：</b>{{ categoryLabel(selectedProc.procedureCategoryL1, selectedProc.procedureCategoryL2) }}</span>
              <span v-if="selectedProc.proceedingNo"><b>案号：</b>{{ selectedProc.proceedingNo }}</span>
              <span v-if="selectedProc.filingCourt"><b>法院：</b>{{ selectedProc.filingCourt }}</span>
              <span v-if="selectedProc.causeOfAction"><b>案由：</b>{{ selectedProc.causeOfAction }}</span>
              <span v-if="selectedProc.filedAt"><b>立案：</b>{{ formatDate(selectedProc.filedAt) }}</span>
              <span v-if="selectedProc.principalAmount != null"><b>标的：</b>¥{{ money(selectedProc.principalAmount) }}</span>
            </div>
            <div class="proc-detail__actions">
              <button class="proc-detail__calc-btn" @click="navigateToCalc(selectedProc)">▲ 标的计算</button>
              <span v-if="calcMap[selectedProc.id]" class="proc-detail__calc-date">最近计算 {{ calcMap[selectedProc.id]?.calcDate }}</span>
              <div v-if="!workflowMap[selectedProc.id]" style="margin-left: auto;">
                <button class="proc-detail__wf-init-btn" @click="initWorkflow(selectedProc)">
                  ⚡ 初始化工作流
                </button>
              </div>
            </div>
            <div v-if="calcMap[selectedProc.id]" class="proc-detail__finance">
              <span class="proc-detail__fin-item">本金 <b>¥{{ money(calcMap[selectedProc.id]?.totalPrincipal ?? null) }}</b></span>
              <span class="proc-detail__fin-item">利息 <b>¥{{ money((calcMap[selectedProc.id]?.totalInterest ?? 0) + (calcMap[selectedProc.id]?.totalOverdue ?? 0)) }}</b></span>
              <span class="proc-detail__fin-item">已回款 <b class="proc-detail__fin-paid">¥{{ money(calcMap[selectedProc.id]?.totalPaid ?? null) }}</b></span>
              <span class="proc-detail__fin-total">应收合计 <b>¥{{ money(calcMap[selectedProc.id]?.grandTotal ?? null) }}</b></span>
            </div>
          </div>

          <!-- Workflow timeline + node tasks -->
          <ProceedingNodeTimeline :proceedingId="selectedProc.id" @advanced="onNodeAdvanced" @init-workflow="initWorkflow(selectedProc)" />
          <NodeTaskPanel :proceedingId="selectedProc.id" @task-created="onNodeAdvanced" />
        </div>
      </template>
    </div><!-- /proc-panel__right -->

    <!-- (legacy summary kept for completeness — hidden in split layout) -->

    <!-- Create form overlay -->
    <div v-if="showForm" class="proc-form-overlay" @click.self="showForm = false">
      <div class="proc-form">
        <h4 class="proc-form__title">新增程序</h4>
        <div v-if="formError" class="proc-form__error">{{ formError }}</div>

        <label class="proc-form__label">
          程序标题 <span class="req">*</span>
          <input v-model="form.title" class="proc-form__input" placeholder="如：主执行程序" />
        </label>

        <div class="proc-form__row">
          <label class="proc-form__label proc-form__half">
            一级分类
            <select v-model="form.procedureCategoryL1" class="proc-form__input" @change="form.procedureCategoryL2 = ''">
              <option value="">请选择</option>
              <option v-for="c in CATEGORY_L1" :key="c.code" :value="c.code">{{ c.label }}</option>
            </select>
          </label>
          <label class="proc-form__label proc-form__half">
            二级分类
            <select v-model="form.procedureCategoryL2" class="proc-form__input" :disabled="!l2Options.length">
              <option value="">请选择</option>
              <option v-for="c in l2Options" :key="c.code" :value="c.code">{{ c.label }}</option>
            </select>
          </label>
        </div>

        <div class="proc-form__row">
          <label class="proc-form__label proc-form__half">
            案号
            <input v-model="form.proceedingNo" class="proc-form__input" placeholder="(2026)京0105执1234" />
          </label>
          <label class="proc-form__label proc-form__half">
            立案日期
            <input type="date" v-model="form.filedAt" class="proc-form__input" />
          </label>
        </div>

        <label class="proc-form__label">
          受理法院/仲裁机构
          <input v-model="form.filingCourt" class="proc-form__input" placeholder="如：北京市朝阳区人民法院" />
        </label>

        <div class="proc-form__row">
          <label class="proc-form__label proc-form__half">
            案由
            <input v-model="form.causeOfAction" class="proc-form__input" placeholder="如：民间借贷纠纷" />
          </label>
          <label class="proc-form__label proc-form__half">
            标的金额
            <input type="number" v-model.number="form.principalAmount" class="proc-form__input" placeholder="元" step="0.01" />
          </label>
        </div>

        <div class="proc-form__actions">
          <button class="proc-form__cancel" @click="showForm = false">取消</button>
          <button class="proc-form__submit" @click="submitCreate" :disabled="saving">
            {{ saving ? '保存中…' : '创建' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 工作流模板选择弹窗 -->
    <WorkflowTemplateSelectDialog
      v-if="showWfSelectDialog && wfTargetProcId"
      :proceeding-id="wfTargetProcId"
      :proc-type="wfTargetProcType"
      @close="showWfSelectDialog = false"
      @inited="onWfInited"
      @create="onWfCreateTemplate"
      @edit="onWfEditTemplate"
    />

    <!-- 工作流模板编辑弹窗 -->
    <WorkflowTemplateEditDialog
      v-if="showWfEditDialog"
      :template="wfEditTemplate"
      :default-proc-type="wfTargetProcType"
      @close="showWfEditDialog = false"
      @saved="onWfTemplateSaved"
    />
  </div>
</template>

<style scoped>
/* ── Layout ── */
.proc-panel { display: flex; gap: 0; min-height: 500px; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; }

/* ── Left panel ── */
.proc-panel__left {
  width: 260px; flex-shrink: 0; border-right: 1px solid #e2e8f0;
  display: flex; flex-direction: column; background: #f8fafc;
  overflow-y: auto;
}
.proc-panel__header {
  display: flex; align-items: center; gap: 8px;
  padding: 12px 14px; border-bottom: 1px solid #e2e8f0;
  background: #fff; flex-shrink: 0;
}
.proc-panel__title { font-size: 0.9375rem; font-weight: 600; color: #1e293b; margin: 0; }
.proc-panel__count { font-size: 0.75rem; color: #64748b; }
.proc-panel__add {
  margin-left: auto;
  background: linear-gradient(135deg, #0037d0, #1b4dff);
  color: #fff; border: none; border-radius: 4px;
  padding: 4px 10px; font-size: 0.75rem; cursor: pointer; white-space: nowrap;
}
.proc-panel__add:hover { opacity: 0.9; }

/* §3.3 suggestions (compact) */
.proc-suggest {
  background: #eff6ff; border-bottom: 1px solid #bfdbfe;
  padding: 8px 12px; flex-shrink: 0;
}
.proc-suggest__header { display: flex; align-items: center; gap: 4px; margin-bottom: 6px; }
.proc-suggest__icon { font-size: 0.875rem; }
.proc-suggest__title { font-size: 0.75rem; font-weight: 600; color: #1e40af; }
.proc-suggest__close {
  margin-left: auto; background: none; border: none; color: #64748b;
  cursor: pointer; font-size: 0.8125rem; padding: 1px 3px;
}
.proc-suggest__list { display: flex; flex-direction: column; gap: 4px; }
.proc-suggest__item {
  background: #fff; border: 1px solid #93c5fd; border-radius: 5px;
  padding: 6px 8px;
}
.proc-suggest__item--risk { border-color: #fbbf24; background: #fffbeb; }
.proc-suggest__item-main { display: flex; align-items: center; gap: 6px; }
.proc-suggest__item-title { font-size: 0.75rem; font-weight: 500; color: #1e293b; flex: 1; }
.proc-suggest__apply {
  background: #0037d0; color: #fff; border: none; border-radius: 3px;
  font-size: 0.6875rem; padding: 2px 6px; cursor: pointer; white-space: nowrap;
}
.proc-suggest__apply:hover { opacity: 0.9; }
.proc-suggest__hint { font-size: 0.6875rem; color: #92400e; margin-top: 2px; }

.proc-panel__loading, .proc-panel__error, .proc-panel__empty {
  text-align: center; padding: 24px 12px; color: #64748b; font-size: 0.8125rem;
}
.proc-panel__error { color: #dc2626; }

/* Compact card list */
.proc-cards { flex: 1; padding: 8px; display: flex; flex-direction: column; gap: 4px; }

.proc-card {
  background: #fff; border-radius: 7px; padding: 10px 12px;
  border: 1px solid #e2e8f0; cursor: pointer;
  transition: border-color 0.12s, box-shadow 0.12s;
}
.proc-card:hover { border-color: #93c5fd; }
.proc-card--primary { border-left: 3px solid #0037d0; }
.proc-card--active { border-color: #0037d0; background: #eff6ff; box-shadow: 0 1px 6px rgba(0,55,208,0.1); }

.proc-card__top { display: flex; align-items: center; gap: 6px; margin-bottom: 3px; }
.proc-card__status-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
.proc-card__name { font-size: 0.8125rem; font-weight: 600; color: #1e293b; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.proc-card__primary-badge {
  background: #dbeafe; color: #1e40af; font-size: 0.625rem;
  padding: 1px 4px; border-radius: 3px; font-weight: 600; flex-shrink: 0;
}
.proc-card__remove {
  background: none; border: none; color: #94a3b8; font-size: 1rem;
  cursor: pointer; padding: 0 2px; line-height: 1; flex-shrink: 0;
}
.proc-card__remove:hover { color: #dc2626; }

/* card info rows */
.proc-card__cat-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 3px; }
.proc-card__cat { font-size: 0.75rem; color: #64748b; }
.proc-card__status-text { font-size: 0.6875rem; font-weight: 500; flex-shrink: 0; }
.proc-card__no { font-size: 0.75rem; color: #475569; margin-bottom: 2px; font-family: 'Courier New', monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.proc-card__court { font-size: 0.75rem; color: #475569; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.proc-card__amounts { display: flex; align-items: center; justify-content: space-between; margin-bottom: 3px; }
.proc-card__amount { font-size: 0.75rem; font-weight: 600; color: #0037d0; }
.proc-card__filed { font-size: 0.6875rem; color: #94a3b8; }

.proc-card__wf-mini { margin-top: 4px; }
.proc-card__wf-mini-bar { height: 4px; background: #e2e8f0; border-radius: 2px; overflow: hidden; margin-bottom: 2px; }
.proc-card__wf-mini-fill {
  height: 100%; background: linear-gradient(90deg, #3b82f6, #0037d0);
  border-radius: 2px; transition: width 0.4s;
}
.proc-card__wf-mini-fill--done { background: linear-gradient(90deg, #22c55e, #16a34a); }
.proc-card__wf-mini-node { font-size: 0.625rem; color: #94a3b8; }
.proc-card__no-wf { font-size: 0.625rem; color: #94a3b8; margin-top: 3px; font-style: italic; }

/* Compact project totals */
.proc-totals {
  padding: 10px 12px; border-top: 1px solid #e2e8f0;
  background: #f0f4ff; font-size: 0.75rem; flex-shrink: 0;
}
.proc-totals__row { display: flex; justify-content: space-between; padding: 1px 0; color: #475569; }
.proc-totals__row b { font-weight: 600; color: #1e293b; }
.proc-totals__row--total { margin-top: 4px; padding-top: 4px; border-top: 1px solid #bfdbfe; font-weight: 600; }
.proc-totals__row--total b { color: #0037d0; }
.proc-totals__paid { color: #16a34a !important; }

/* ── Right panel ── */
.proc-panel__right {
  flex: 1; min-width: 0; overflow-y: auto;
  background: #fff; display: flex; flex-direction: column;
}

/* Empty state */
.proc-detail--empty {
  flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
  color: #94a3b8; text-align: center; padding: 40px;
}
.proc-detail__empty-icon { font-size: 2.5rem; margin-bottom: 12px; opacity: 0.4; }
.proc-detail--empty p { font-size: 0.875rem; margin: 0; }
.proc-detail__empty-hint { margin-top: 8px !important; max-width: 320px; line-height: 1.6; color: #64748b; }

/* Detail view */
.proc-detail { flex: 1; display: flex; flex-direction: column; padding: 16px; }
.proc-detail__hd {
  background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;
  padding: 14px 16px; margin-bottom: 14px;
}
.proc-detail__title-row { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.proc-detail__title { font-size: 1rem; font-weight: 700; color: #1e293b; flex: 1; }
.proc-detail__primary-badge {
  background: #dbeafe; color: #1e40af; font-size: 0.6875rem;
  padding: 2px 7px; border-radius: 3px; font-weight: 600;
}
.proc-detail__status { font-size: 0.8125rem; font-weight: 500; }
.proc-detail__meta { display: flex; flex-wrap: wrap; gap: 8px 14px; font-size: 0.8125rem; color: #64748b; margin-bottom: 10px; }

.proc-detail__actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.proc-detail__calc-btn {
  background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 4px;
  padding: 4px 12px; font-size: 0.8125rem; color: #1d4ed8; cursor: pointer;
}
.proc-detail__calc-btn:hover { background: #dbeafe; }
.proc-detail__calc-date { font-size: 0.75rem; color: #94a3b8; }
.proc-detail__wf-init-btn {
  background: #f0f4ff; border: 1px dashed #93c5fd; border-radius: 4px;
  padding: 4px 12px; font-size: 0.8125rem; color: #1d4ed8; cursor: pointer;
}
.proc-detail__wf-init-btn:hover { background: #dbeafe; }
.proc-detail__wf-init-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.proc-detail__finance {
  display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 10px;
  padding-top: 8px; border-top: 1px dashed #e2e8f0; font-size: 0.8125rem; color: #475569;
}
.proc-detail__fin-item b { font-weight: 600; color: #1e293b; }
.proc-detail__fin-paid { color: #16a34a !important; }
.proc-detail__fin-total { font-weight: 600; color: #0037d0; }
.proc-detail__fin-total b { color: #0037d0; }

/* Form overlay */
.proc-form-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,0.3); z-index: 1000;
  display: flex; align-items: center; justify-content: center;
}
.proc-form {
  background: #fff; border-radius: 12px; padding: 24px 28px;
  width: 520px; max-width: 90vw; max-height: 85vh; overflow-y: auto;
  box-shadow: 0 0 24px rgba(10,85,255,0.08);
}
.proc-form__title { font-size: 1.05rem; font-weight: 600; color: #1e293b; margin: 0 0 16px; }
.proc-form__error { color: #dc2626; font-size: 0.8125rem; margin-bottom: 12px; padding: 8px; background: #fef2f2; border-radius: 4px; }
.proc-form__label { display: block; font-size: 0.8125rem; color: #475569; margin-bottom: 12px; }
.req { color: #dc2626; }
.proc-form__input {
  display: block; width: 100%; margin-top: 4px;
  padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 4px;
  font-size: 0.875rem; color: #1e293b; box-sizing: border-box;
}
.proc-form__input:focus { outline: none; border-color: #0037d0; box-shadow: 0 0 0 2px rgba(0,55,208,0.1); }
.proc-form__row { display: flex; gap: 12px; }
.proc-form__half { flex: 1; }
.proc-form__actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 20px; }
.proc-form__cancel {
  background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 4px;
  padding: 8px 18px; font-size: 0.875rem; cursor: pointer; color: #475569;
}
.proc-form__submit {
  background: linear-gradient(135deg, #0037d0, #1b4dff);
  color: #fff; border: none; border-radius: 4px;
  padding: 8px 22px; font-size: 0.875rem; cursor: pointer;
}
.proc-form__submit:disabled { opacity: 0.6; cursor: not-allowed; }
</style>
