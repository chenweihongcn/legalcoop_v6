<script setup lang="ts">
import { computed, inject, onMounted, ref, watch, type Ref } from 'vue'
import { extractApiError } from '../composables/useApiError'
import { assetApi, type AssetDictNode, type AvailableAssetClue, type CaseAssetCreateReq, type CaseAssetDetail, type CaseAssetLedgerItem } from '../api/assets'
import { fundApi } from '../api/funds'
import { graphApi } from '../api/graph'
import type { NodeDTO } from '../types/graph'

const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

const panoramaRefreshKpi = inject<() => void>('panoramaRefreshKpi', () => {})
const panoramaPendingHighlightClueId = inject<Ref<string | null> | null>('panoramaPendingHighlightClueId', null)
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const dictError = ref('')
const toastMsg = ref('')
const toastVisible = ref(false)
const items = ref<CaseAssetLedgerItem[]>([])
const summary = ref({ count: 0, totalAmount: 0, totalCurrency: 'CNY' })
const selected = ref<CaseAssetDetail | null>(null)
const subjects = ref<NodeDTO[]>([])
const availableClues = ref<AvailableAssetClue[]>([])
const filterStatus = ref('')
const filterType = ref('')
const keyword = ref('')
const showCreate = ref(false)
const showImport = ref(false)
const selectedClueIds = ref<string[]>([])

// ── Pagination ──
const ledgerPage = ref(1)
const ledgerPageSize = ref(30)

// ── Sort ──
const ledgerSortKey = ref<string>('execStatus')
const ledgerSortDir = ref<'asc' | 'desc'>('asc')

function toggleLedgerSort(key: string) {
  if (ledgerSortKey.value === key) { ledgerSortDir.value = ledgerSortDir.value === 'asc' ? 'desc' : 'asc' }
  else { ledgerSortKey.value = key; ledgerSortDir.value = 'asc' }
}

const sortedItems = computed(() => {
  const arr = [...items.value]
  const k = ledgerSortKey.value
  const dir = ledgerSortDir.value === 'asc' ? 1 : -1
  const execRank: Record<string, number> = { PENDING: 0, FROZEN: 1, AUCTION: 2, DISPOSED: 3, RETURNED: 4 }
  arr.sort((a, b) => {
    let va: any = (a as any)[k]
    let vb: any = (b as any)[k]
    if (k === 'execStatus') { va = execRank[va] ?? 5; vb = execRank[vb] ?? 5 }
    if (k === 'estimatedValue') { va = Number(va) || 0; vb = Number(vb) || 0 }
    if (va == null) return 1 * dir
    if (vb == null) return -1 * dir
    if (typeof va === 'string') return va.localeCompare(vb, 'zh-CN') * dir
    return (va - vb) * dir
  })
  return arr
})

const pagedItems = computed(() => {
  const start = (ledgerPage.value - 1) * ledgerPageSize.value
  return sortedItems.value.slice(start, start + ledgerPageSize.value)
})

const ledgerTotalPages = computed(() => Math.max(1, Math.ceil(sortedItems.value.length / ledgerPageSize.value)))
// ── Dict tree (3-level cascade) ──
const dictTree = ref<AssetDictNode[]>([])
const ASSET_TYPE_OPTIONS = computed(() => dictTree.value.map(d => ({ code: d.code, label: d.name })))
const level2Options = computed(() => {
  if (!createForm.value.level1Code) return []
  const node = dictTree.value.find(d => d.code === createForm.value.level1Code)
  return (node?.children || []).map(d => ({ code: d.code, label: d.name }))
})
const level3Options = computed(() => {
  if (!createForm.value.level2Code || !createForm.value.level1Code) return []
  const parent = dictTree.value.find(d => d.code === createForm.value.level1Code)
  const child = parent?.children?.find(d => d.code === createForm.value.level2Code)
  return (child?.children || []).map(d => ({ code: d.code, label: d.name }))
})
async function loadDicts() {
  try {
    dictTree.value = await assetApi.getDictTree()
    dictError.value = ''
  } catch (e: unknown) {
    dictTree.value = []
    dictError.value = extractApiError(e).message
  }
}

