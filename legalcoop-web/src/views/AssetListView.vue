<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { assetApi } from '../api/assets'
import { extractApiError } from '../composables/useApiError'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import type { AssetListItem, AssetDictNode, AssetStats } from '../api/assets'

const router = useRouter()
const route = useRoute()

// ── Data ──
const assets = ref<AssetListItem[]>([])
const total = ref(0)
const pageNo = ref(1)
const pageSize = ref(20)
const loading = ref(false)
const error = ref('')
const dictError = ref('')

// ── Dict tree ──
const dictTree = ref<AssetDictNode[]>([])
const level2Options = computed(() => {
  if (!filters.value.level1Code) return []
  const node = dictTree.value.find(d => d.code === filters.value.level1Code)
  return node?.children || []
})
const level3Options = computed(() => {
  if (!filters.value.level2Code) return []
  const n2 = level2Options.value.find(d => d.code === filters.value.level2Code)
  return n2?.children || []
})

// ── Filters ──
const filters = ref({
  level1Code: '', level2Code: '', level3Code: '',
  controlStatus: '', clueReliability: '', liquidityLevel: '',
  disposalPriority: '', execStatus: '',
  caseId: (route.query.caseId as string) || '',
  subjectId: '', keyword: '',
})

// ── Sorting ──
const sortKey = ref<string>('updatedAt')
const sortDir = ref<'asc' | 'desc'>('desc')

function toggleSort(key: string) {
  if (sortKey.value === key) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortKey.value = key
    sortDir.value = 'desc'
  }
}

const sortedAssets = computed(() => {
  const arr = [...assets.value]
  const k = sortKey.value
  const dir = sortDir.value === 'asc' ? 1 : -1
  arr.sort((a, b) => {
    let va: any = (a as any)[k]
    let vb: any = (b as any)[k]
    if (k === 'estimatedValue') { va = Number(va) || 0; vb = Number(vb) || 0 }
    if (va == null) return 1 * dir
    if (vb == null) return -1 * dir
    if (typeof va === 'string') return va.localeCompare(vb, 'zh-CN') * dir
    return (va - vb) * dir
  })
  return arr
})

// ── Batch selection ──
const selectedIds = ref<string[]>([])
const allSelected = computed(() => sortedAssets.value.length > 0 && sortedAssets.value.every(a => selectedIds.value.includes(a.id)))
function toggleSelectAll() {
  if (allSelected.value) { selectedIds.value = [] }
  else { selectedIds.value = sortedAssets.value.map(a => a.id) }
}
function toggleSelect(id: string) {
  if (selectedIds.value.includes(id)) { selectedIds.value = selectedIds.value.filter(x => x !== id) }
  else { selectedIds.value = [...selectedIds.value, id] }
}

// ── Stats ──
const stats = ref<AssetStats | null>(null)

// ── Labels ──
const controlLabels: Record<string, string> = {
  FROZEN_BY_COURT: '法院冻结', THIRD_PARTY: '第三方持有', DEBTOR_POSSESS: '被执行人占有',
  DISCOVERED: '已发现', LOCATED: '已定位', CONTROLLED: '已控制',
  FROZEN: '已冻结', SEALED: '已查封', SEIZED: '已查封', DEDUCTED: '已扣划',
  CONFIRMED: '已确认', LOST: '已灭失', UNFROZEN: '已解冻', RELEASED: '已解封', UNKNOWN: '未知',
}
const reliabilityLabels: Record<string, string> = {
  INITIAL: '初步线索', VERIFIED: '已核实', EVIDENCE_CHAIN: '已形成证据链', INVALID: '无效',
}
const liquidityLabels: Record<string, string> = {
  HIGH: '高', MEDIUM: '中', LOW: '低', ILLIQUID: '不可变现', UNKNOWN: '未知',
}
const priorityLabels: Record<string, string> = {
  URGENT: '紧急', HIGH: '高', NORMAL: '常规', LOW: '低',
}
const execStatusLabels: Record<string, string> = {
  PENDING: '待处理', FROZEN: '已冻结', AUCTION: '拍卖中', DISPOSED: '已处置', RETURNED: '已回收',
}

function labelOf(map: Record<string, string>, code: string | null): string {
  if (!code) return '—'
  return map[code] || '未标注'
}

