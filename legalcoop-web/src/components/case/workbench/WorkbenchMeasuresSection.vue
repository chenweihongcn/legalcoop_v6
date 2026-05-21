<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { executionMeasuresApi, type ExecutionMeasureItem } from '../../../api/executionMeasures'
import type { CaseDetailDTO } from '../../../types/cases'
import { usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import WorkbenchDataTable, { type WorkbenchTableColumn } from './WorkbenchDataTable.vue'
import WorkbenchInfoMatrix from './WorkbenchInfoMatrix.vue'
import WorkbenchSectionHint from './WorkbenchSectionHint.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import WorkbenchStatusBadge from './WorkbenchStatusBadge.vue'
import { dash, formatDate, formatMoney, measureStatusLabel, measureStatusTone, measureTypeLabel } from './workbenchShared'

const props = defineProps<{ caseId: string; detail: CaseDetailDTO | null }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

const loading = ref(false)
const measures = ref<ExecutionMeasureItem[]>([])
const summary = ref({ totalCount: 0, expiringCount: 0, totalApplied: 0, totalActual: 0 })
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericCaseContext = computed(() => usesGenericCaseSemantics(presentationContext.value))

const CONTROL_TYPES = new Set(['FREEZE_BANK', 'FREEZE_PROPERTY', 'SEIZURE', 'DETENTION', 'GARNISHMENT', 'SEARCH'])

const rows = computed(() => measures.value
  .filter((item) => CONTROL_TYPES.has(String(item.measureType || '').toUpperCase()))
  .map((item) => ({
    id: item.measureId,
    measureType: measureTypeLabel(item.measureType),
    targetDescription: dash(item.targetDescription),
    status: item.status,
    rulingNo: dash(item.rulingNo),
    appliedAt: formatDate(item.appliedAt || item.executedAt),
    effectiveUntil: formatDate(item.effectiveUntil),
    amount: formatMoney(item.amountApplied || item.amountInvolved),
  })))

const sectionTitle = computed(() => useGenericCaseContext.value ? '财产保全与控制措施' : '查封冻结强制措施明细')
const columns = computed<WorkbenchTableColumn[]>(() => [
  { key: 'measureType', label: '措施类型', width: '120px' },
  { key: 'targetDescription', label: '对应财产 / 对象' },
  { key: 'status', label: '当前状态', width: '96px', align: 'center' },
  { key: 'rulingNo', label: useGenericCaseContext.value ? '文号 / 依据' : '裁定文号', width: '160px' },
  { key: 'appliedAt', label: useGenericCaseContext.value ? '申请 / 落地日期' : '申请 / 执行日期', width: '120px', align: 'center' },
  { key: 'effectiveUntil', label: '到期日期', width: '120px', align: 'center' },
  { key: 'amount', label: '涉及金额', width: '128px', align: 'right' },
])

const summaryRows = computed(() => [[
  { label: useGenericCaseContext.value ? '事项总数' : '措施总数', value: String(summary.value.totalCount) },
  { label: '30天内到期', value: String(summary.value.expiringCount) },
  { label: useGenericCaseContext.value ? '拟申请金额' : '申请金额汇总', value: formatMoney(summary.value.totalApplied) },
  { label: useGenericCaseContext.value ? '已落实金额' : '实际执行金额', value: formatMoney(summary.value.totalActual) },
]])

const hasRows = computed(() => rows.value.length > 0)

async function fetchSection() {
  loading.value = true
  const [listResult, summaryResult] = await Promise.allSettled([
    executionMeasuresApi.list(props.caseId, { page: 1, pageSize: 100 }),
    executionMeasuresApi.summary(props.caseId),
  ])
  measures.value = listResult.status === 'fulfilled' ? listResult.value.items : []
  summary.value = summaryResult.status === 'fulfilled'
    ? {
        totalCount: summaryResult.value.totalCount || 0,
        expiringCount: summaryResult.value.expiringCount || 0,
        totalApplied: summaryResult.value.totalApplied || 0,
        totalActual: summaryResult.value.totalActual || 0,
      }
    : { totalCount: 0, expiringCount: 0, totalApplied: 0, totalActual: 0 }
  loading.value = false
}

watch(() => props.caseId, fetchSection)
onMounted(fetchSection)
</script>

<template>
  <WorkbenchSection id="wb-measures" number-label="五、" :title="sectionTitle" icon="🔒" action-label="进入财产台账" @action="emit('navigate', 'property')">
    <WorkbenchInfoMatrix :rows="summaryRows" />
    <div v-if="loading || hasRows" class="wbm-gap"></div>
    <WorkbenchDataTable v-if="loading || hasRows" :columns="columns" :rows="rows" :empty-text="loading ? '加载措施记录中…' : (useGenericCaseContext ? '暂无财产保全或控制措施' : '暂无查封冻结强制措施')">
      <template #cell-status="{ row }">
        <WorkbenchStatusBadge :label="measureStatusLabel(row.status)" :tone="measureStatusTone(row.status)" />
      </template>
    </WorkbenchDataTable>
    <WorkbenchSectionHint v-if="!loading && !hasRows" :text="useGenericCaseContext ? '当前阶段尚未形成财产保全、协助控制或限制处分记录。' : '当前阶段尚未形成查封、冻结或扣押措施记录。'" />
  </WorkbenchSection>
</template>

<style scoped>
.wbm-gap {
  height: 12px;
}
</style>