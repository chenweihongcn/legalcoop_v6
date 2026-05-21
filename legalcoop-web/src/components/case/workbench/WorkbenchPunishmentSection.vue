<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { executionMeasuresApi, type ExecutionMeasureItem } from '../../../api/executionMeasures'
import type { CaseDetailDTO } from '../../../types/cases'
import { usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import WorkbenchDataTable, { type WorkbenchTableColumn } from './WorkbenchDataTable.vue'
import WorkbenchSectionHint from './WorkbenchSectionHint.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import WorkbenchStatusBadge from './WorkbenchStatusBadge.vue'
import { dash, formatDate, measureStatusLabel, measureStatusTone, measureTypeLabel } from './workbenchShared'

const props = defineProps<{ caseId: string; detail: CaseDetailDTO | null }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

const loading = ref(false)
const measures = ref<ExecutionMeasureItem[]>([])
const PUNISH_TYPES = new Set(['RESTRICT_SPEND', 'RESTRICT_EXIT', 'CREDIT_PUNISHMENT'])
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericCaseContext = computed(() => usesGenericCaseSemantics(presentationContext.value))

const rows = computed(() => measures.value
  .filter((item) => PUNISH_TYPES.has(String(item.measureType || '').toUpperCase()))
  .map((item) => ({
    id: item.measureId,
    measureType: measureTypeLabel(item.measureType),
    targetDescription: dash(item.targetDescription),
    status: item.status,
    appliedAt: formatDate(item.appliedAt),
    effectiveAt: formatDate(item.executedAt || item.approvedAt || item.effectiveUntil),
    note: dash(item.resultNote),
  })))

const sectionTitle = computed(() => useGenericCaseContext.value ? '风险提示与行为限制' : '被执行人惩戒措施')
const actionLabel = computed(() => useGenericCaseContext.value ? '查看跟进记录' : '查看协作跟进')
const columns = computed<WorkbenchTableColumn[]>(() => [
  { key: 'measureType', label: useGenericCaseContext.value ? '事项类型' : '惩戒类型', width: '120px' },
  { key: 'targetDescription', label: '适用对象' },
  { key: 'status', label: '当前状态', width: '96px', align: 'center' },
  { key: 'appliedAt', label: useGenericCaseContext.value ? '登记日期' : '申请日期', width: '110px', align: 'center' },
  { key: 'effectiveAt', label: '实施日期', width: '110px', align: 'center' },
  { key: 'note', label: useGenericCaseContext.value ? '备注' : '结果说明', width: '240px' },
])

const hasRows = computed(() => rows.value.length > 0)

async function fetchSection() {
  loading.value = true
  const result = await executionMeasuresApi.list(props.caseId, { page: 1, pageSize: 100 }).catch(() => null)
  measures.value = result?.items || []
  loading.value = false
}

watch(() => props.caseId, fetchSection)
onMounted(fetchSection)
</script>

<template>
  <WorkbenchSection id="wb-punishment" number-label="七、" :title="sectionTitle" icon="⛔" :action-label="actionLabel" @action="emit('navigate', 'collaboration')">
    <WorkbenchDataTable v-if="loading || hasRows" :columns="columns" :rows="rows" :empty-text="loading ? '加载事项记录中…' : (useGenericCaseContext ? '暂无风险提示或行为限制记录' : '暂无被执行人惩戒措施')">
      <template #cell-status="{ row }">
        <WorkbenchStatusBadge :label="measureStatusLabel(row.status)" :tone="measureStatusTone(row.status)" />
      </template>
    </WorkbenchDataTable>
    <WorkbenchSectionHint v-if="!loading && !hasRows" :text="useGenericCaseContext ? '当前阶段尚未形成风险提示或行为限制记录。' : '当前阶段尚未形成被执行人惩戒记录。'" />
  </WorkbenchSection>
</template>