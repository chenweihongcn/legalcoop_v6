<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue'
import apiClient from '../api/client'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import WorkbenchEmptyState from '../components/case/workbench/WorkbenchEmptyState.vue'
import WorkbenchStickyHeader from '../components/case/workbench/WorkbenchStickyHeader.vue'
import type { WorkbenchBadgeTone } from '../components/case/workbench/workbenchShared'

const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

/* ── Types ── */
interface StmtAccount {
  id: string; subjectId: string | null; accountName: string; bankName: string | null;
  accountNoSuffix: string | null; accountType: string; source: string;
  isKeyFocus: boolean; remark: string | null; createdAt: string
}
interface StmtBatch {
  id: string; accountId: string; batchName: string; dateFrom: string | null; dateTo: string | null;
  sourceType: string; sourceFileId: string | null; totalRows: number | null;
  totalInAmount: number | null; totalOutAmount: number | null;
  parseStatus: string; reviewStatus: string; remark: string | null; createdAt: string;
  accountInfo: { name: string; bank: string; suffix: string }
}
interface StmtEntry {
  id: string; batchId: string; accountId: string; txnDate: string; txnTime: string | null;
  direction: 'IN' | 'OUT'; amount: number; balance: number | null;
  counterpartName: string | null; counterpartAccount: string | null; counterpartBank: string | null;
  summary: string | null; channel: string | null; referenceNo: string | null; purposeTag: string | null;
  isSuspicious: boolean; linkedClueId: string | null; annotationText: string | null;
  remark: string | null; createdAt: string;
  accountInfo: { name: string; bank: string; suffix: string }
}

/* ── State ── */
const accounts = ref<StmtAccount[]>([])
const batches = ref<StmtBatch[]>([])
const entries = ref<StmtEntry[]>([])
const loading = ref(false)
const loadingEntries = ref(false)
const error = ref('')

// Filters
const filter = reactive({
  accountId: '',
  keyword: '',
  isSuspicious: false,
  direction: '' as '' | 'IN' | 'OUT',
  dateFrom: '',
  dateTo: '',
  amountMin: '',
  amountMax: '',
  counterpart: '',
  sortBy: 'txn_date' as string,
  sortOrder: 'DESC' as 'ASC' | 'DESC',
})

// Pagination
const page = ref(1)
const pageSize = ref(50)
const totalCount = ref(0)

// Views
const activeView = ref<'table' | 'graph' | 'trend'>('table')

// Account form
const showAccountForm = ref(false)
const accountForm = reactive({ accountName: '', bankName: '', accountNoSuffix: '', accountType: 'PERSONAL' })
const creatingAccount = ref(false)

// Upload dialog
const showUpload = ref(false)

// Detail panel
const expandedEntryId = ref<string | null>(null)
const annotationDraft = ref('')

/* ── Computed KPIs ── */
const kpis = computed(() => {
  const items = entries.value
  let totalIn = 0, totalOut = 0, suspicious = 0, linkedClue = 0
  for (const e of items) {
    const amt = Number(e.amount) || 0
    if (e.direction === 'IN') totalIn += amt; else totalOut += amt
    if (e.isSuspicious) suspicious++
    if (e.linkedClueId) linkedClue++
  }
  return {
    totalCount: totalCount.value,
    totalIn, totalOut,
    suspicious, linkedClue,
    accountCount: accounts.value.length,
  }
})

const ACTIVE_VIEW_LABELS: Record<'table' | 'graph' | 'trend', string> = {
  table: '交易明细',
  graph: '交易对手分析',
  trend: '趋势分析',
}

const headerBadges = computed<Array<{ label: string; tone?: WorkbenchBadgeTone }>>(() => {
  const badges: Array<{ label: string; tone?: WorkbenchBadgeTone }> = [
    { label: `当前视图：${ACTIVE_VIEW_LABELS[activeView.value]}`, tone: 'primary' },
    { label: `${kpis.value.accountCount} 个账户`, tone: kpis.value.accountCount > 0 ? 'info' : 'gray' },
    { label: `${kpis.value.suspicious} 条可疑交易`, tone: kpis.value.suspicious > 0 ? 'warning' : 'gray' },
  ]
  if (loading.value || loadingEntries.value) {
    badges.push({ label: '数据更新中', tone: 'warning' })
  }
  return badges
})

const dashboardMetrics = computed(() => [
  {
    key: 'accounts',
    label: '关联账户',
    value: `${kpis.value.accountCount} 个`,
    note: batches.value.length > 0 ? `${batches.value.length} 个导入批次已归档` : '尚未形成导入批次',
    tone: kpis.value.accountCount > 0 ? 'info' as const : 'gray' as const,
  },
  {
    key: 'transactions',
    label: '交易笔数',
    value: kpis.value.totalCount.toLocaleString('zh-CN'),
    note: filter.accountId ? '当前按单账户筛选' : '当前按全案流水汇总',
    tone: kpis.value.totalCount > 0 ? 'primary' as const : 'gray' as const,
  },
  {
    key: 'in',
    label: '总流入',
    value: fmtAmt(kpis.value.totalIn),
    note: kpis.value.totalIn > 0 ? '含全部已加载流水记录' : '暂未形成流入记录',
    tone: kpis.value.totalIn > 0 ? 'success' as const : 'gray' as const,
  },
  {
    key: 'out',
    label: '总流出',
    value: fmtAmt(kpis.value.totalOut),
    note: kpis.value.totalOut > 0 ? '可用于识别异常转出' : '暂未形成流出记录',
    tone: kpis.value.totalOut > 0 ? 'warning' as const : 'gray' as const,
  },
  {
    key: 'suspicious',
    label: '可疑交易',
    value: `${kpis.value.suspicious} 条`,
    note: kpis.value.suspicious > 0 ? '建议优先核查对手与用途' : '当前未命中可疑规则',
    tone: kpis.value.suspicious > 0 ? 'danger' as const : 'gray' as const,
  },
  {
    key: 'linked',
    label: '已转线索',
    value: `${kpis.value.linkedClue} 条`,
    note: kpis.value.linkedClue > 0 ? '已纳入案件线索链路' : '尚未转入案件线索',
    tone: kpis.value.linkedClue > 0 ? 'success' as const : 'gray' as const,
  },
])

