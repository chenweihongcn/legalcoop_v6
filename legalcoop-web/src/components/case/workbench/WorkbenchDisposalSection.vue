<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { assetApi, type CaseAssetLedgerItem } from '../../../api/assets'
import { executionMeasuresApi, type ExecutionMeasureItem } from '../../../api/executionMeasures'
import type { CaseDetailDTO } from '../../../types/cases'
import { usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import WorkbenchDataTable, { type WorkbenchTableColumn } from './WorkbenchDataTable.vue'
import WorkbenchInfoMatrix from './WorkbenchInfoMatrix.vue'
import WorkbenchSectionHint from './WorkbenchSectionHint.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import WorkbenchStatusBadge from './WorkbenchStatusBadge.vue'
import { dash, formatDate, formatMoney, measureStatusLabel, measureStatusTone } from './workbenchShared'

const props = defineProps<{ caseId: string; detail: CaseDetailDTO | null }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

const loading = ref(false)
const measures = ref<ExecutionMeasureItem[]>([])
const assets = ref<CaseAssetLedgerItem[]>([])
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericCaseContext = computed(() => usesGenericCaseSemantics(presentationContext.value))

const rows = computed(() => {
  const fromMeasures = measures.value
    .filter((item) => String(item.measureType || '').toUpperCase() === 'AUCTION')
    .map((item) => ({
      id: item.measureId,
      assetName: dash(item.targetDescription),
      method: useGenericCaseContext.value ? '处置推进' : '司法拍卖',
      status: item.status,
      keyDate: formatDate(item.executedAt || item.effectiveUntil || item.disposedAt),
      amount: formatMoney(item.amountActual || item.amountInvolved),
      recovery: formatMoney(item.amountRecovered),
      note: dash(item.resultNote),
    }))
  if (fromMeasures.length > 0) return fromMeasures
  return assets.value
    .filter((item) => ['AUCTION', 'DISPOSED', 'RETURNED'].includes(String(item.execStatus || '').toUpperCase()))
    .map((item) => ({
      id: item.id,
      assetName: dash(item.assetName),
      method: useGenericCaseContext.value ? '处置准备' : '财产处置',
      status: item.execStatus || 'PENDING',
      keyDate: formatDate(item.updatedAt),
      amount: formatMoney(item.estimatedValue),
      recovery: formatMoney(item.detail?.recoveredAmount),
      note: dash(item.propertyDescription || item.sourceNote),
    }))
})

const columns: WorkbenchTableColumn[] = [
  { key: 'assetName', label: '处置财产名称' },
  { key: 'method', label: '处置方式', width: '108px' },
  { key: 'status', label: '处置状态', width: '96px', align: 'center' },
  { key: 'keyDate', label: '关键时间', width: '116px', align: 'center' },
  { key: 'amount', label: '估值 / 处置金额', width: '136px', align: 'right' },
  { key: 'recovery', label: '已回收', width: '120px', align: 'right' },
  { key: 'note', label: '处置说明', width: '220px' },
]

const sectionTitle = computed(() => useGenericCaseContext.value ? '财产评估与处置准备' : '财产评估与处置进度')
const summaryRows = computed(() => [[
  { label: useGenericCaseContext.value ? '推进中准备' : '处置中', value: String(rows.value.filter((row) => ['APPLIED', 'APPROVED', 'EFFECTIVE', 'AUCTION'].includes(String(row.status).toUpperCase())).length) },
  { label: useGenericCaseContext.value ? '已形成结果' : '已完成处置', value: String(rows.value.filter((row) => ['DISPOSED', 'RETURNED', 'EXECUTED'].includes(String(row.status).toUpperCase())).length) },
  { label: useGenericCaseContext.value ? '预计 / 已确认金额' : '预计 / 实际金额', value: formatMoney(rows.value.reduce((sum, row) => sum + Number(String(row.amount).replace(/[^\d.-]/g, '') || 0), 0)) },
  { label: useGenericCaseContext.value ? '已收回金额' : '已回收金额', value: formatMoney(rows.value.reduce((sum, row) => sum + Number(String(row.recovery).replace(/[^\d.-]/g, '') || 0), 0)) },
]])

const hasRows = computed(() => rows.value.length > 0)

async function fetchSection() {
  loading.value = true
  const [measureResult, assetResult] = await Promise.allSettled([
    executionMeasuresApi.list(props.caseId, { page: 1, pageSize: 100 }),
    assetApi.listCaseLedger(props.caseId),
  ])
  measures.value = measureResult.status === 'fulfilled' ? measureResult.value.items : []
  assets.value = assetResult.status === 'fulfilled' ? assetResult.value.items : []
  loading.value = false
}

watch(() => props.caseId, fetchSection)
onMounted(fetchSection)
</script>

<template>
  <WorkbenchSection id="wb-disposal" number-label="六、" :title="sectionTitle" icon="🏷" action-label="进入财产台账" @action="emit('navigate', 'property')">
    <WorkbenchInfoMatrix :rows="summaryRows" />
    <div v-if="loading || hasRows" class="wbd-gap"></div>
    <WorkbenchDataTable v-if="loading || hasRows" :columns="columns" :rows="rows" :empty-text="loading ? '加载处置进度中…' : (useGenericCaseContext ? '暂无财产评估或处置准备记录' : '暂无财产评估与处置记录')">
      <template #cell-status="{ row }">
        <WorkbenchStatusBadge :label="measureStatusLabel(row.status)" :tone="measureStatusTone(row.status)" />
      </template>
    </WorkbenchDataTable>
    <WorkbenchSectionHint v-if="!loading && !hasRows" :text="useGenericCaseContext ? '当前阶段尚未形成财产评估、处置方案或结果记录。' : '当前阶段尚未形成财产评估或处置记录。'" />
  </WorkbenchSection>
</template>

<style scoped>
.wbd-gap {
  height: 12px;
}
</style>