<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { assetApi, type CaseAssetLedgerItem } from '../../../api/assets'
import { caseApi } from '../../../api/cases'
import type { CaseDetailDTO, ClueListItemDTO } from '../../../types/cases'
import { usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import WorkbenchDataTable, { type WorkbenchTableColumn } from './WorkbenchDataTable.vue'
import WorkbenchInfoMatrix from './WorkbenchInfoMatrix.vue'
import WorkbenchSectionHint from './WorkbenchSectionHint.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import WorkbenchStatusBadge from './WorkbenchStatusBadge.vue'
import { dash, formatDate, formatMoney } from './workbenchShared'

const props = defineProps<{ caseId: string; detail: CaseDetailDTO | null }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

const loading = ref(false)
const assets = ref<CaseAssetLedgerItem[]>([])
const clues = ref<ClueListItemDTO[]>([])
const assetTotalAmount = ref(0)
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericCaseContext = computed(() => usesGenericCaseSemantics(presentationContext.value))

function execStatusLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = useGenericCaseContext.value ? {
    PENDING: '待梳理',
    FROZEN: '已控制',
    AUCTION: '推进中',
    DISPOSED: '已处理',
    RETURNED: '已收回',
  } : {
    PENDING: '待核查',
    FROZEN: '已冻结',
    AUCTION: '处置中',
    DISPOSED: '已处置',
    RETURNED: '已回款',
  }
  return labels[code] || dash(value)
}

function controlStatusLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    DISCOVERED: '已发现',
    LOCATED: '已定位',
    CONTROLLED: '已控制',
    FROZEN: '已冻结',
    SEALED: '已查封',
    CONFIRMED: '已确认',
  }
  return labels[code] || dash(value)
}

function clueTypeLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    BANK_ACCOUNT: '银行账户',
    ASSET_BANK_ACCOUNT: '银行账户',
    REAL_ESTATE: '不动产',
    ASSET_REAL_ESTATE: '不动产',
    VEHICLE: '车辆',
    ASSET_VEHICLE: '车辆',
    EQUITY: '股权',
    STOCK: '股权',
    RECEIVABLE: '应收账款',
    INSURANCE: '保险权益',
    HOUSING_FUND_SOCIAL_SECURITY_SALARY: '公积金社保工资',
  }
  return labels[code] || dash(value)
}

function clueStatusLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    INITIAL: '待核查',
    PENDING: '待核查',
    VERIFIED: '已核验',
    CONFIRMED: '已确认',
    REJECTED: '不成立',
    ARCHIVED: '已归档',
  }
  return labels[code] || dash(value)
}

const sectionTitle = computed(() => useGenericCaseContext.value ? '财产线索与初步核查' : '财产线索与查控结果')
const assetGroupTitle = computed(() => useGenericCaseContext.value ? '（一）已掌握财产信息' : '（一）已确认财产')
const clueGroupTitle = computed(() => useGenericCaseContext.value ? '（二）待核实线索' : '（二）财产线索')

const summaryRows = computed(() => [[
  { label: useGenericCaseContext.value ? '已掌握财产' : '已确认财产', value: `${assets.value.length} 项` },
  { label: useGenericCaseContext.value ? '财产金额口径' : '财产估值口径', value: formatMoney(assetTotalAmount.value) },
  { label: useGenericCaseContext.value ? '线索总数' : '财产线索', value: `${clues.value.length} 条` },
  { label: useGenericCaseContext.value ? '待核实线索' : '待核查线索', value: `${clues.value.filter((item) => ['INITIAL', 'PENDING'].includes(String(item.status || '').toUpperCase())).length} 条` },
]])

const assetRows = computed(() => assets.value.map((item) => ({
  id: item.id,
  assetName: dash(item.assetName),
  ownerSummary: dash(item.ownerSummary || item.holderName),
  category: dash(item.level2Name || item.level1Name),
  controlStatus: item.controlStatus,
  execStatus: item.execStatus,
  estimatedValue: formatMoney(item.estimatedValue),
  updatedAt: formatDate(item.updatedAt),
})))

const clueRows = computed(() => clues.value.map((item) => ({
  id: item.clueId,
  title: dash(item.title),
  clueType: clueTypeLabel(item.clueType),
  subjectName: dash(item.subjectName),
  status: item.status,
  amount: formatMoney(item.amount),
  discoveredAt: formatDate(item.discoveredAt),
})))