const EXEC_STATUS_OPTIONS = [
  { code: 'PENDING', label: '未处置' },
  { code: 'FROZEN', label: '已查封/冻结' },
  { code: 'AUCTION', label: '拍卖中' },
  { code: 'DISPOSED', label: '已变价' },
  { code: 'RETURNED', label: '已返还' },
]

// ── 权属/状态中文标签 ──
const OWNERSHIP_TYPE_LABELS: Record<string, string> = {
  OWN_REGISTERED: '登记所有',
  OWN_BENEFICIAL: '实际受益',
  OWN_JOINT: '共同共有',
  OWN_SPLIT: '按份共有',
  OWN_TRUST: '信托持有',
  OWN_NOMINEE: '代持',
  OWN_DISPUTED: '争议权属',
  OWN_PLEDGE: '质押',
  OWN_MORTGAGE: '抵押',
  OWN_LEASED: '租赁使用',
  OWN_CUSTODIAL: '托管',
}
const OWNERSHIP_STATUS_LABELS: Record<string, string> = {
  SOLE: '个人所有', JOINT: '共同共有', OWNED: '已确权', CONFIRMED: '已确认',
  DISPUTED: '权属争议', TRANSFERRED: '已转移', UNKNOWN: '未明确', PENDING: '待确认',
}
const CONTROL_STATUS_LABELS: Record<string, string> = {
  FROZEN_BY_COURT: '法院冻结', THIRD_PARTY: '第三方持有', DEBTOR_POSSESS: '被执行人占有',
  DISCOVERED: '已发现', LOCATED: '已定位', CONTROLLED: '已控制',
  FROZEN: '已冻结', SEALED: '已查封', CONFIRMED: '已确认', LOST: '已灭失', UNKNOWN: '未知',
}
const LIQUIDITY_LABELS: Record<string, string> = {
  HIGH: '高流动性', MEDIUM: '中等', LOW: '低流动性', ILLIQUID: '不可变现',
}

function ownershipTypeLabel(code: string): string {
  return OWNERSHIP_TYPE_LABELS[code] || code
}
function ownershipStatusLabel(code: string): string {
  return OWNERSHIP_STATUS_LABELS[code] || code
}
function controlStatusLabel(code: string): string {
  return CONTROL_STATUS_LABELS[code] || code
}
function liquidityLabel(code: string): string {
  return LIQUIDITY_LABELS[code] || code
}

const createForm = ref<CaseAssetCreateReq>({
  assetName: '',
  level1Code: '',
  level2Code: '',
  level3Code: '',
  subjectId: null,
  ownershipType: 'OWN_REGISTERED',
  sharePercentage: null,
  ownershipStatus: 'OWNED',
  controlStatus: 'DISCOVERED',
  clueReliability: 'INITIAL',
  liquidityLevel: 'MEDIUM',
  disposalPriority: 'NORMAL',
  estimatedValue: null,
  currency: 'CNY',
  dataSource: '',
  propertyDescription: '',
  rightsBasis: '',
  holderName: '',
  holderIdNo: '',
  relatedPlatformName: '',
  relatedAccountIdentifier: '',
  detail: {},
  execStatus: 'PENDING',
})

const filteredClues = computed(() => availableClues.value.filter(clue => !clue.imported))
const subjectOptions = computed(() => subjects.value.filter(node => ['PERSON', 'COMPANY'].includes(node.type)))

function statusLabel(code: string) {
  return EXEC_STATUS_OPTIONS.find(item => item.code === code)?.label ?? code
}

function assetTypeLabel(code: string | null, name: string | null = null) {
  return name || (ASSET_TYPE_OPTIONS.value.find(item => item.code === code)?.label ?? code ?? '未分类')
}