/* ── API ── */
async function fetchAccounts() {
  try {
    const r = await apiClient.get(`/api/tenant/cases/${props.caseId}/statement-accounts`)
    accounts.value = r.data?.data?.items || []
  } catch (e: any) { console.error('fetchAccounts', e) }
}
async function fetchBatches() {
  try {
    const r = await apiClient.get(`/api/tenant/cases/${props.caseId}/statement-batches`)
    batches.value = r.data?.data?.items || []
  } catch (e: any) { console.error('fetchBatches', e) }
}
async function fetchEntries() {
  loadingEntries.value = true
  try {
    const params: Record<string, string> = {}
    if (filter.accountId) params.accountId = filter.accountId
    if (filter.keyword) params.keyword = filter.keyword
    if (filter.isSuspicious) params.isSuspicious = 'true'
    if (filter.direction) params.direction = filter.direction
    if (filter.dateFrom) params.dateFrom = filter.dateFrom
    if (filter.dateTo) params.dateTo = filter.dateTo
    if (filter.amountMin) params.amountMin = filter.amountMin
    if (filter.amountMax) params.amountMax = filter.amountMax
    if (filter.counterpart) params.counterpart = filter.counterpart
    params.sortBy = filter.sortBy
    params.sortOrder = filter.sortOrder
    params.page = String(page.value)
    params.pageSize = String(pageSize.value)
    const r = await apiClient.get(`/api/tenant/cases/${props.caseId}/statement-entries`, { params })
    entries.value = r.data?.data?.items || []
    totalCount.value = r.data?.data?.total ?? entries.value.length
  } catch (e: any) {
    console.error('fetchEntries', e)
    error.value = e.message
  } finally { loadingEntries.value = false }
}

async function toggleSuspicious(entry: StmtEntry) {
  try {
    await apiClient.put(`/api/tenant/cases/${props.caseId}/statement-entries/${entry.id}/actions`, {
      action: 'TOGGLE_SUSPICIOUS', payload: { isSuspicious: !entry.isSuspicious }
    })
    entry.isSuspicious = !entry.isSuspicious
  } catch (e: any) { console.error('toggleSuspicious', e) }
}

async function saveAnnotation(entry: StmtEntry) {
  try {
    await apiClient.put(`/api/tenant/cases/${props.caseId}/statement-entries/${entry.id}/actions`, {
      action: 'SET_ANNOTATION', payload: { text: annotationDraft.value || null }
    })
    entry.annotationText = annotationDraft.value || null
  } catch (e: any) { console.error('saveAnnotation', e) }
}

async function createAccount() {
  if (!accountForm.accountName) return
  creatingAccount.value = true
  try {
    await apiClient.post(`/api/tenant/cases/${props.caseId}/statement-accounts`, {
      accountName: accountForm.accountName,
      bankName: accountForm.bankName || null,
      accountNoSuffix: accountForm.accountNoSuffix || null,
      accountType: accountForm.accountType,
    })
    await fetchAccounts()
    showAccountForm.value = false
    accountForm.accountName = ''; accountForm.bankName = ''; accountForm.accountNoSuffix = ''
  } catch (e: any) { console.error('createAccount', e) }
  finally { creatingAccount.value = false }
}

/* ── Smart suspicious detection (frontend rules) ── */
const SUSPICIOUS_RULES = [
  { id: 'large', label: '大额交易', test: (e: StmtEntry) => Number(e.amount) >= 50000 },
  { id: 'night', label: '深夜交易', test: (e: StmtEntry) => {
    if (!e.txnTime) return false
    const h = parseInt(e.txnTime.split(':')[0] || '0')
    return h >= 22 || h < 6
  }},
  { id: 'round', label: '整数金额', test: (e: StmtEntry) => {
    const a = Number(e.amount)
    return a >= 10000 && a % 10000 === 0
  }},
]
const smartRunning = ref(false)
async function runSmartDetection() {
  smartRunning.value = true
  let flagged = 0
  for (const entry of entries.value) {
    if (entry.isSuspicious) continue
    const hit = SUSPICIOUS_RULES.some(r => r.test(entry))
    if (hit) {
      await toggleSuspicious(entry)
      flagged++
    }
  }
  smartRunning.value = false
  alert(`智能标记完成，新标记 ${flagged} 条可疑交易`)
}

