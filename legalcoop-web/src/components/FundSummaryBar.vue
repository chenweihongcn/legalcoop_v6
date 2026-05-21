<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { fundApi, type FundSummary } from '../api/funds'
import type { CaseDetailDTO } from '../types/cases'
import { resolveCaseAmountLabel, usesGenericCaseSemantics } from '../utils/case-display-semantics'

const props = defineProps<{ caseId: string; detail?: CaseDetailDTO | null; refreshNonce?: number }>()
const emit = defineEmits<{ (e: 'navigate', tab: string, view?: string): void }>()

const summary = ref<FundSummary | null>(null)
const loading = ref(false)
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericCaseContext = computed(() => usesGenericCaseSemantics(presentationContext.value))
const totalAmountLabel = computed(() => resolveCaseAmountLabel(presentationContext.value))
const receivedLabel = computed(() => useGenericCaseContext.value ? '已收款' : '已回款')

const executionTotalAmount = computed(() => Number((summary.value as any)?.executionTotalAmount ?? (summary.value as any)?.principalAmount ?? 0))
const totalReceived = computed(() => Number(summary.value?.totalReceived ?? 0))
const totalAllocated = computed(() => Number(summary.value?.totalAllocated ?? 0))
const recoveryRate = computed(() => {
  const backendRate = Number((summary.value as any)?.recoveryRate)
  if (Number.isFinite(backendRate)) return Math.max(0, Math.min(Math.round(backendRate * 10) / 10, 100))
  return executionTotalAmount.value > 0 ? Math.min(Math.round(totalReceived.value / executionTotalAmount.value * 1000) / 10, 100) : 0
})
const unallocated = computed(() => totalReceived.value - totalAllocated.value)

async function fetchSummary() {
  loading.value = true
  try {
    summary.value = await fundApi.summary(props.caseId)
  } catch { /* silent */ }
  finally { loading.value = false }
}

function goFund(view?: string) {
  emit('navigate', 'funds', view)
}

watch([() => props.caseId, () => props.refreshNonce], fetchSummary, { immediate: true })
</script>

<template>
  <div v-if="summary && !loading" class="fund-summary-bar" @click="goFund()">
    <div class="fsb-item" @click.stop="goFund('overview')">
      <span class="fsb-label">{{ totalAmountLabel }}</span>
      <span class="fsb-val">¥{{ executionTotalAmount.toLocaleString('zh-CN', { minimumFractionDigits: 2 }) }}</span>
    </div>
    <div class="fsb-divider"></div>
    <div class="fsb-item" @click.stop="goFund('receipts')">
      <span class="fsb-label">{{ receivedLabel }}</span>
      <span class="fsb-val fsb-income">¥{{ totalReceived.toLocaleString('zh-CN', { minimumFractionDigits: 2 }) }}</span>
    </div>
    <div class="fsb-rate-ring" @click.stop="goFund('overview')">
      <svg viewBox="0 0 36 36" class="fsb-ring-svg">
        <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(0,55,208,0.08)" stroke-width="3"/>
        <circle cx="18" cy="18" r="15" fill="none" stroke="var(--color-primary, #0037d0)" stroke-width="3"
          :stroke-dasharray="`${recoveryRate * 0.9425} 94.25`"
          stroke-dashoffset="0" stroke-linecap="round"
          transform="rotate(-90 18 18)"/>
      </svg>
      <span class="fsb-rate-text">{{ recoveryRate }}%</span>
    </div>
    <div class="fsb-divider"></div>
    <div class="fsb-item" @click.stop="goFund('allocations')">
      <span class="fsb-label">待分配</span>
      <span class="fsb-val fsb-pending">¥{{ unallocated.toLocaleString('zh-CN', { minimumFractionDigits: 2 }) }}</span>
    </div>
  </div>
</template>

<style scoped>
.fund-summary-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--surface-container-lowest, #fff);
  border-radius: var(--radius-default, 6px);
  padding: 10px 16px;
  margin-bottom: 12px;
  cursor: pointer;
  transition: background-color 0.15s ease;
}
.fund-summary-bar:hover {
  background: var(--surface-container-high, #f3f6f8);
}
.fsb-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 10px;
  cursor: pointer;
  border-radius: 4px;
  transition: background 0.12s;
}
.fsb-item:hover {
  background: rgba(15, 76, 129, 0.06);
}
.fsb-label {
  font-size: 0.6875rem;
  font-weight: 600;
  color: var(--text-secondary, #667085);
  letter-spacing: 0.05px;
  font-family: 'PingFang SC', var(--font-family);
  white-space: nowrap;
}
.fsb-val {
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  font-family: 'Manrope', var(--font-family);
  color: var(--color-text, #1a1a1a);
  white-space: nowrap;
}
.fsb-income { color: #34c759; }
.fsb-pending { color: #ff9500; }
.fsb-divider {
  width: 8px;
  height: 0;
  background: transparent;
  flex-shrink: 0;
}
.fsb-rate-ring {
  position: relative;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  cursor: pointer;
  margin: 0 4px;
}
.fsb-ring-svg {
  width: 100%;
  height: 100%;
}
.fsb-rate-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: 800;
  color: var(--color-primary, #0037d0);
}
</style>