function fmtAmount(val: string | number | null): string {
  if (!val) return '—'
  const n = typeof val === 'string' ? parseFloat(val) : val
  if (isNaN(n)) return '—'
  if (n >= 1e8) return '¥' + (n / 1e8).toFixed(1) + '亿'
  if (n >= 1e4) return '¥' + n.toLocaleString('zh-CN', { maximumFractionDigits: 0 })
  return '¥' + n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

function fmtDate(dt: string | null): string {
  if (!dt) return '—'
  return dt.substring(0, 10)
}

// ── Fetch ──
async function fetchAll() {
  loading.value = true; error.value = ''; selectedIds.value = []
  try {
    const f = filters.value
    const page = await assetApi.listAssets({
      pageNo: pageNo.value, pageSize: pageSize.value,
      level1Code: f.level1Code || undefined, level2Code: f.level2Code || undefined,
      level3Code: f.level3Code || undefined, controlStatus: f.controlStatus || undefined,
      clueReliability: f.clueReliability || undefined, liquidityLevel: f.liquidityLevel || undefined,
      disposalPriority: f.disposalPriority || undefined, execStatus: f.execStatus || undefined,
      caseId: f.caseId || undefined,
      subjectId: f.subjectId || undefined, keyword: f.keyword || undefined,
    })
    assets.value = page.items
    total.value = page.total
    stats.value = await assetApi.getStats({ caseId: f.caseId || undefined, subjectId: f.subjectId || undefined })
  } catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

async function loadDicts() {
  try {
    dictTree.value = await assetApi.getDictTree()
    dictError.value = ''
  } catch (e: unknown) {
    dictTree.value = []
    dictError.value = extractApiError(e).message
  }
}

function handleSearch() { pageNo.value = 1; fetchAll() }
function resetFilters() {
  filters.value = { level1Code: '', level2Code: '', level3Code: '', controlStatus: '',
    clueReliability: '', liquidityLevel: '', disposalPriority: '', execStatus: '',
    caseId: '', subjectId: '', keyword: '' }
  handleSearch()
}

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))

const activeLevel1Name = computed(() => {
  if (!filters.value.level1Code) return '全部分类'
  return dictTree.value.find(item => item.code === filters.value.level1Code)?.name || filters.value.level1Code
})

const assetFilterSummary = computed(() => {
  const parts: string[] = []
  if (filters.value.level1Code) parts.push(`分类：${activeLevel1Name.value}`)
  if (filters.value.controlStatus) parts.push(`控制：${labelOf(controlLabels, filters.value.controlStatus)}`)
  if (filters.value.clueReliability) parts.push(`可信度：${labelOf(reliabilityLabels, filters.value.clueReliability)}`)
  if (filters.value.execStatus) parts.push(`执行：${execStatusLabels[filters.value.execStatus] || filters.value.execStatus}`)
  if (filters.value.keyword.trim()) parts.push(`检索：${filters.value.keyword.trim()}`)
  return parts.join(' / ') || '当前按全部财产口径展示'
})

const hasActiveFilters = computed(() => Object.values(filters.value).some(value => String(value || '').trim().length > 0))

// Level cascade reset
watch(() => filters.value.level1Code, () => { filters.value.level2Code = ''; filters.value.level3Code = '' })
watch(() => filters.value.level2Code, () => { filters.value.level3Code = '' })

