<script setup lang="ts">
/**
 * AmountCard — 标的信息独立卡片组件
 * 包含本金金额+性质双字段行、底部折叠扩展区、汇总行
 */
import { ref, computed, onMounted } from 'vue'
import { dictApi } from '../../api/dictionary'
import type { PrincipalNatureDictItem } from '../../types/dictionary'

const props = defineProps<{
  principalAmount: string
  principalNature: string
  amountType: 'EXACT' | 'ESTIMATE'
}>()

const emit = defineEmits<{
  (e: 'update:principalAmount', value: string): void
  (e: 'update:principalNature', value: string): void
  (e: 'update:amountType', value: 'EXACT' | 'ESTIMATE'): void
}>()

const natureOptions = ref<PrincipalNatureDictItem[]>([])
const expanded = ref(false)

// 扩展费项（新建阶段默认不展开，供后续补全）
const interestAmount = ref('')
const penaltyAmount = ref('')
const latePaymentInterest = ref('')
const otherFees = ref('')

const totalAmount = computed(() => {
  const principal = parseFloat(props.principalAmount) || 0
  const interest = parseFloat(interestAmount.value) || 0
  const penalty = parseFloat(penaltyAmount.value) || 0
  const late = parseFloat(latePaymentInterest.value) || 0
  const other = parseFloat(otherFees.value) || 0
  return (principal + interest + penalty + late + other).toFixed(2)
})

const hasExtendedAmounts = computed(() => {
  return interestAmount.value || penaltyAmount.value || latePaymentInterest.value || otherFees.value
})

onMounted(async () => {
  try {
    natureOptions.value = await dictApi.listPrincipalNature()
  } catch {
    natureOptions.value = []
  }
})

function formatCurrency(val: string) {
  const num = parseFloat(val)
  if (isNaN(num)) return '¥ 0.00'
  return '¥ ' + num.toLocaleString('zh-CN', { minimumFractionDigits: 2 })
}
</script>