/* ── Counterpart analytics (frontend aggregation) ── */
interface CounterpartSummary {
  name: string; totalIn: number; totalOut: number; txnCount: number; firstDate: string; lastDate: string
}
const counterpartData = computed<CounterpartSummary[]>(() => {
  const map = new Map<string, CounterpartSummary>()
  for (const e of entries.value) {
    const name = e.counterpartName || '(未知对手)'
    let s = map.get(name)
    if (!s) { s = { name, totalIn: 0, totalOut: 0, txnCount: 0, firstDate: e.txnDate, lastDate: e.txnDate }; map.set(name, s) }
    const amt = Number(e.amount) || 0
    if (e.direction === 'IN') s.totalIn += amt; else s.totalOut += amt
    s.txnCount++
    if (e.txnDate < s.firstDate) s.firstDate = e.txnDate
    if (e.txnDate > s.lastDate) s.lastDate = e.txnDate
  }
  return Array.from(map.values()).sort((a, b) => (b.totalIn + b.totalOut) - (a.totalIn + a.totalOut))
})

/* ── Time series (frontend aggregation) ── */
interface TimePoint { date: string; totalIn: number; totalOut: number; count: number }
const timeSeriesData = computed<TimePoint[]>(() => {
  const map = new Map<string, TimePoint>()
  for (const e of entries.value) {
    const d = e.txnDate?.substring(0, 10) || 'unknown'
    let tp = map.get(d)
    if (!tp) { tp = { date: d, totalIn: 0, totalOut: 0, count: 0 }; map.set(d, tp) }
    const amt = Number(e.amount) || 0
    if (e.direction === 'IN') tp.totalIn += amt; else tp.totalOut += amt
    tp.count++
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date))
})

