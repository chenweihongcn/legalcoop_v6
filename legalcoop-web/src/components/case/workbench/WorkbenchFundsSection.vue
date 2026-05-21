<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { fundApi, type FundAllocation, type FundSummary, type FundTransaction } from '../../../api/funds'
import type { CaseDetailDTO } from '../../../types/cases'
import { usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import WorkbenchDataTable, { type WorkbenchTableColumn } from './WorkbenchDataTable.vue'
import WorkbenchInfoMatrix from './WorkbenchInfoMatrix.vue'
import WorkbenchSectionHint from './WorkbenchSectionHint.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import { dash, formatDate, formatMoney, pickText, toNumber } from './workbenchShared'

const props = defineProps<{ caseId: string; detail: CaseDetailDTO | null }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

const loading = ref(false)
const summary = ref<FundSummary | null>(null)
const transactions = ref<FundTransaction[]>([])
const allocations = ref<FundAllocation[]>([])
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericCaseContext = computed(() => usesGenericCaseSemantics(presentationContext.value))

const RECEIPT_TYPES = ['RECEIVED', 'RECEIPT', 'RECOVERY', 'INCOME']

function isReceipt(item: FundTransaction): boolean {
  const key = String(item.type || '').toUpperCase()
  return RECEIPT_TYPES.some((code) => key.includes(code))
}

function transactionTypeLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = useGenericCaseContext.value ? {
    RECEIVED: '款项到账',
    RECEIPT: '收款登记',
    RECOVERY: '收款到账',
    INCOME: '收入登记',
    EXPENSE: '费用支出',
    COURT_FEE: '法院费用',
    SERVICE_FEE: '服务费用',
    TRAVEL_EXPENSE: '差旅支出',
    OTHER_EXPENSE: '其他支出',
  } : {
    RECEIVED: '案款到账',
    RECEIPT: '回款登记',
    RECOVERY: '回款到账',
    INCOME: '收入登记',
    EXPENSE: '费用支出',
    COURT_FEE: '法院费用',
    SERVICE_FEE: '服务费用',
    TRAVEL_EXPENSE: '差旅支出',
    OTHER_EXPENSE: '其他支出',
  }
  return labels[code] || '资金流水'
}

const sectionTitle = computed(() => useGenericCaseContext.value ? '款项与结果摘要' : '标的与回款摘要')
const transactionGroupTitle = computed(() => useGenericCaseContext.value ? '（一）最近到账记录' : '（一）最近回款记录')
const allocationGroupTitle = computed(() => useGenericCaseContext.value ? '（二）最近分配记录' : '（二）最近分配记录')

const transactionRows = computed(() => transactions.value.filter(isReceipt).slice(0, 3).map((item) => ({
  id: item.transactionId,
  occurredAt: formatDate(item.occurredAt || item.createdAt),
  payerName: pickText(item.payerName, item.referenceNo),
  type: transactionTypeLabel(item.type),
  amount: formatMoney(item.amount),
  status: item.status || '已到账',
})))

const allocationRows = computed(() => allocations.value.slice(0, 3).map((item) => ({
  id: item.allocationId,
  allocationType: item.allocationType || '分配记录',
  receiverName: pickText(item.receiverName),
  receiverType: pickText(item.receiverType),
  amount: formatMoney(item.amount),
  createdAt: formatDate(item.createdAt),
  note: dash(item.note),
})))

const hasTransactionRows = computed(() => transactionRows.value.length > 0)
const hasAllocationRows = computed(() => allocationRows.value.length > 0)
const hasFundRows = computed(() => hasTransactionRows.value || hasAllocationRows.value)

const transactionColumns: WorkbenchTableColumn[] = [
  { key: 'occurredAt', label: '到账日期', width: '110px', align: 'center' },
  { key: 'payerName', label: '付款方 / 来源' },
  { key: 'type', label: '款项类型', width: '110px', align: 'center' },
  { key: 'amount', label: '到账金额', width: '130px', align: 'right' },
  { key: 'status', label: '到账状态', width: '96px', align: 'center' },
]