const AVAILABLE_CLUE_TYPE_LABELS: Record<string, string> = {
  ASSET_BANK_ACCOUNT: '银行账户',
  BANK_ACCOUNT: '银行账户',
  ASSET_REAL_ESTATE: '不动产',
  REAL_ESTATE: '不动产',
  ASSET_VEHICLE: '车辆',
  VEHICLE: '车辆',
  ASSET_EQUITY: '股权',
  EQUITY: '股权',
  STOCK: '股权',
  ASSET_RECEIVABLE: '应收账款',
  RECEIVABLE: '应收账款',
  ASSET_EQUIPMENT: '设备',
  EQUIPMENT: '设备',
  ASSET_INVENTORY: '存货',
  INVENTORY: '存货',
  ASSET_INTELLECTUAL_PROPERTY: '知识产权',
  INTELLECTUAL_PROPERTY: '知识产权',
  ASSET_INSURANCE: '保险权益',
  INSURANCE: '保险权益',
  INSURANCE_BENEFIT: '保险权益',
  ASSET_HOUSING_FUND_SOCIAL_SECURITY_SALARY: '公积金社保工资',
  HOUSING_FUND_SOCIAL_SECURITY_SALARY: '公积金社保工资',
  ASSET_OTHER: '其他财产',
  OTHER: '其他财产'
}

function availableClueSubline(clue: AvailableAssetClue): string {
  return clue.summary || clue.clueTypeName || AVAILABLE_CLUE_TYPE_LABELS[clue.clueType] || '标准线索'
}

function assetSourceSummary(asset: Pick<CaseAssetLedgerItem, 'sourceType' | 'dataSource'>): string {
  const base = asset.sourceType === 'FROM_CLUE' ? '线索导入' : '手动录入'
  const extra = (asset.dataSource || '').trim()
  if (!extra || extra === base) {
    return base
  }
  return `${base} · ${extra}`
}

function currencyAmount(item: { estimatedValue: string | null; currency: string | null }) {
  if (!item.estimatedValue) return '未估值'
  return `${item.currency ?? 'CNY'} ${Number(item.estimatedValue).toLocaleString('zh-CN')}`
}

function nextStatusList(status: CaseAssetLedgerItem['execStatus']) {
  switch (status) {
    case 'PENDING':
      return ['FROZEN', 'RETURNED'] as const
    case 'FROZEN':
      return ['AUCTION', 'RETURNED'] as const
    case 'AUCTION':
      return ['DISPOSED', 'RETURNED'] as const
    default:
      return [] as const
  }
}

function resetCreateForm() {
  createForm.value = {
    assetName: '',
    level1Code: '',
    level2Code: '',
    level3Code: '',
    subjectId: null,
    ownershipType: 'OWN_REGISTERED',
    sharePercentage: null,
    ownershipStatus: 'OWNED',
    controlStatus: 'DISCOVERED',
    clueReliability: 'INITIAL',
    liquidityLevel: 'MEDIUM',
    disposalPriority: 'NORMAL',
    estimatedValue: null,
    currency: 'CNY',
    dataSource: '',
    propertyDescription: '',
    rightsBasis: '',
    holderName: '',
    holderIdNo: '',
    relatedPlatformName: '',
    relatedAccountIdentifier: '',
    detail: {},
    execStatus: 'PENDING',
  }
}

function showToast(message: string) {
  toastMsg.value = message
  toastVisible.value = true
  window.setTimeout(() => {
    toastVisible.value = false
  }, 2600)
}

async function loadSubjects() {
  const data = await graphApi.getGraph(props.caseId)
  subjects.value = (data.nodes ?? []).filter(node => ['PERSON', 'COMPANY'].includes(node.type))
}