const hasAssetRows = computed(() => assetRows.value.length > 0)
const hasClueRows = computed(() => clueRows.value.length > 0)
const hasLedgerRows = computed(() => hasAssetRows.value || hasClueRows.value)

const assetColumns = computed<WorkbenchTableColumn[]>(() => [
  { key: 'assetName', label: '财产名称' },
  { key: 'ownerSummary', label: '权属人', width: '140px' },
  { key: 'category', label: '分类', width: '110px', align: 'center' },
  { key: 'controlStatus', label: useGenericCaseContext.value ? '核查 / 控制状态' : '查控状态', width: '110px', align: 'center' },
  { key: 'execStatus', label: useGenericCaseContext.value ? '推进状态' : '执行状态', width: '96px', align: 'center' },
  { key: 'estimatedValue', label: '估值', width: '130px', align: 'right' },
  { key: 'updatedAt', label: '更新日期', width: '110px', align: 'center' },
])

const clueColumns = computed<WorkbenchTableColumn[]>(() => [
  { key: 'title', label: useGenericCaseContext.value ? '线索事项' : '线索标题' },
  { key: 'clueType', label: '线索类型', width: '110px', align: 'center' },
  { key: 'subjectName', label: '关联主体', width: '140px' },
  { key: 'status', label: '状态', width: '96px', align: 'center' },
  { key: 'amount', label: '金额', width: '120px', align: 'right' },
  { key: 'discoveredAt', label: useGenericCaseContext.value ? '登记时间' : '发现时间', width: '110px', align: 'center' },
])

async function fetchSection() {
  loading.value = true
  const [assetResult, clueResult] = await Promise.allSettled([
    assetApi.listCaseLedger(props.caseId),
    caseApi.listClues(props.caseId),
  ])
  if (assetResult.status === 'fulfilled') {
    assets.value = assetResult.value.items || []
    assetTotalAmount.value = Number(assetResult.value.summary?.totalAmount || 0)
  } else {
    assets.value = []
    assetTotalAmount.value = 0
  }
  clues.value = clueResult.status === 'fulfilled' ? clueResult.value : []
  loading.value = false
}

watch(() => props.caseId, fetchSection)
onMounted(fetchSection)
</script>

<template>
  <WorkbenchSection id="wb-asset-clue" number-label="四、" :title="sectionTitle" icon="🔎" action-label="进入财产全景" @action="emit('navigate', 'property')">
    <WorkbenchInfoMatrix :rows="summaryRows" />
    <div v-if="loading || hasAssetRows" class="wba-group">
      <h3 class="wba-title">{{ assetGroupTitle }}</h3>
      <WorkbenchDataTable :columns="assetColumns" :rows="assetRows" :empty-text="loading ? '加载财产台账中…' : (useGenericCaseContext ? '暂无已掌握财产信息' : '暂无已确认财产')">
        <template #cell-controlStatus="{ row }">
          <WorkbenchStatusBadge :label="controlStatusLabel(row.controlStatus)" tone="info" />
        </template>
        <template #cell-execStatus="{ row }">
          <WorkbenchStatusBadge :label="execStatusLabel(row.execStatus)" :tone="row.execStatus === 'RETURNED' ? 'success' : row.execStatus === 'AUCTION' ? 'warning' : 'primary'" />
        </template>
      </WorkbenchDataTable>
    </div>
    <div v-if="loading || hasClueRows" class="wba-group">
      <h3 class="wba-title">{{ clueGroupTitle }}</h3>
      <WorkbenchDataTable :columns="clueColumns" :rows="clueRows" :empty-text="loading ? '加载线索中…' : (useGenericCaseContext ? '暂无待核实线索' : '暂无财产线索')">
        <template #cell-status="{ row }">
          <WorkbenchStatusBadge :label="clueStatusLabel(row.status)" :tone="row.status === 'CONFIRMED' ? 'success' : row.status === 'REJECTED' ? 'danger' : 'warning'" />
        </template>
      </WorkbenchDataTable>
    </div>
    <WorkbenchSectionHint v-if="!loading && !hasLedgerRows" :text="useGenericCaseContext ? '当前阶段尚未形成可跟进的财产线索或核查记录。' : '当前阶段尚未形成可跟进的财产线索与查控记录。'" />
  </WorkbenchSection>
</template>

<style scoped>
.wba-group + .wba-group {
  margin-top: 16px;
}

.wba-title {
  margin: 12px 0 8px;
  font-size: 14px;
  font-weight: 700;
  color: var(--wb-text-body, #344054);
}
</style>