const allocationColumns: WorkbenchTableColumn[] = [
  { key: 'allocationType', label: '分配事项', width: '120px' },
  { key: 'receiverName', label: '收款对象' },
  { key: 'receiverType', label: '对象类型', width: '96px', align: 'center' },
  { key: 'amount', label: '分配金额', width: '130px', align: 'right' },
  { key: 'createdAt', label: '分配日期', width: '110px', align: 'center' },
  { key: 'note', label: '备注', width: '220px' },
]

const summaryRows = computed(() => [[
  { label: useGenericCaseContext.value ? '已收款' : '已回款', value: formatMoney(summary.value?.totalReceived) },
  { label: '已分配', value: formatMoney(summary.value?.totalAllocated) },
  { label: '待分配', value: formatMoney(Math.max(toNumber(summary.value?.totalReceived) - toNumber(summary.value?.totalAllocated), 0)) },
  { label: useGenericCaseContext.value ? '收款率' : '回款率', value: summary.value?.recoveryRate != null ? `${summary.value.recoveryRate}%` : '未形成' },
], [
  { label: '待确认流水', value: formatMoney(summary.value?.totalPending) },
  { label: '费用支出', value: formatMoney(summary.value?.totalExpenses) },
  { label: '最近到账', value: formatDate(summary.value?.lastTransactionAt) },
  { label: '最近分配', value: formatDate(summary.value?.lastAllocationAt) },
]])

const sectionHint = computed(() => useGenericCaseContext.value
  ? '工作台仅保留结果摘要和最近活动。完整款项、标的构成与计算工具已统一收口到“标的与回款管理”模块。'
  : '工作台仅保留回款摘要和最近活动。完整标的、分配与计算工具已统一收口到“标的与回款管理”模块。')

async function fetchSection() {
  loading.value = true
  const [summaryResult, transactionResult, allocationResult] = await Promise.allSettled([
    fundApi.summary(props.caseId),
    fundApi.listTransactions(props.caseId),
    fundApi.listAllocations(props.caseId),
  ])
  summary.value = summaryResult.status === 'fulfilled' ? summaryResult.value : null
  transactions.value = transactionResult.status === 'fulfilled' ? transactionResult.value : []
  allocations.value = allocationResult.status === 'fulfilled' ? allocationResult.value : []
  loading.value = false
}

watch(() => props.caseId, fetchSection)
onMounted(fetchSection)
</script>

<template>
  <WorkbenchSection id="wb-funds" number-label="九、" :title="sectionTitle" icon="💴" action-label="进入标的与回款管理" @action="emit('navigate', 'funds')">
    <WorkbenchInfoMatrix :rows="summaryRows" />
    <WorkbenchSectionHint :text="sectionHint" />
    <div v-if="loading || hasTransactionRows" class="wbf-group">
      <h3 class="wbf-title">{{ transactionGroupTitle }}</h3>
      <WorkbenchDataTable :columns="transactionColumns" :rows="transactionRows" :empty-text="loading ? '加载到账记录中…' : (useGenericCaseContext ? '暂无款项到账记录' : '暂无案款到账记录')" />
    </div>
    <div v-if="loading || hasAllocationRows" class="wbf-group">
      <h3 class="wbf-title">{{ allocationGroupTitle }}</h3>
      <WorkbenchDataTable :columns="allocationColumns" :rows="allocationRows" :empty-text="loading ? '加载分配记录中…' : (useGenericCaseContext ? '暂无分配安排' : '暂无案款分配记录')" />
    </div>
    <WorkbenchSectionHint v-if="!loading && !hasFundRows" :text="useGenericCaseContext ? '当前案件尚未形成款项到账或分配记录。' : '当前案件尚未形成案款到账或分配记录。'" />
  </WorkbenchSection>
</template>

<style scoped>
.wbf-group + .wbf-group {
  margin-top: 16px;
}

.wbf-title {
  margin: 12px 0 8px;
  font-size: 14px;
  font-weight: 700;
  color: var(--wb-text-body, #344054);
}
</style>