<template>
  <div class="amount-card">
    <div class="card-header">
      <span class="card-icon">💰</span>
      <span class="card-title">标的信息</span>
      <div class="amount-type-toggle">
        <button
          :class="['type-btn', { active: props.amountType === 'EXACT' }]"
          @click="emit('update:amountType', 'EXACT')"
        >精确</button>
        <button
          :class="['type-btn', { active: props.amountType === 'ESTIMATE' }]"
          @click="emit('update:amountType', 'ESTIMATE')"
        >预估</button>
      </div>
    </div>

    <div class="card-body">
      <!-- 主要双字段行 -->
      <div class="field-row">
        <div class="field-group flex-2">
          <label class="field-label">本金金额</label>
          <div class="input-with-prefix">
            <span class="input-prefix">¥</span>
            <input
              type="number"
              class="field-input"
              placeholder="0.00"
              :value="props.principalAmount"
              @input="emit('update:principalAmount', ($event.target as HTMLInputElement).value)"
            />
          </div>
        </div>
        <div class="field-group flex-1">
          <label class="field-label">本金性质</label>
          <select
            class="field-select"
            :value="props.principalNature"
            @change="emit('update:principalNature', ($event.target as HTMLSelectElement).value)"
          >
            <option value="">请选择...</option>
            <option v-for="opt in natureOptions" :key="opt.code" :value="opt.code">
              {{ opt.name }}
            </option>
          </select>
        </div>
      </div>

      <!-- 折叠扩展区 -->
      <div class="expand-trigger" @click="expanded = !expanded">
        <span class="expand-icon">{{ expanded ? '▼' : '▶' }}</span>
        <span class="expand-text">{{ expanded ? '收起费项明细' : '展开更多费项（利息、违约金等）' }}</span>
      </div>

      <div v-if="expanded" class="expanded-fields">
        <div class="field-row">
          <div class="field-group">
            <label class="field-label">利息</label>
            <div class="input-with-prefix">
              <span class="input-prefix">¥</span>
              <input
                v-model="interestAmount"
                type="number"
                class="field-input"
                placeholder="0.00"
              />
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">违约金</label>
            <div class="input-with-prefix">
              <span class="input-prefix">¥</span>
              <input
                v-model="penaltyAmount"
                type="number"
                class="field-input"
                placeholder="0.00"
              />
            </div>
          </div>
        </div>
        <div class="field-row">
          <div class="field-group">
            <label class="field-label">迟延履行利息</label>
            <div class="input-with-prefix">
              <span class="input-prefix">¥</span>
              <input
                v-model="latePaymentInterest"
                type="number"
                class="field-input"
                placeholder="0.00"
              />
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">其他费用</label>
            <div class="input-with-prefix">
              <span class="input-prefix">¥</span>
              <input
                v-model="otherFees"
                type="number"
                class="field-input"
                placeholder="0.00"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 汇总行 -->
      <div class="total-row" v-if="props.principalAmount || hasExtendedAmounts">
        <span class="total-label">系统汇总</span>
        <span class="total-amount">{{ formatCurrency(totalAmount) }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.amount-card {
  border: 1px solid var(--ops-ghost-border, rgba(196, 197, 217, 0.35));
  border-radius: var(--ops-radius-medium, 6px);
  background: var(--ops-surface-container-lowest, #fff);
  box-shadow: var(--ops-ambient-shadow, 0 0 24px rgba(17, 28, 45, 0.04));
  overflow: hidden;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  background: var(--ops-surface-container-low, #eaf1ff);
  border-bottom: 1px solid var(--ops-ghost-border, rgba(196, 197, 217, 0.15));
}

.card-icon { font-size: 16px; }

.card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--on-surface, #1a1a2e);
  flex: 1;
}

.amount-type-toggle {
  display: flex;
  gap: 0;
  border: 1px solid var(--ops-ghost-border, rgba(196, 197, 217, 0.35));
  border-radius: var(--ops-radius-default, 4px);
  overflow: hidden;
}

.type-btn {
  padding: 4px 12px;
  font-size: 12px;
  border: none;
  background: var(--ops-surface-container-lowest, #fff);
  cursor: pointer;
  color: var(--on-surface-variant, #666);
  transition: all 0.15s ease;
}

.type-btn.active {
  background: var(--ops-primary, #0a66ff);
  color: #fff;
}

.card-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.field-row {
  display: flex;
  gap: 16px;
}

.field-group {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-group.flex-2 { flex: 2; }
.field-group.flex-1 { flex: 1; }

.field-label {
  font-size: 12px;
  color: var(--on-surface-variant, #666);
  font-weight: 500;
}

.input-with-prefix {
  display: flex;
  align-items: center;
  border: 1px solid var(--ops-ghost-border, rgba(196, 197, 217, 0.35));
  border-radius: var(--ops-radius-default, 4px);
  background: var(--ops-surface-container-lowest, #fff);
  overflow: hidden;
}

.input-with-prefix:focus-within {
  border-color: var(--ops-primary, #0a66ff);
  box-shadow: 0 0 0 2px rgba(10, 102, 255, 0.1);
}

.input-prefix {
  padding: 0 8px 0 10px;
  font-size: 13px;
  color: var(--on-surface-variant, #999);
  user-select: none;
}

.field-input {
  flex: 1;
  height: var(--ops-control-height-default, 36px);
  border: none;
  outline: none;
  font-size: 14px;
  color: var(--on-surface, #333);
  background: transparent;
  padding-right: 10px;
}

.field-input::-webkit-inner-spin-button,
.field-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
}

.field-select {
  height: var(--ops-control-height-default, 36px);
  border-radius: var(--ops-radius-default, 4px);
  border: 1px solid var(--ops-ghost-border, rgba(196, 197, 217, 0.35));
  padding: 0 10px;
  font-size: 13px;
  background: var(--ops-surface-container-lowest, #fff);
  color: var(--on-surface, #333);
}

.field-select:focus {
  outline: none;
  border-color: var(--ops-primary, #0a66ff);
  box-shadow: 0 0 0 2px rgba(10, 102, 255, 0.1);
}

.expand-trigger {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 0;
  cursor: pointer;
  font-size: 12px;
  color: var(--ops-primary, #0a66ff);
  user-select: none;
}

.expand-trigger:hover { opacity: 0.8; }

.expand-icon { font-size: 10px; }

.expanded-fields {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 4px;
  border-top: 1px dashed var(--ops-ghost-border, rgba(196, 197, 217, 0.3));
}

.total-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  background: var(--ops-surface-container-low, #eaf1ff);
  border-radius: var(--ops-radius-default, 4px);
  margin-top: 4px;
}

.total-label {
  font-size: 13px;
  color: var(--on-surface-variant, #666);
  font-weight: 500;
}

.total-amount {
  font-size: 18px;
  font-weight: 700;
  color: var(--ops-primary, #0a66ff);
}
</style>