/* ── CSV Export ── */
function exportCsv() {
  const header = ['交易日期', '交易时间', '收支', '金额', '余额', '交易对手', '对手账号', '对手银行', '摘要', '是否可疑', '备注']
  const rows = entries.value.map(e => [
    e.txnDate, e.txnTime || '', e.direction === 'IN' ? '收入' : '支出',
    e.amount, e.balance ?? '', e.counterpartName || '', e.counterpartAccount || '',
    e.counterpartBank || '', e.summary || '', e.isSuspicious ? '可疑' : '正常', e.remark || ''
  ])
  const csv = '\uFEFF' + [header, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `流水明细_${props.caseId}_${new Date().toISOString().substring(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

/* ── Toggle detail ── */
function toggleDetail(entry: StmtEntry) {
  if (expandedEntryId.value === entry.id) { expandedEntryId.value = null; return }
  expandedEntryId.value = entry.id
  annotationDraft.value = entry.annotationText || ''
}

/* ── Filter helpers ── */
function resetFilters() {
  filter.accountId = ''; filter.keyword = ''; filter.isSuspicious = false
  filter.direction = ''; filter.dateFrom = ''; filter.dateTo = ''
  filter.amountMin = ''; filter.amountMax = ''; filter.counterpart = ''
  page.value = 1
  fetchEntries()
}

function fmtAmt(v: number | null | undefined) {
  if (v == null) return '-'
  return '¥' + Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/* ── Graph helpers ── */
const selectedCounterpart = ref<string | null>(null)
function selectCounterpart(name: string) {
  selectedCounterpart.value = name
  filter.counterpart = name
  activeView.value = 'table'
  page.value = 1
  fetchEntries()
}

/* ── Watchers ── */
watch([() => filter.accountId, () => filter.keyword, () => filter.isSuspicious, () => filter.direction,
       () => filter.dateFrom, () => filter.dateTo, () => filter.amountMin, () => filter.amountMax,
       () => filter.counterpart, () => filter.sortBy, () => filter.sortOrder], () => {
  page.value = 1
  fetchEntries()
}, { deep: false })

watch(page, fetchEntries)

/* ── Init ── */
onMounted(async () => {
  loading.value = true
  await Promise.all([fetchAccounts(), fetchBatches(), fetchEntries()])
  loading.value = false
})

/* ── Upload callback ── */
function onUploadComplete() {
  showUpload.value = false
  fetchBatches()
  fetchEntries()
}

/* Size helpers for graph */
const topCounterparts = computed(() => counterpartData.value.slice(0, 20))
const maxCounterpartFlow = computed(() => {
  const top = topCounterparts.value
  if (!top.length) return 1
  return Math.max(...top.map(c => c.totalIn + c.totalOut), 1)
})
</script>

<template>
  <section class="stmt-workbench theme-ops-density theme-workbench-ledger">
    <WorkbenchStickyHeader
      kicker="资金流水台账"
      title="资金流水"
      subtitle="按账户、交易、对手和趋势连续查看案件资金轨迹，服务线索识别、异常筛查和回款研判。"
      :badges="headerBadges"
    >
      <template #actions>
        <WorkbenchActionButton label="返回案件详情" variant="ghost" @click="emit('navigate', 'workbench')" />
        <WorkbenchActionButton label="上传流水" @click="showUpload = true" />
        <WorkbenchActionButton label="导出 CSV" variant="ghost" :disabled="!entries.length" @click="exportCsv" />
      </template>
    </WorkbenchStickyHeader>

    <WorkbenchDashboardStrip :metrics="dashboardMetrics" />

    <!-- Toolbar: Accounts + Upload + View Switch -->
    <div class="stmt-toolbar">
      <div class="toolbar-left">
        <div class="account-chips">
          <button class="acc-chip" :class="{ active: !filter.accountId }" @click="filter.accountId = ''">全部账户</button>
          <button v-for="a in accounts" :key="a.id" class="acc-chip" :class="{ active: filter.accountId === a.id }" @click="filter.accountId = a.id">
            🏦 {{ a.accountName }} <span v-if="a.accountNoSuffix" class="acc-suffix">*{{ a.accountNoSuffix }}</span>
          </button>
          <button class="acc-chip acc-add" @click="showAccountForm = !showAccountForm">+ 添加账户</button>
        </div>
      </div>
      <div class="toolbar-right wb-no-print">
        <WorkbenchActionButton variant="ghost" :disabled="smartRunning || !entries.length" @click="runSmartDetection">
          {{ smartRunning ? '分析中...' : '智能标记可疑' }}
        </WorkbenchActionButton>
      </div>
    </div>

    <!-- New account form (inline) -->
    <div v-if="showAccountForm" class="inline-form">
      <input v-model="accountForm.accountName" placeholder="户名 *" class="if-input" />
      <input v-model="accountForm.bankName" placeholder="开户行" class="if-input" />
      <input v-model="accountForm.accountNoSuffix" placeholder="账号后4位" class="if-input if-short" />
      <select v-model="accountForm.accountType" class="if-input if-short">
        <option value="PERSONAL">个人</option>
        <option value="CORPORATE">对公</option>
      </select>
      <WorkbenchActionButton class="if-btn" :disabled="creatingAccount || !accountForm.accountName" @click="createAccount">
        {{ creatingAccount ? '创建中...' : '✓ 创建' }}
      </WorkbenchActionButton>
      <WorkbenchActionButton class="if-btn" variant="ghost" @click="showAccountForm = false">取消</WorkbenchActionButton>
    </div>

    <!-- Filter Bar -->
    <div class="stmt-filter-bar">
      <div class="filter-row">
        <div class="filter-group">
          <label>方向</label>
          <select v-model="filter.direction" class="f-input">
            <option value="">全部</option>
            <option value="IN">流入</option>
            <option value="OUT">流出</option>
          </select>
        </div>
        <div class="filter-group">
          <label>起始日期</label>
          <input type="date" v-model="filter.dateFrom" class="f-input" />
        </div>
        <div class="filter-group">
          <label>截止日期</label>
          <input type="date" v-model="filter.dateTo" class="f-input" />
        </div>
        <div class="filter-group">
          <label>最小金额</label>
          <input type="number" v-model="filter.amountMin" placeholder="¥" class="f-input f-short" />
        </div>
        <div class="filter-group">
          <label>最大金额</label>
          <input type="number" v-model="filter.amountMax" placeholder="¥" class="f-input f-short" />
        </div>
        <div class="filter-group">
          <label>交易对手</label>
          <input v-model="filter.counterpart" placeholder="模糊搜索..." class="f-input" />
        </div>
        <div class="filter-group">
          <label>关键词</label>
          <input v-model="filter.keyword" placeholder="摘要/备注..." class="f-input" />
        </div>
        <div class="filter-group f-check">
          <label><input type="checkbox" v-model="filter.isSuspicious" /> 仅可疑</label>
        </div>
        <WorkbenchActionButton class="f-reset" variant="ghost" size="sm" @click="resetFilters">重置</WorkbenchActionButton>
      </div>
    </div>

    <!-- View Tabs -->
    <div class="view-tabs">
      <WorkbenchActionButton :variant="activeView === 'table' ? 'primary' : 'ghost'" @click="activeView = 'table'">交易明细</WorkbenchActionButton>
      <WorkbenchActionButton :variant="activeView === 'graph' ? 'primary' : 'ghost'" @click="activeView = 'graph'">交易对手分析</WorkbenchActionButton>
      <WorkbenchActionButton :variant="activeView === 'trend' ? 'primary' : 'ghost'" @click="activeView = 'trend'">趋势分析</WorkbenchActionButton>
    </div>

    <!-- ═══ TABLE VIEW ═══ -->
    <div v-if="activeView === 'table'" class="stmt-table-container">
      <div v-if="loadingEntries" class="stmt-loading">加载流水中...</div>
      <div v-else-if="!entries.length" class="stmt-empty-state">
        <WorkbenchEmptyState
          :title="!accounts.length ? '暂无关联银行账户' : '暂无匹配的流水记录'"
          :description="!accounts.length ? '先添加银行账户，再上传流水数据。' : '尝试调整筛选条件，或上传新的流水文件。'"
          :action-label="!accounts.length ? '添加账户' : '上传流水'"
          @action="!accounts.length ? showAccountForm = true : showUpload = true"
        />
      </div>
      <template v-else>
        <div class="stmt-table-wrap">
          <table class="stmt-table">
            <thead>
              <tr>
                <th class="th-sort" @click="filter.sortBy = 'txn_date'; filter.sortOrder = filter.sortOrder === 'ASC' ? 'DESC' : 'ASC'">
                  交易日期 {{ filter.sortBy === 'txn_date' ? (filter.sortOrder === 'ASC' ? '↑' : '↓') : '' }}
                </th>
                <th>时间</th>
                <th>收支</th>
                <th class="th-sort" @click="filter.sortBy = 'amount'; filter.sortOrder = filter.sortOrder === 'ASC' ? 'DESC' : 'ASC'">
                  金额 {{ filter.sortBy === 'amount' ? (filter.sortOrder === 'ASC' ? '↑' : '↓') : '' }}
                </th>
                <th class="th-sort" @click="filter.sortBy = 'balance'; filter.sortOrder = filter.sortOrder === 'ASC' ? 'DESC' : 'ASC'">
                  余额 {{ filter.sortBy === 'balance' ? (filter.sortOrder === 'ASC' ? '↑' : '↓') : '' }}
                </th>
                <th>交易对手</th>
                <th>对手账号</th>
                <th>摘要</th>
                <th>账户</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="e in entries" :key="e.id">
                <tr :class="{ 'row-suspicious': e.isSuspicious, 'row-expanded': expandedEntryId === e.id }" @click="toggleDetail(e)">
                  <td class="td-date">{{ e.txnDate }}</td>
                  <td class="td-time">{{ e.txnTime || '-' }}</td>
                  <td :class="e.direction === 'IN' ? 'text-in' : 'text-out'">{{ e.direction === 'IN' ? '收入' : '支出' }}</td>
                  <td class="td-amt">{{ fmtAmt(e.amount) }}</td>
                  <td class="td-bal">{{ e.balance != null ? fmtAmt(e.balance) : '-' }}</td>
                  <td class="td-cp">{{ e.counterpartName || '-' }}</td>
                  <td class="td-acc-no">{{ e.counterpartAccount || '-' }}</td>
                  <td class="td-summary">{{ e.summary || '-' }}</td>
                  <td class="td-acct">{{ e.accountInfo?.name || '-' }}</td>
                  <td>
                    <span v-if="e.isSuspicious" class="badge-suspicious">🚨 可疑</span>
                    <span v-else-if="e.linkedClueId" class="badge-linked">🔗 已关联</span>
                    <span v-else class="badge-normal">正常</span>
                  </td>
                  <td class="td-actions" @click.stop>
                    <button class="s-btn" @click="toggleSuspicious(e)">
                      {{ e.isSuspicious ? '取消' : '⚠️' }}
                    </button>
                    <button class="s-btn" @click="toggleDetail(e)">{{ expandedEntryId === e.id ? '收起' : '详情' }}</button>
                  </td>
                </tr>
                <!-- Expanded detail row -->
                <tr v-if="expandedEntryId === e.id" class="detail-row">
                  <td colspan="11">
                    <div class="entry-detail-panel">
                      <div class="edp-grid">
                        <div class="edp-item"><span class="edp-label">交易对手银行</span><span>{{ e.counterpartBank || '-' }}</span></div>
                        <div class="edp-item"><span class="edp-label">渠道</span><span>{{ e.channel || '-' }}</span></div>
                        <div class="edp-item"><span class="edp-label">参考号</span><span>{{ e.referenceNo || '-' }}</span></div>
                        <div class="edp-item"><span class="edp-label">用途标签</span><span>{{ e.purposeTag || '-' }}</span></div>
                        <div class="edp-item"><span class="edp-label">所属批次</span><span>{{ e.batchId?.substring(0, 8) || '-' }}</span></div>
                        <div class="edp-item"><span class="edp-label">备注</span><span>{{ e.remark || '-' }}</span></div>
                      </div>
                      <div class="edp-annotation">
                        <label>批注</label>
                        <div class="edp-anno-row">
                          <input v-model="annotationDraft" placeholder="添加调查批注..." class="f-input" />
                          <WorkbenchActionButton class="edp-save" size="sm" @click="saveAnnotation(e)">保存</WorkbenchActionButton>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        <!-- Pagination -->
        <div class="stmt-pagination">
          <span class="pg-info">共 {{ totalCount.toLocaleString() }} 条</span>
          <button class="pg-btn" :disabled="page <= 1" @click="page--">‹</button>
          <span class="pg-current">{{ page }} / {{ Math.ceil(totalCount / pageSize) || 1 }}</span>
          <button class="pg-btn" :disabled="page >= Math.ceil(totalCount / pageSize)" @click="page++">›</button>
          <select v-model.number="pageSize" class="pg-size" @change="page = 1">
            <option :value="30">30/页</option>
            <option :value="50">50/页</option>
            <option :value="100">100/页</option>
            <option :value="200">200/页</option>
          </select>
        </div>
      </template>
    </div>

    <!-- ═══ GRAPH VIEW: Counterpart Analysis ═══ -->
    <div v-if="activeView === 'graph'" class="stmt-graph-container">
      <div class="graph-header">
        <h4>交易对手分析（Top 20）</h4>
        <p class="hint">点击对手名称可跳转到该对手的交易明细</p>
      </div>
      <div v-if="!counterpartData.length" class="stmt-empty-state">
        <WorkbenchEmptyState title="暂无交易对手分析数据" description="当前筛选条件下尚未形成可用于对手分析的交易样本。" />
      </div>
      <div v-else class="cp-grid">
        <div v-for="cp in topCounterparts" :key="cp.name" class="cp-card" @click="selectCounterpart(cp.name)">
          <div class="cp-head">
            <strong class="cp-name">{{ cp.name }}</strong>
            <span class="cp-count">{{ cp.txnCount }} 笔</span>
          </div>
          <div class="cp-bars">
            <div class="cp-bar-row">
              <span class="cp-dir text-in">流入</span>
              <div class="cp-bar-track">
                <div class="cp-bar-fill in" :style="{ width: (cp.totalIn / maxCounterpartFlow * 100) + '%' }"></div>
              </div>
              <span class="cp-amt">{{ fmtAmt(cp.totalIn) }}</span>
            </div>
            <div class="cp-bar-row">
              <span class="cp-dir text-out">流出</span>
              <div class="cp-bar-track">
                <div class="cp-bar-fill out" :style="{ width: (cp.totalOut / maxCounterpartFlow * 100) + '%' }"></div>
              </div>
              <span class="cp-amt">{{ fmtAmt(cp.totalOut) }}</span>
            </div>
          </div>
          <div class="cp-footer">
            <span>{{ cp.firstDate }} → {{ cp.lastDate }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ TREND VIEW ═══ -->
    <div v-if="activeView === 'trend'" class="stmt-trend-container">
      <div class="trend-header">
        <h4>资金趋势分析</h4>
      </div>
      <div v-if="!timeSeriesData.length" class="stmt-empty-state">
        <WorkbenchEmptyState title="暂无资金趋势数据" description="当前筛选范围内尚未形成可用于趋势分析的交易时间序列。" />
      </div>
      <div v-else class="trend-content">
        <!-- Simple bar chart via CSS -->
        <div class="trend-chart">
          <div v-for="tp in timeSeriesData" :key="tp.date" class="trend-bar-group">
            <div class="trend-bars">
              <div class="trend-bar in" :style="{ height: Math.max(2, tp.totalIn / Math.max(...timeSeriesData.map(t => Math.max(t.totalIn, t.totalOut)), 1) * 120) + 'px' }"
                   :title="'流入: ' + fmtAmt(tp.totalIn)"></div>
              <div class="trend-bar out" :style="{ height: Math.max(2, tp.totalOut / Math.max(...timeSeriesData.map(t => Math.max(t.totalIn, t.totalOut)), 1) * 120) + 'px' }"
                   :title="'流出: ' + fmtAmt(tp.totalOut)"></div>
            </div>
            <span class="trend-date">{{ tp.date.substring(5) }}</span>
          </div>
        </div>
        <div class="trend-legend">
          <span class="legend-item"><span class="dot in"></span> 流入</span>
          <span class="legend-item"><span class="dot out"></span> 流出</span>
        </div>
        <!-- Summary table -->
        <div class="trend-summary">
          <h5>每日汇总</h5>
          <table class="trend-table">
            <thead><tr><th>日期</th><th>笔数</th><th>流入</th><th>流出</th><th>净额</th></tr></thead>
            <tbody>
              <tr v-for="tp in timeSeriesData" :key="tp.date">
                <td>{{ tp.date }}</td>
                <td>{{ tp.count }}</td>
                <td class="text-in">{{ fmtAmt(tp.totalIn) }}</td>
                <td class="text-out">{{ fmtAmt(tp.totalOut) }}</td>
                <td :class="tp.totalIn - tp.totalOut >= 0 ? 'text-in' : 'text-out'">{{ fmtAmt(tp.totalIn - tp.totalOut) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Upload Dialog -->
    <div v-if="showUpload" class="modal-overlay" @click.self="showUpload = false">
      <StatementUploadDialog
        :caseId="props.caseId"
        :accounts="accounts"
        @close="showUpload = false"
        @complete="onUploadComplete"
      />
    </div>
  </section>
</template>

<script lang="ts">
import StatementUploadDialog from './StatementUploadDialog.vue'
export default { components: { StatementUploadDialog } }
</script>

<style scoped>
.stmt-workbench {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
  flex: 1;
  padding: 0;
  background: var(--wb-surface, #f9fafb);
}

.text-in { color: #34c759; }
.text-out { color: #ff9500; }
.text-warn { color: #ff3b30; }

/* ── Toolbar ── */
.stmt-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
  padding: 14px 16px;
  border-radius: 8px;
  background: var(--wb-content-surface, #ffffff);
  box-shadow: var(--wb-shadow, 0 0 24px rgba(17, 28, 45, 0.04));
}
.toolbar-left { flex: 1; min-width: 0; }
.toolbar-right { display: flex; gap: 8px; flex-shrink: 0; flex-wrap: wrap; }
.account-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.acc-chip {
  height: 32px; padding: 0 12px; border-radius: 4px;
  border: 1px solid var(--wb-border, #e4e7ec); background: var(--wb-content-surface, #fff);
  color: var(--wb-text-body, #344054); font-size: 12px; font-weight: 600;
  cursor: pointer; transition: all 0.15s; white-space: nowrap;
  display: inline-flex; align-items: center; gap: 4px;
}
.acc-chip:hover { border-color: rgba(15,76,129,0.35); color: var(--wb-primary, #0f4c81); }
.acc-chip.active { background: rgba(15,76,129,0.08); border-color: rgba(15,76,129,0.35); color: var(--wb-primary, #0f4c81); font-weight: 700; }
.acc-suffix { font-family: monospace; font-size: 11px; opacity: 0.7; }
.acc-add { border-style: dashed; color: var(--wb-primary, #0f4c81); }

/* ── Inline Form ── */
.inline-form {
  display: flex; gap: 8px; align-items: center; flex-wrap: wrap;
  padding: 12px 14px; background: var(--wb-content-surface, #fff);
  border-radius: 8px; border: 1px solid rgba(15,76,129,0.15);
  box-shadow: var(--wb-shadow, 0 0 24px rgba(17, 28, 45, 0.04));
}
.if-input {
  height: 32px; padding: 0 10px; border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 4px; font-size: 12px; color: var(--wb-text-body, #344054);
  background: var(--wb-surface, #f9fafb);
}
.if-input:focus { border-color: var(--wb-primary, #0f4c81); outline: none; }
.if-short { width: 100px; }
.if-btn { flex: none; }

/* ── Filter Bar ── */
.stmt-filter-bar {
  background: var(--wb-content-surface, #fff);
  border-radius: 8px; padding: 12px 14px;
  box-shadow: var(--wb-shadow, 0 0 24px rgba(17, 28, 45, 0.04));
}
.filter-row {
  display: flex; gap: 10px; align-items: flex-end; flex-wrap: wrap;
}
.filter-group { display: flex; flex-direction: column; gap: 2px; }
.filter-group label { font-size: 10px; color: var(--wb-text-muted, #667085); font-weight: 600; }
.f-input {
  height: 30px; padding: 0 8px; border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 4px; font-size: 12px; color: var(--wb-text-body, #344054);
  background: var(--wb-surface, #f9fafb);
}
.f-input:focus { border-color: var(--wb-primary, #0f4c81); outline: none; }
.f-short { width: 90px; }
.f-check { justify-content: flex-end; }
.f-check label { display: flex; align-items: center; gap: 4px; font-size: 12px; cursor: pointer; height: 30px; }
.f-reset { flex: none; }

/* ── View Tabs ── */
.view-tabs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--wb-content-surface, #fff);
  box-shadow: var(--wb-shadow, 0 0 24px rgba(17, 28, 45, 0.04));
}

/* ── Table Container ── */
.stmt-table-container { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.stmt-table-wrap {
  flex: 1; overflow: auto; background: var(--wb-content-surface, #fff);
  border-radius: 8px; border: 1px solid var(--wb-border-soft, rgba(196,197,217,0.15));
}
.stmt-table { width: 100%; border-collapse: collapse; }
.stmt-table thead { position: sticky; top: 0; z-index: 2; }
.stmt-table th {
  background: var(--wb-head-bg, #f2f4f7); padding: 10px 10px;
  font-size: 11px; font-weight: 700; color: var(--wb-text-muted, #667085);
  text-align: left; white-space: nowrap; border-bottom: 1px solid var(--wb-border-soft, rgba(196,197,217,0.15));
}
.th-sort { cursor: pointer; user-select: none; }
.th-sort:hover { color: var(--wb-primary, #0f4c81); }
.stmt-table td {
  padding: 8px 10px; font-size: 12px; color: var(--wb-text-body, #344054);
  border-bottom: 1px solid rgba(17,28,45,0.04); vertical-align: middle;
}
.stmt-table tbody tr { cursor: pointer; transition: background 0.1s; }
.stmt-table tbody tr:hover { background: rgba(15,76,129,0.03); }
.row-suspicious { background: rgba(255,59,48,0.04) !important; }
.row-expanded { background: rgba(15,76,129,0.06) !important; }
.td-date { white-space: nowrap; font-family: monospace; font-size: 12px; }
.td-time { white-space: nowrap; font-size: 11px; color: var(--wb-text-muted, #667085); }
.td-amt { font-family: Manrope, monospace; font-weight: 700; text-align: right; white-space: nowrap; }
.td-bal { font-family: monospace; font-size: 11px; text-align: right; white-space: nowrap; color: var(--wb-text-muted, #667085); }
.td-cp { max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.td-acc-no { font-family: monospace; font-size: 11px; max-width: 120px; overflow: hidden; text-overflow: ellipsis; }
.td-summary { max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--wb-text-muted, #667085); }
.td-acct { font-size: 11px; white-space: nowrap; max-width: 80px; overflow: hidden; text-overflow: ellipsis; }
.td-actions { display: flex; gap: 4px; }
.s-btn {
  height: 26px; padding: 0 8px; border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 4px; background: transparent; font-size: 11px; cursor: pointer;
  color: var(--wb-text-muted, #667085); transition: all 0.12s; white-space: nowrap;
}
.s-btn:hover { border-color: rgba(15,76,129,0.35); color: var(--wb-primary, #0f4c81); }
.badge-suspicious { font-size: 10px; background: rgba(255,59,48,0.12); color: #ff3b30; padding: 2px 6px; border-radius: 4px; font-weight: 600; white-space: nowrap; }
.badge-linked { font-size: 10px; background: rgba(52,199,89,0.12); color: #34c759; padding: 2px 6px; border-radius: 4px; font-weight: 600; white-space: nowrap; }
.badge-normal { font-size: 10px; background: rgba(17,28,45,0.04); color: var(--wb-text-muted, #667085); padding: 2px 6px; border-radius: 4px; white-space: nowrap; }

/* ── Detail Row ── */
.detail-row td { background: var(--wb-surface, #f9fafb); padding: 0; }
.entry-detail-panel { padding: 12px 16px; }
.edp-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 10px; }
.edp-item { display: flex; flex-direction: column; gap: 2px; }
.edp-label { font-size: 10px; color: var(--wb-text-muted, #667085); text-transform: uppercase; letter-spacing: 0.5px; }
.edp-item span:last-child { font-size: 13px; font-weight: 500; }
.edp-annotation { border-top: 1px solid rgba(17,28,45,0.06); padding-top: 8px; }
.edp-annotation label { font-size: 11px; font-weight: 600; color: var(--wb-text-muted, #667085); display: block; margin-bottom: 4px; }
.edp-anno-row { display: flex; gap: 8px; }
.edp-anno-row .f-input { flex: 1; }
.edp-save { flex: none; }

/* ── Pagination ── */
.stmt-pagination {
  display: flex; align-items: center; gap: 8px; padding: 8px 12px;
  background: var(--wb-content-surface, #fff); border-radius: 0 0 8px 8px;
  border-top: 1px solid rgba(17,28,45,0.06); font-size: 12px;
}
.pg-info { color: var(--wb-text-muted, #667085); }
.pg-btn {
  width: 28px; height: 28px; border: 1px solid rgba(17,28,45,0.1); border-radius: 4px;
  background: transparent; cursor: pointer; font-size: 14px;
  display: inline-flex; align-items: center; justify-content: center;
}
.pg-btn:disabled { opacity: 0.3; cursor: not-allowed; }
.pg-current { font-weight: 600; min-width: 48px; text-align: center; }
.pg-size { height: 28px; padding: 0 8px; border: 1px solid rgba(17,28,45,0.1); border-radius: 4px; font-size: 12px; margin-left: auto; }

/* ── Graph View ── */
.stmt-graph-container { flex: 1; min-height: 0; }
.graph-header { margin-bottom: 12px; }
.graph-header h4 { font-size: 15px; font-weight: 800; margin: 0 0 4px; }
.graph-header .hint,
.trend-header .hint { margin: 0; font-size: 12px; color: var(--wb-text-muted, #667085); }
.cp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; }
.cp-card {
  background: var(--wb-content-surface, #fff); border-radius: 8px;
  padding: 12px 14px; cursor: pointer; transition: all 0.15s;
  border: 1px solid var(--wb-border-soft, rgba(196,197,217,0.15));
}
.cp-card:hover { border-color: rgba(15,76,129,0.3); box-shadow: 0 2px 8px rgba(15,76,129,0.06); }
.cp-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.cp-name { font-size: 13px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 200px; }
.cp-count { font-size: 11px; color: var(--wb-text-muted, #667085); white-space: nowrap; }
.cp-bars { display: flex; flex-direction: column; gap: 4px; }
.cp-bar-row { display: flex; align-items: center; gap: 6px; }
.cp-dir { font-size: 10px; font-weight: 600; width: 28px; text-align: right; }
.cp-bar-track { flex: 1; height: 8px; background: rgba(17,28,45,0.04); border-radius: 4px; overflow: hidden; }
.cp-bar-fill { height: 100%; border-radius: 4px; transition: width 0.3s ease; }
.cp-bar-fill.in { background: linear-gradient(90deg, #34c759, #30d158); }
.cp-bar-fill.out { background: linear-gradient(90deg, #ff9500, #ffb340); }
.cp-amt { font-size: 11px; font-weight: 600; font-family: monospace; white-space: nowrap; min-width: 80px; text-align: right; }
.cp-footer { margin-top: 6px; font-size: 10px; color: var(--wb-text-muted, #667085); }

/* ── Trend View ── */
.stmt-trend-container { flex: 1; min-height: 0; }
.trend-header { margin-bottom: 12px; }
.trend-header h4 { font-size: 15px; font-weight: 800; margin: 0; }
.trend-content { display: flex; flex-direction: column; gap: 16px; }
.trend-chart {
  display: flex; gap: 3px; align-items: flex-end; padding: 12px 16px;
  background: var(--wb-content-surface, #fff); border-radius: 8px;
  min-height: 160px; overflow-x: auto;
}
.trend-bar-group { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 24px; }
.trend-bars { display: flex; gap: 2px; align-items: flex-end; }
.trend-bar { width: 10px; border-radius: 2px 2px 0 0; transition: height 0.3s ease; }
.trend-bar.in { background: #34c759; }
.trend-bar.out { background: #ff9500; }
.trend-date { font-size: 9px; color: var(--wb-text-muted, #667085); white-space: nowrap; writing-mode: vertical-rl; text-orientation: mixed; }
.trend-legend { display: flex; gap: 16px; font-size: 11px; color: var(--wb-text-muted, #667085); }
.legend-item { display: flex; align-items: center; gap: 4px; }
.dot { width: 8px; height: 8px; border-radius: 50%; }
.dot.in { background: #34c759; }
.dot.out { background: #ff9500; }
.trend-summary { }
.trend-summary h5 { font-size: 13px; font-weight: 700; margin: 0 0 8px; }
.trend-table { width: 100%; border-collapse: collapse; background: var(--wb-content-surface, #fff); border-radius: 8px; overflow: hidden; }
.trend-table th { background: var(--wb-head-bg, #f2f4f7); padding: 8px 12px; font-size: 11px; font-weight: 700; text-align: left; color: var(--wb-text-muted, #667085); }
.trend-table td { padding: 8px 12px; font-size: 12px; border-bottom: 1px solid rgba(17,28,45,0.04); }

/* ── Empty + Loading ── */
.stmt-empty-state {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 36px 20px; color: var(--wb-text-muted, #667085); text-align: center;
  background: var(--wb-content-surface, #fff); border-radius: 8px; flex: 1;
}
.stmt-loading {
  display: flex; align-items: center; justify-content: center;
  padding: 60px; font-size: 14px; color: var(--wb-text-muted, #667085);
  background: var(--wb-content-surface, #fff); border-radius: 8px; flex: 1;
}

/* ── Modal Overlay ── */
.modal-overlay {
  position: fixed; inset: 0; background: rgba(17,28,45,0.4); z-index: 100;
  display: flex; align-items: center; justify-content: center;
}

/* ── Responsive ── */
@media (max-width: 1280px) {
  .cp-grid { grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
}
@media (max-width: 768px) {
  .filter-row { flex-direction: column; }
  .toolbar-right { width: 100%; }
  .edp-grid { grid-template-columns: 1fr; }
}
</style>