async function loadList() {
  loading.value = true
  error.value = ''
  try {
    const data = await assetApi.listCaseLedger(props.caseId, {
      execStatus: filterStatus.value || undefined,
      level1Code: filterType.value || undefined,
      keyword: keyword.value || undefined,
    })
    items.value = data.items
    summary.value = data.summary
    if (selected.value) {
      const latest = data.items.find(item => item.id === selected.value?.id)
      if (!latest) selected.value = null
    }
  } catch (e: unknown) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

async function loadAvailableClues() {
  try {
    availableClues.value = await assetApi.listAvailableClues(props.caseId)
    consumePendingImportClue()
  } catch (e: unknown) {
    availableClues.value = []
    if (panoramaPendingHighlightClueId) {
      panoramaPendingHighlightClueId.value = null
    }
    showToast(extractApiError(e).message)
  }
}

function consumePendingImportClue() {
  const pendingClueId = panoramaPendingHighlightClueId?.value
  if (!pendingClueId) return
  showImport.value = true
  const matched = filteredClues.value.find((clue) => clue.id === pendingClueId)
  selectedClueIds.value = matched ? [matched.id] : []
  panoramaPendingHighlightClueId.value = null
  if (matched) {
    showToast('已定位到对应线索，可直接导入财产台账')
    return
  }
  showToast('已切换到财产台账；当前线索暂不可导入或可能已导入')
}

watch(
  () => panoramaPendingHighlightClueId?.value,
  (pendingClueId) => {
    if (!pendingClueId || !availableClues.value.length) return
    consumePendingImportClue()
  }
)

async function selectItem(item: CaseAssetLedgerItem) {
  try {
    selected.value = await assetApi.getCaseAssetDetail(props.caseId, item.id)
  } catch (e: unknown) {
    showToast(extractApiError(e).message)
  }
}

async function submitCreate() {
  if (!dictTree.value.length) {
    showToast(dictError.value || 'PAC 财产目录加载失败，无法新增财产')
    return
  }
  if (!createForm.value.assetName?.trim()) {
    showToast('请填写财产名称')
    return
  }
  if (!createForm.value.level1Code) {
    showToast('请选择一级分类')
    return
  }
  if (!createForm.value.level2Code && level2Options.value.length > 0) {
    showToast('请选择二级分类')
    return
  }
  saving.value = true
  try {
    const created = await assetApi.createCaseAsset(props.caseId, createForm.value)
    showCreate.value = false
    resetCreateForm()
    await loadList()
    await loadSubjects()
    selected.value = created
    showToast('财产已添加到台账')
    panoramaRefreshKpi()
  } catch (e: unknown) {
    showToast(extractApiError(e).message)
  } finally {
    saving.value = false
  }
}

async function submitImport() {
  if (!selectedClueIds.value.length) {
    showToast('请先选择线索')
    return
  }
  saving.value = true
  try {
    await assetApi.importClues(props.caseId, selectedClueIds.value)
    selectedClueIds.value = []
    showImport.value = false
    await Promise.all([loadList(), loadAvailableClues(), loadSubjects()])
    showToast('线索已导入财产台账')
    panoramaRefreshKpi()
  } catch (e: unknown) {
    showToast(extractApiError(e).message)
  } finally {
    saving.value = false
  }
}

async function advanceStatus(item: CaseAssetLedgerItem, nextStatus: CaseAssetLedgerItem['execStatus']) {
  saving.value = true
  try {
    const updated = await assetApi.updateCaseAssetStatus(props.caseId, item.id, nextStatus)
    await loadList()
    if (selected.value?.id === item.id) selected.value = updated
    panoramaRefreshKpi()
    if (nextStatus === 'DISPOSED') {
      // Auto-create PENDING_CONFIRM fund transaction from asset disposal
      const amt = Number(item.estimatedValue) || 0
      if (amt > 0) {
        try {
          await fundApi.createFromAsset(props.caseId, {
            assetId: item.id,
            amount: amt,
            type: 'auction_proceed',
            assetName: item.assetName || item.id,
            note: `财产处置自动生成: ${item.assetName || item.id}`,
          })
          showToast('该财产已变价，已自动生成待确认回款记录')
        } catch {
          showToast('该财产已变价，自动生成回款失败，请手动录入')
        }
      } else {
        showToast('该财产已变价，请前往案款页录入回款')
      }
      window.setTimeout(() => emit('navigate', 'funds'), 400)
    } else {
      showToast(`状态已更新为${statusLabel(nextStatus)}`)
    }
  } catch (e: unknown) {
    showToast(extractApiError(e).message)
  } finally {
    saving.value = false
  }
}

function exportLedgerCsv() {
  const rows = sortedItems.value
  if (!rows.length) return
  const headers = ['财产名称', '类型', '估值', '权利人', '执行状态', '来源']
  const csv = [
    headers.join(','),
    ...rows.map(a => [
      `"${(a.assetName || '').replace(/"/g, '""')}"`,
      assetTypeLabel(a.level1Code, a.level1Name ?? null),
      a.estimatedValue || '',
      `"${(a.ownerSummary || '').replace(/"/g, '""')}"`,
      statusLabel(a.execStatus),
      a.sourceType === 'FROM_CLUE' ? '线索导入' : '手动录入',
    ].join(',')),
  ].join('\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
  const u = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = u; a.download = `财产台账_${props.caseId}_${new Date().toISOString().slice(0, 10)}.csv`
  a.click(); URL.revokeObjectURL(u)
}

onMounted(async () => {
  await Promise.all([loadDicts(), loadList(), loadSubjects(), loadAvailableClues()])
})
</script>

<template>
  <div class="asset-ledger-tab">
    <div class="asset-toolbar">
      <div class="asset-toolbar-left">
        <button class="btn btn-primary" @click="showCreate = true" :disabled="!dictTree.length">＋ 手动添加</button>
        <button class="btn" @click="showImport = true">从线索导入</button>
        <button class="btn" @click="exportLedgerCsv" :disabled="!items.length">📥 导出</button>
      </div>
      <div class="asset-toolbar-filters">
        <select v-model="filterType" @change="loadList" :disabled="!!dictError">
          <option value="">全部类型</option>
          <option v-for="item in ASSET_TYPE_OPTIONS" :key="item.code" :value="item.code">{{ item.label }}</option>
        </select>
        <select v-model="filterStatus" @change="loadList">
          <option value="">全部状态</option>
          <option v-for="item in EXEC_STATUS_OPTIONS" :key="item.code" :value="item.code">{{ item.label }}</option>
        </select>
        <input v-model.trim="keyword" type="text" placeholder="搜索财产名称/描述" @keyup.enter="loadList" />
      </div>
      <div class="asset-toolbar-summary">
        <span>{{ summary.count }} 条</span>
        <strong>汇总 {{ summary.totalCurrency }} {{ summary.totalAmount.toLocaleString('zh-CN') }}</strong>
      </div>
    </div>

    <div class="asset-layout">
      <div class="asset-list-panel">
        <div v-if="loading" class="state-block">加载中...</div>
        <div v-else-if="dictError || error" class="state-block state-error">{{ dictError || error }}</div>
        <div v-else-if="items.length === 0" class="state-block">暂无已确认财产</div>
        <table v-else class="asset-table">
          <thead>
            <tr>
              <th>类型</th>
              <th class="sortable-th" @click="toggleLedgerSort('assetName')">
                财产名称 <span class="s-arrow">{{ ledgerSortKey === 'assetName' ? (ledgerSortDir === 'asc' ? '▲' : '▼') : '⇅' }}</span>
              </th>
              <th>权利人/份额</th>
              <th class="sortable-th" @click="toggleLedgerSort('estimatedValue')">
                估值 <span class="s-arrow">{{ ledgerSortKey === 'estimatedValue' ? (ledgerSortDir === 'asc' ? '▲' : '▼') : '⇅' }}</span>
              </th>
              <th class="sortable-th" @click="toggleLedgerSort('execStatus')">
                状态 <span class="s-arrow">{{ ledgerSortKey === 'execStatus' ? (ledgerSortDir === 'asc' ? '▲' : '▼') : '⇅' }}</span>
              </th>
              <th>来源</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in pagedItems"
              :key="item.id"
              :class="{ active: selected?.id === item.id }"
              @click="selectItem(item)"
            >
                <td>{{ assetTypeLabel(item.level1Code, item.level1Name ?? null) }}</td>
              <td>
                <div class="asset-name">{{ item.assetName }}</div>
                <div v-if="item.propertyDescription" class="asset-subline">{{ item.propertyDescription }}</div>
              </td>
              <td>{{ item.ownerSummary || '未绑定' }}</td>
              <td>{{ currencyAmount(item) }}</td>
              <td><span :class="['status-pill', `status-${item.execStatus.toLowerCase()}`]">{{ statusLabel(item.execStatus) }}</span></td>
              <td>{{ item.sourceType === 'FROM_CLUE' ? '线索导入' : '手动录入' }}</td>
            </tr>
          </tbody>
        </table>
        <div class="ledger-pager" v-if="sortedItems.length > ledgerPageSize">
          <button :disabled="ledgerPage <= 1" @click="ledgerPage--">‹</button>
          <span class="pager-txt">{{ ledgerPage }} / {{ ledgerTotalPages }}</span>
          <button :disabled="ledgerPage >= ledgerTotalPages" @click="ledgerPage++">›</button>
          <select v-model.number="ledgerPageSize" @change="ledgerPage = 1" class="pager-size">
            <option :value="20">20条/页</option>
            <option :value="30">30条/页</option>
            <option :value="50">50条/页</option>
          </select>
        </div>
      </div>

      <aside class="asset-detail-panel" v-if="selected">
        <div class="detail-head">
          <div>
            <div class="detail-type">{{ assetTypeLabel(selected.level1Code, selected.level1Name ?? null) }}</div>
            <h3>{{ selected.assetName }}</h3>
          </div>
          <span :class="['status-pill', `status-${selected.execStatus.toLowerCase()}`]">{{ statusLabel(selected.execStatus) }}</span>
        </div>

        <div class="detail-section">
          <div class="detail-label">估值</div>
          <div>{{ currencyAmount(selected) }}</div>
        </div>
        <div class="detail-section">
          <div class="detail-label">来源</div>
          <div>{{ assetSourceSummary(selected) }}</div>
          <button v-if="selected.sourceClue" class="link-btn" @click="emit('navigate', 'clues')">来源线索：{{ selected.sourceClue.title || selected.sourceClue.id }}</button>
        </div>
        <div class="detail-section">
          <div class="detail-label">共有权利人</div>
          <div v-if="selected.owners.length" class="owner-list">
            <div v-for="owner in selected.owners" :key="`${selected.id}-${owner.subjectId}-${owner.ownershipType}`" class="owner-item">
              <span class="owner-name-link" @click="emit('navigate', 'graph')" title="在图谱中查看">{{ owner.subjectName || owner.subjectId || '未命名主体' }}</span>
              <span>{{ owner.sharePercentage != null ? `${owner.sharePercentage}%` : '份额未录入' }}</span>
              <span class="owner-type-badge">{{ ownershipTypeLabel(owner.ownershipType || 'OWN_REGISTERED') }}</span>
            </div>
          </div>
          <div v-else>暂无共有份额记录</div>
        </div>
        <div class="detail-section">
          <div class="detail-label">权属/执行</div>
          <div>权属状态：{{ ownershipStatusLabel(selected.ownershipStatus || '') || '未设置' }}</div>
          <div>控制状态：{{ controlStatusLabel(selected.controlStatus || '') || '未设置' }}</div>
          <div>流动性：{{ liquidityLabel(selected.liquidityLevel || '') || '未设置' }}</div>
        </div>
        <div class="detail-section" v-if="selected.propertyDescription || selected.rightsBasis">
          <div class="detail-label">补充信息</div>
          <div v-if="selected.propertyDescription">{{ selected.propertyDescription }}</div>
          <div v-if="selected.rightsBasis">权利基础：{{ selected.rightsBasis }}</div>
        </div>
        <div class="detail-section" v-if="nextStatusList(selected.execStatus).length">
          <div class="detail-label">状态推进</div>
          <div class="action-row">
            <button
              v-for="nextStatus in nextStatusList(selected.execStatus)"
              :key="nextStatus"
              class="btn"
              :disabled="saving"
              @click="advanceStatus(selected, nextStatus)"
            >
              标记为{{ statusLabel(nextStatus) }}
            </button>
          </div>
        </div>
      </aside>
    </div>

    <teleport to="body">
      <div v-if="showCreate" class="modal-mask" @click.self="showCreate = false">
        <div class="modal-card">
          <div class="modal-head">
            <h3>新增财产</h3>
            <button class="icon-btn" @click="showCreate = false">✕</button>
          </div>
          <div class="form-grid">
            <label>
              <span>财产名称</span>
              <input v-model.trim="createForm.assetName" type="text" placeholder="例如：浦东新区XX路XX号" />
            </label>
            <label>
              <span>一级分类</span>
              <select v-model="createForm.level1Code" @change="createForm.level2Code = ''; createForm.level3Code = ''">
                <option value="">请选择</option>
                <option v-for="item in ASSET_TYPE_OPTIONS" :key="item.code" :value="item.code">{{ item.label }}</option>
              </select>
            </label>
            <label v-if="level2Options.length">
              <span>二级分类</span>
              <select v-model="createForm.level2Code" @change="createForm.level3Code = ''">
                <option value="">请选择</option>
                <option v-for="item in level2Options" :key="item.code" :value="item.code">{{ item.label }}</option>
              </select>
            </label>
            <label v-if="level3Options.length">
              <span>三级分类</span>
              <select v-model="createForm.level3Code">
                <option value="">请选择</option>
                <option v-for="item in level3Options" :key="item.code" :value="item.code">{{ item.label }}</option>
              </select>
            </label>
            <label>
              <span>主要权利人</span>
              <select v-model="createForm.subjectId">
                <option :value="null">暂不绑定</option>
                <option v-for="subject in subjectOptions" :key="subject.id" :value="subject.id">{{ subject.label }}</option>
              </select>
            </label>
            <label>
              <span>份额 %</span>
              <input v-model.number="createForm.sharePercentage" type="number" min="0" max="100" step="0.01" placeholder="如 60" />
            </label>
            <label>
              <span>估值</span>
              <input v-model.number="createForm.estimatedValue" type="number" min="0" step="0.01" placeholder="金额" />
            </label>
            <label>
              <span>数据来源</span>
              <input v-model.trim="createForm.dataSource" type="text" placeholder="法院文书 / 当事人自报 / 调查所得" />
            </label>
            <label class="full-row">
              <span>描述</span>
              <textarea v-model.trim="createForm.propertyDescription" rows="3" placeholder="补充描述该财产的关键信息" />
            </label>
          </div>
          <div class="modal-actions">
            <button class="btn" @click="showCreate = false">取消</button>
            <button class="btn btn-primary" :disabled="saving || !dictTree.length" @click="submitCreate">保存</button>
          </div>
        </div>
      </div>
    </teleport>

    <teleport to="body">
      <div v-if="showImport" class="modal-mask" @click.self="showImport = false">
        <div class="modal-card modal-wide">
          <div class="modal-head">
            <h3>从线索导入</h3>
            <button class="icon-btn" @click="showImport = false">✕</button>
          </div>
          <div class="import-list">
            <div v-if="filteredClues.length === 0" class="state-block">暂无可导入线索</div>
            <label v-for="clue in filteredClues" :key="clue.id" class="import-item">
              <input v-model="selectedClueIds" type="checkbox" :value="clue.id" />
              <div class="import-body">
                <div class="import-title">{{ clue.title }}</div>
                <div class="asset-subline">{{ availableClueSubline(clue) }}</div>
                <div class="import-meta">
                  <span>{{ clue.linkedSubjectName || '未绑定主体' }}</span>
                  <span>{{ clue.amount ? `${clue.currency ?? 'CNY'} ${Number(clue.amount).toLocaleString('zh-CN')}` : '未录金额' }}</span>
                  <span>{{ clue.verificationStatus }}</span>
                </div>
              </div>
            </label>
          </div>
          <div class="modal-actions">
            <button class="btn" @click="showImport = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="submitImport">导入所选线索</button>
          </div>
        </div>
      </div>
    </teleport>

    <transition name="toast-fade">
      <div v-if="toastVisible" class="toast">{{ toastMsg }}</div>
    </transition>
  </div>
</template>

<style scoped>
.asset-ledger-tab {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #f5f7fb;
}

.asset-toolbar {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  background: #fff;
  border-bottom: 1px solid rgba(17, 28, 45, 0.08);
  flex-wrap: wrap;
}

.asset-toolbar-left,
.asset-toolbar-filters,
.asset-toolbar-summary,
.action-row,
.modal-actions,
.modal-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.asset-toolbar-filters input,
.asset-toolbar-filters select,
.form-grid input,
.form-grid select,
.form-grid textarea {
  border: 1px solid rgba(17, 28, 45, 0.14);
  border-radius: 8px;
  padding: 8px 10px;
  background: #fff;
  color: #172033;
}

.asset-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 0;
  flex: 1;
  min-height: 0;
}

.asset-list-panel {
  min-width: 0;
  overflow: auto;
}

.asset-detail-panel {
  border-left: 1px solid rgba(17, 28, 45, 0.08);
  background: #fff;
  padding: 16px;
  overflow: auto;
}

.asset-table {
  width: 100%;
  border-collapse: collapse;
  background: #fff;
}

.asset-table th,
.asset-table td {
  padding: 12px 14px;
  border-bottom: 1px solid rgba(17, 28, 45, 0.06);
  vertical-align: top;
  text-align: left;
  font-size: 13px;
}

.asset-table tbody tr {
  cursor: pointer;
}

.asset-table tbody tr.active,
.asset-table tbody tr:hover {
  background: #eef5ff;
}

.asset-name,
.import-title,
.detail-head h3 {
  font-weight: 700;
  color: #172033;
  margin: 0;
}

.asset-subline,
.import-meta,
.detail-label,
.detail-type,
.state-block {
  font-size: 12px;
  color: #66758c;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.status-pending { background: #edf1f5; color: #556274; }
.status-frozen { background: #e8f2ff; color: #1867c0; }
.status-auction { background: #fff1e6; color: #c96a12; }
.status-disposed { background: #e8f7ee; color: #16794d; }
.status-returned { background: #fdecef; color: #b33a50; }

.detail-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 12px;
  margin-top: 12px;
  border-top: 1px solid rgba(17, 28, 45, 0.08);
}

.owner-list,
.import-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.owner-item,
.import-item {
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #f6f8fc;
}
.owner-name-link {
  color: #0369a1;
  cursor: pointer;
  font-weight: 500;
  text-decoration: underline;
  text-decoration-style: dashed;
  text-underline-offset: 2px;
}
.owner-name-link:hover { color: #0e7490; }
.owner-type-badge {
  font-size: 0.75rem;
  color: #6b7280;
  background: #e5e7eb;
  padding: 1px 6px;
  border-radius: 4px;
}

.import-item {
  grid-template-columns: auto 1fr;
  align-items: start;
}

.import-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.form-grid label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: #526277;
}

.full-row {
  grid-column: 1 / -1;
}

.btn,
.link-btn,
.icon-btn {
  border: 1px solid rgba(17, 28, 45, 0.12);
  background: #fff;
  color: #172033;
  border-radius: 8px;
  padding: 8px 12px;
  cursor: pointer;
}

.btn-primary {
  background: #0d72ea;
  color: #fff;
  border-color: #0d72ea;
}

.link-btn {
  padding: 0;
  border: 0;
  color: #0d72ea;
  background: transparent;
  text-align: left;
}

.sortable-th { cursor: pointer; user-select: none; }
.sortable-th:hover { color: #0d72ea; }
.s-arrow { font-size: 10px; margin-left: 2px; opacity: 0.5; }
.ledger-pager { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: #fff; border-top: 1px solid rgba(17,28,45,0.06); }
.ledger-pager button { border: 1px solid rgba(17,28,45,0.12); background: #fff; border-radius: 6px; padding: 4px 10px; cursor: pointer; font-size: 13px; }
.ledger-pager button:disabled { opacity: 0.35; cursor: not-allowed; }
.pager-txt { font-size: 12px; color: #66758c; }
.pager-size { border: 1px solid rgba(17,28,45,0.14); border-radius: 6px; padding: 4px 8px; font-size: 12px; background: #fff; }

.icon-btn {
  padding: 4px 8px;
}

.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(6, 12, 24, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
}

.modal-card {
  width: 720px;
  max-width: calc(100vw - 32px);
  background: #fff;
  border-radius: 16px;
  padding: 18px;
  box-shadow: 0 18px 40px rgba(6, 12, 24, 0.18);
}

.modal-wide {
  width: 860px;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  background: rgba(17, 28, 45, 0.92);
  color: #fff;
  padding: 10px 16px;
  border-radius: 999px;
  z-index: 2100;
}

.toast-fade-enter-active,
.toast-fade-leave-active {
  transition: opacity 0.25s ease;
}

.toast-fade-enter-from,
.toast-fade-leave-to {
  opacity: 0;
}

@media (max-width: 1100px) {
  .asset-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .asset-detail-panel {
    border-left: 0;
    border-top: 1px solid rgba(17, 28, 45, 0.08);
  }
}

@media (max-width: 760px) {
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .asset-table th:nth-child(3),
  .asset-table td:nth-child(3),
  .asset-table th:nth-child(6),
  .asset-table td:nth-child(6) {
    display: none;
  }
}
</style>