function exportAssetsCsv() {
  const rows = sortedAssets.value
  if (!rows.length) return
  const headers = ['名称', '一级分类', '二级分类', '控制状态', '执行状态', '可信度', '变现', '优先级', '估值', '更新']
  const csv = [
    headers.join(','),
    ...rows.map(a => [
      `"${(a.assetName || '').replace(/"/g, '""')}"`,
      a.level1Name || a.level1Code,
      a.level2Name || a.level2Code || '',
      labelOf(controlLabels, a.controlStatus),
      execStatusLabels[a.execStatus || ''] || a.execStatus || '',
      labelOf(reliabilityLabels, a.clueReliability),
      labelOf(liquidityLabels, a.liquidityLevel),
      labelOf(priorityLabels, a.disposalPriority),
      a.estimatedValue || '',
      a.updatedAt?.substring(0, 10) || '',
    ].join(',')),
  ].join('\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = `财产台账_${new Date().toISOString().slice(0, 10)}.csv`
  a.click(); URL.revokeObjectURL(url)
}

async function batchDelete() {
  if (!selectedIds.value.length) return
  if (!confirm(`确认删除已选 ${selectedIds.value.length} 条财产？此操作不可逆。`)) return
  try {
    for (const id of selectedIds.value) { await assetApi.remove(id) }
    selectedIds.value = []
    await fetchAll()
  } catch (e: unknown) { error.value = extractApiError(e).message }
}

onMounted(() => { loadDicts(); fetchAll() })

// ── KPI computed ──
const kpi = computed(() => {
  if (!stats.value) return null
  const totalCount = stats.value.byCategory.reduce((s, c) => s + c.count, 0)
  const totalAmount = stats.value.byCategoryAmount.reduce((s, c) => s + parseFloat(c.totalAmount || '0'), 0)
  const controlled = stats.value.byControlStatus.filter(s => ['FROZEN', 'SEALED', 'SEIZED', 'DEDUCTED', 'CONTROLLED', 'FROZEN_BY_COURT'].includes(s.label)).reduce((s, x) => s + x.count, 0)
  const highPriority = stats.value.byDisposalPriority.filter(s => ['URGENT', 'HIGH'].includes(s.label)).reduce((s, x) => s + x.count, 0)
  const evidenced = stats.value.byClueReliability.filter(s => s.label === 'EVIDENCE_CHAIN').reduce((s, x) => s + x.count, 0)
  return { totalCount, totalAmount, controlled, highPriority, evidenced }
})

const assetDashboardMetrics = computed(() => {
  if (!kpi.value) return []
  return [
    {
      key: 'total',
      label: '财产总数',
      value: String(kpi.value.totalCount),
      note: `${activeLevel1Name.value}口径下的财产总量`,
    },
    {
      key: 'current',
      label: '当前结果',
      value: String(total.value),
      note: `${assetFilterSummary.value} · 第 ${pageNo.value} / ${totalPages.value} 页`,
      tone: total.value > 0 ? 'info' : undefined,
    },
    {
      key: 'amount',
      label: '估值总额',
      value: fmtAmount(kpi.value.totalAmount),
      note: '按当前统计口径累计估值',
    },
    {
      key: 'controlled',
      label: '已控制',
      value: String(kpi.value.controlled),
      note: '冻结、查封、扣划中的财产',
      tone: kpi.value.controlled > 0 ? 'success' : undefined,
    },
    {
      key: 'priority',
      label: '高优先级',
      value: String(kpi.value.highPriority),
      note: '紧急与高优先级处置事项',
      tone: kpi.value.highPriority > 0 ? 'warning' : undefined,
    },
    {
      key: 'evidenced',
      label: '证据成链',
      value: String(kpi.value.evidenced),
      note: '已形成证据链的财产记录',
      tone: kpi.value.evidenced > 0 ? 'success' : undefined,
    },
  ]
})
</script>

<template>
  <div class="asset-workbench theme-ops-density theme-workbench-ledger">
    <!-- Header -->
    <header class="wb-header">
      <div class="wb-header-left">
        <h1>财产台账</h1>
        <span class="wb-total">共 {{ total }} 项</span>
      </div>
      <div class="wb-header-right">
        <WorkbenchActionButton class="header-action" variant="secondary" size="sm" :disabled="!sortedAssets.length" @click="exportAssetsCsv">导出台账</WorkbenchActionButton>
        <WorkbenchActionButton class="header-action" size="sm" @click="router.push({ name: 'asset-create' })">录入财产</WorkbenchActionButton>
      </div>
    </header>

    <!-- KPI Dashboard -->
    <WorkbenchDashboardStrip v-if="assetDashboardMetrics.length" class="asset-dashboard" :metrics="assetDashboardMetrics" />

    <section class="asset-control-panel wb-print-surface">
      <div class="asset-control-head">
        <div>
          <h2>台账筛选</h2>
          <p>按分类、控制状态、证据链与处置优先级连续查看财产台账。</p>
        </div>
        <div class="asset-control-meta">
          <span>当前页 {{ sortedAssets.length }} 项</span>
          <span>共 {{ total }} 项</span>
        </div>
      </div>

      <!-- Category Stats Bar -->
      <div class="cat-bar" v-if="stats && stats.byCategoryAmount.length">
        <div v-for="cat in stats.byCategoryAmount" :key="cat.code" class="cat-chip"
             :class="{ active: filters.level1Code === cat.code }"
             @click="filters.level1Code = filters.level1Code === cat.code ? '' : cat.code; handleSearch()">
          <span class="cat-name">{{ cat.name }}</span>
          <span class="cat-count">{{ cat.count }}</span>
          <span class="cat-amount">{{ fmtAmount(cat.totalAmount) }}</span>
        </div>
      </div>

      <!-- Filter Panel -->
      <div class="filter-panel">
        <div class="filter-row">
          <div class="filter-group">
            <label>分类</label>
            <select v-model="filters.level1Code" @change="handleSearch()" :disabled="!!dictError">
              <option value="">全部一级</option>
              <option v-for="d in dictTree" :key="d.code" :value="d.code">{{ d.name }}</option>
            </select>
            <select v-model="filters.level2Code" @change="handleSearch()" v-if="level2Options.length" :disabled="!!dictError">
              <option value="">全部二级</option>
              <option v-for="d in level2Options" :key="d.code" :value="d.code">{{ d.name }}</option>
            </select>
            <select v-model="filters.level3Code" @change="handleSearch()" v-if="level3Options.length" :disabled="!!dictError">
              <option value="">全部三级</option>
              <option v-for="d in level3Options" :key="d.code" :value="d.code">{{ d.name }}</option>
            </select>
          </div>
          <div class="filter-group">
            <label>控制状态</label>
            <select v-model="filters.controlStatus" @change="handleSearch()">
              <option value="">全部</option>
              <option v-for="(lbl, code) in controlLabels" :key="code" :value="code">{{ lbl }}</option>
            </select>
          </div>
          <div class="filter-group">
            <label>可信度</label>
            <select v-model="filters.clueReliability" @change="handleSearch()">
              <option value="">全部</option>
              <option v-for="(lbl, code) in reliabilityLabels" :key="code" :value="code">{{ lbl }}</option>
            </select>
          </div>
          <div class="filter-group">
            <label>变现能力</label>
            <select v-model="filters.liquidityLevel" @change="handleSearch()">
              <option value="">全部</option>
              <option v-for="(lbl, code) in liquidityLabels" :key="code" :value="code">{{ lbl }}</option>
            </select>
          </div>
          <div class="filter-group">
            <label>优先级</label>
            <select v-model="filters.disposalPriority" @change="handleSearch()">
              <option value="">全部</option>
              <option v-for="(lbl, code) in priorityLabels" :key="code" :value="code">{{ lbl }}</option>
            </select>
          </div>
          <div class="filter-group">
            <label>执行状态</label>
            <select v-model="filters.execStatus" @change="handleSearch()">
              <option value="">全部</option>
              <option v-for="(lbl, code) in execStatusLabels" :key="code" :value="code">{{ lbl }}</option>
            </select>
          </div>
        </div>

        <div class="filter-row filter-row-actions">
          <div class="search-box">
            <span class="search-icon">🔍</span>
            <input v-model="filters.keyword" placeholder="搜索财产名称 / 持有人 / 平台..." @keyup.enter="handleSearch" />
          </div>
          <WorkbenchActionButton variant="secondary" size="sm" @click="handleSearch">搜索</WorkbenchActionButton>
          <WorkbenchActionButton variant="text" size="sm" :disabled="!hasActiveFilters" @click="resetFilters">重置</WorkbenchActionButton>
        </div>
      </div>
    </section>

    <!-- Error -->
    <div v-if="dictError || error" class="err-banner">{{ dictError || error }}</div>

    <!-- Loading -->
    <div v-if="loading" class="loading-box"><div class="spinner"></div><span>加载中...</span></div>

    <!-- Batch Action Bar -->
    <div v-if="selectedIds.length" class="batch-bar">
      <span class="batch-info">已选 {{ selectedIds.length }} 项</span>
      <WorkbenchActionButton variant="danger" size="sm" @click="batchDelete">批量删除</WorkbenchActionButton>
      <WorkbenchActionButton variant="secondary" size="sm" @click="selectedIds = []">取消选择</WorkbenchActionButton>
    </div>

    <!-- Table -->
    <div v-else-if="sortedAssets.length > 0 || loading" class="table-wrap wb-print-surface">
      <div v-if="loading" class="loading-box"><div class="spinner"></div><span>加载中...</span></div>
      <table v-else class="asset-tbl">
        <thead>
          <tr>
            <th class="col-check"><input type="checkbox" :checked="allSelected" @change="toggleSelectAll()" /></th>
            <th class="sortable" @click="toggleSort('assetName')">
              财产名称 <span class="sort-arrow">{{ sortKey === 'assetName' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅' }}</span>
            </th>
            <th>分类</th>
            <th class="sortable" @click="toggleSort('controlStatus')">
              控制状态 <span class="sort-arrow">{{ sortKey === 'controlStatus' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅' }}</span>
            </th>
            <th class="sortable" @click="toggleSort('execStatus')">
              执行状态 <span class="sort-arrow">{{ sortKey === 'execStatus' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅' }}</span>
            </th>
            <th>可信度</th>
            <th>变现能力</th>
            <th class="sortable" @click="toggleSort('disposalPriority')">
              优先级 <span class="sort-arrow">{{ sortKey === 'disposalPriority' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅' }}</span>
            </th>
            <th class="col-amount sortable" @click="toggleSort('estimatedValue')">
              估值 <span class="sort-arrow">{{ sortKey === 'estimatedValue' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅' }}</span>
            </th>
            <th class="sortable" @click="toggleSort('updatedAt')">
              更新日期 <span class="sort-arrow">{{ sortKey === 'updatedAt' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅' }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in sortedAssets" :key="a.id" class="asset-row"
              :class="{ 'row-selected': selectedIds.includes(a.id) }">
            <td class="col-check" @click.stop>
              <input type="checkbox" :checked="selectedIds.includes(a.id)" @change="toggleSelect(a.id)" />
            </td>
            <td class="cell-name" @click="router.push({ name: 'asset-detail', params: { assetId: a.id } })">
              <div class="name-line">{{ a.assetName }}</div>
            </td>
            <td @click="router.push({ name: 'asset-detail', params: { assetId: a.id } })">
              <span class="cat-tag">{{ a.level1Name }}</span>
              <span class="cat-sub" v-if="a.level2Name"> / {{ a.level2Name }}</span>
            </td>
            <td @click="router.push({ name: 'asset-detail', params: { assetId: a.id } })">
              <span :class="['status-tag', `cs-${a.controlStatus}`]">{{ labelOf(controlLabels, a.controlStatus) }}</span>
            </td>
            <td @click="router.push({ name: 'asset-detail', params: { assetId: a.id } })">
              <span v-if="a.execStatus" :class="['status-tag', `es-${a.execStatus}`]">{{ execStatusLabels[a.execStatus] || a.execStatus }}</span>
              <span v-else class="status-tag es-none">—</span>
            </td>
            <td @click="router.push({ name: 'asset-detail', params: { assetId: a.id } })">
              <span :class="['status-tag', `cr-${a.clueReliability}`]">{{ labelOf(reliabilityLabels, a.clueReliability) }}</span>
            </td>
            <td @click="router.push({ name: 'asset-detail', params: { assetId: a.id } })">
              <span :class="['status-tag', `ll-${a.liquidityLevel}`]">{{ labelOf(liquidityLabels, a.liquidityLevel) }}</span>
            </td>
            <td @click="router.push({ name: 'asset-detail', params: { assetId: a.id } })">
              <span :class="['status-tag', `dp-${a.disposalPriority}`]">{{ labelOf(priorityLabels, a.disposalPriority) }}</span>
            </td>
            <td class="cell-amount" @click="router.push({ name: 'asset-detail', params: { assetId: a.id } })">{{ fmtAmount(a.estimatedValue) }}</td>
            <td class="cell-time" @click="router.push({ name: 'asset-detail', params: { assetId: a.id } })">{{ fmtDate(a.updatedAt) }}</td>
          </tr>
        </tbody>
      </table>

      <!-- Pagination -->
      <div class="pager" v-if="total > pageSize">
        <WorkbenchActionButton variant="secondary" size="sm" :disabled="pageNo <= 1" @click="pageNo--; fetchAll()">上一页</WorkbenchActionButton>
        <span class="pager-info">{{ pageNo }} / {{ Math.ceil(total / pageSize) }}</span>
        <WorkbenchActionButton variant="secondary" size="sm" :disabled="pageNo >= Math.ceil(total / pageSize)" @click="pageNo++; fetchAll()">下一页</WorkbenchActionButton>
      </div>
    </div>

    <!-- Empty -->
    <div v-else class="empty-box wb-print-surface">
      <span class="empty-icon">📦</span>
      <p>当前筛选条件下暂无财产台账记录</p>
      <WorkbenchActionButton size="sm" @click="router.push({ name: 'asset-create' })">录入第一条财产线索</WorkbenchActionButton>
    </div>
  </div>
</template>

<style scoped>
.asset-workbench { font-family: 'PingFang SC', 'Manrope', sans-serif; color: var(--wb-text-body, #344054); }

/* Header */
.wb-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; padding: 18px 20px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(249,250,251,.98)); box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.wb-header-left { display: flex; align-items: center; gap: 10px; }
.wb-header h1 { font-size: 24px; font-weight: 700; margin: 0; color: var(--wb-text-strong, #101828); }
.wb-total { font-size: 12px; color: var(--wb-text-muted, #667085); background: var(--wb-head-bg, #f2f4f7); padding: 2px 10px; border-radius: 999px; }
.wb-header-right { display: flex; align-items: center; gap: 8px; }
.header-action { min-width: 88px; }

.asset-dashboard { margin-bottom: 16px; }

.asset-control-panel { margin-bottom: 16px; padding: 16px 18px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; background: var(--wb-content-surface, #fff); box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.asset-control-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 14px; }
.asset-control-head h2 { margin: 0; font-size: 16px; color: var(--wb-text-strong, #101828); }
.asset-control-head p { margin: 6px 0 0; font-size: 13px; color: var(--wb-text-muted, #667085); }
.asset-control-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; color: var(--wb-text-muted, #667085); }

/* Category bar */
.cat-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.cat-chip {
  display: flex; align-items: center; gap: 6px; padding: 6px 14px;
  background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 999px; cursor: pointer; font-size: 12px; transition: all 0.15s;
}
.cat-chip:hover, .cat-chip.active { background: var(--wb-row-hover, #f9fafb); border-color: rgba(15, 76, 129, 0.36); }
.cat-name { font-weight: 600; }
.cat-count { background: var(--wb-primary-soft, rgba(15, 76, 129, 0.08)); padding: 1px 6px; border-radius: 999px; font-size: 11px; color: var(--wb-primary, #0f4c81); }
.cat-amount { color: var(--wb-text-muted, #667085); font-size: 11px; }

/* Filter panel */
.filter-panel { display: flex; flex-direction: column; gap: 8px; }
.filter-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; }
.filter-row-actions { align-items: center; }
.filter-group { display: flex; flex-direction: column; gap: 3px; }
.filter-group label { font-size: 11px; color: var(--wb-text-muted, #667085); }
.filter-group select {
  background: var(--wb-content-surface, #fff); color: var(--wb-text-body, #344054); border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 8px; padding: 7px 10px; font-size: 12px; min-width: 112px; min-height: 34px;
}
.search-box { display: flex; align-items: center; gap: 0; background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; overflow: hidden; flex: 1; min-height: 36px; }
.search-icon { padding: 0 4px 0 12px; font-size: 14px; opacity: 0.5; }
.search-box input { flex: 1; background: transparent; border: none; padding: 8px; color: var(--wb-text-body, #344054); font-size: 13px; outline: none; }

/* Error / Loading / Empty */
.err-banner { background: var(--wb-danger-soft, rgba(222, 53, 11, 0.1)); color: var(--wb-danger, #de350b); padding: 10px 16px; border-radius: 8px; margin-bottom: 12px; font-size: 14px; border: 1px solid rgba(222, 53, 11, 0.12); }
.loading-box { text-align: center; padding: 50px; color: var(--wb-text-muted, #667085); display: flex; flex-direction: column; align-items: center; gap: 10px; }
.spinner { width: 28px; height: 28px; border: 3px solid var(--wb-border, #e4e7ec); border-top-color: var(--wb-primary, #0f4c81); border-radius: 50%; animation: spin 0.7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.empty-box { text-align: center; padding: 60px 20px; color: var(--wb-text-muted, #667085); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; background: var(--wb-content-surface, #fff); }
.empty-icon { font-size: 48px; display: block; margin-bottom: 12px; }

/* Table */
.table-wrap { overflow-x: auto; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; background: var(--wb-content-surface, #fff); }
.asset-tbl { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; }
.asset-tbl th {
  padding: 8px 12px; font-weight: 600; font-size: 11px; color: var(--wb-text-muted, #667085);
  border-bottom: 1px solid var(--wb-border, #e4e7ec); white-space: nowrap;
  background: var(--wb-head-bg, #f2f4f7);
}
.asset-tbl td { padding: 8px 12px; border-bottom: 1px solid var(--wb-border, #e4e7ec); vertical-align: middle; }
.asset-row { cursor: pointer; transition: background 0.12s; }
.asset-row:hover { background: var(--wb-row-hover, #f9fafb); }
.cell-name { min-width: 160px; }
.name-line { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 220px; }
.cat-tag { font-size: 11px; font-weight: 600; color: var(--wb-primary, #0f4c81); }
.cat-sub { font-size: 11px; color: var(--wb-text-muted, #667085); }
.col-amount { text-align: right; }
.cell-amount { font-family: 'Manrope', 'JetBrains Mono', monospace; font-size: 12px; text-align: right; white-space: nowrap; color: var(--wb-primary, #0f4c81); }
.cell-time { font-size: 12px; color: var(--wb-text-muted, #667085); white-space: nowrap; }

/* Status tags */
.status-tag { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
.cs-FROZEN, .cs-SEIZED, .cs-DEDUCTED { background: var(--wb-primary-soft, rgba(15, 76, 129, 0.08)); color: var(--wb-primary, #0f4c81); }
.cs-DISCOVERED { background: rgba(15, 76, 129, 0.05); color: var(--wb-primary, #0f4c81); }
.cs-UNFROZEN, .cs-RELEASED { background: var(--wb-head-bg, #f2f4f7); color: var(--wb-text-muted, #667085); }
.cr-EVIDENCE_CHAIN { background: var(--wb-success-soft, rgba(0, 135, 90, 0.12)); color: var(--wb-success, #00875a); }
.cr-VERIFIED { background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); }
.cr-INITIAL { background: var(--wb-head-bg, #f2f4f7); color: var(--wb-text-muted, #667085); }
.cr-INVALID { background: var(--wb-danger-soft, rgba(222, 53, 11, 0.1)); color: var(--wb-danger, #de350b); border: 1px solid rgba(222, 53, 11, 0.12); }
.ll-HIGH { background: var(--wb-success-soft, rgba(0, 135, 90, 0.12)); color: var(--wb-success, #00875a); }
.ll-MEDIUM { background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); }
.ll-LOW { background: var(--wb-warning-soft, rgba(255, 140, 0, 0.12)); color: var(--wb-warning, #ff8c00); }
.dp-URGENT { background: var(--wb-danger-soft, rgba(222, 53, 11, 0.1)); color: var(--wb-danger, #de350b); }
.dp-HIGH { background: var(--wb-warning-soft, rgba(255, 140, 0, 0.12)); color: var(--wb-warning, #ff8c00); }
.dp-NORMAL { background: var(--wb-head-bg, #f2f4f7); color: var(--wb-text-muted, #667085); }
.dp-LOW { background: rgba(15, 76, 129, 0.05); color: var(--wb-primary, #0f4c81); }

/* Pagination */
.pager { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 12px 0; }
.pager-info { font-size: 13px; color: var(--wb-text-muted, #667085); }

/* Batch action bar */
.batch-bar {
  display: flex; align-items: center; gap: 10px; padding: 10px 16px; margin-bottom: 12px;
  background: var(--wb-head-bg, #f2f4f7); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px;
}
.batch-info { font-size: 13px; font-weight: 600; color: var(--wb-primary, #0f4c81); }

/* Sortable columns */
.sortable { cursor: pointer; user-select: none; }
.sortable:hover { color: var(--wb-primary, #0f4c81); }
.sort-arrow { font-size: 0.625rem; margin-left: 2px; opacity: 0.6; }

/* Checkbox column */
.col-check { width: 36px; text-align: center; }
.col-check input[type="checkbox"] { cursor: pointer; width: 14px; height: 14px; }
.row-selected { background: var(--wb-primary-soft, rgba(15, 76, 129, 0.08)); }

/* Exec status tags */
.es-FROZEN { background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); }
.es-AUCTION { background: rgba(245,158,11,0.12); color: #b45309; }
.es-DISPOSED { background: rgba(34,197,94,0.12); color: #15803d; }
.es-RETURNED { background: rgba(6,182,212,0.12); color: #0e7490; }
.es-PENDING { background: var(--wb-head-bg, #f2f4f7); color: var(--wb-text-muted, #667085); }
.es-none { color: var(--wb-text-muted, #667085); opacity: 0.5; }

@media (max-width: 900px) {
  .wb-header { flex-direction: column; align-items: flex-start; }
  .asset-control-head { flex-direction: column; align-items: flex-start; }
  .filter-row-actions { align-items: stretch; }
  .search-box { width: 100%; }
  .pager { flex-direction: column; }
}
</style>
