<script setup lang="ts">
/**
 * AmountComposition — 金额构成卡片 + 加行 + 加倍基数
 */
import {
  type AmountCategory, type AmountLineItem,
  type TitleSourceType, TITLE_SOURCE_TYPE_LABELS,
  DOUBLE_BASE_RULES,
} from '../../types/interest-calc'
import { money } from './types'
import { ref } from 'vue'

const expandedSources = ref<Set<string>>(new Set())
function toggleSource(id: string) {
  if (expandedSources.value.has(id)) expandedSources.value.delete(id)
  else expandedSources.value.add(id)
}
const sourceTypeOptions: Array<{ value: TitleSourceType; label: string }> = Object.entries(TITLE_SOURCE_TYPE_LABELS).map(([v, l]) => ({ value: v as TitleSourceType, label: l }))

const props = defineProps<{
  amountLines: AmountLineItem[]
  hasEstimates: boolean
  principalTotal: number
  generalInterestTotal: number
  penaltyTotal: number
  feesTotal: number
  allLinesTotal: number
  doubleBaseTotal: number
  autoGeneralInterest: { total: number; periods: any[]; summaryNote: string } | null
  addCategoryOptions: Array<{ value: AmountCategory; label: string }>
}>()

const emit = defineEmits<{
  (e: 'addLine', category: AmountCategory): void
  (e: 'removeLine', index: number): void
}>()
</script>

<template>
  <!-- Section head -->
  <div class="ic-section__head">
    <h2>💰 金额构成</h2>
    <div class="ic-section__summary">
      <span class="sum-badge">本金 ¥{{ money(principalTotal) }}</span>
      <span class="sum-badge" v-if="generalInterestTotal > 0">利息 ¥{{ money(generalInterestTotal) }}</span>
      <span class="sum-badge" v-if="penaltyTotal > 0">违约金 ¥{{ money(penaltyTotal) }}</span>
      <span class="sum-badge" v-if="feesTotal > 0">费用 ¥{{ money(feesTotal) }}</span>
      <span class="sum-badge total">合计 ¥{{ money(allLinesTotal) }}</span>
    </div>
  </div>

  <div v-if="hasEstimates" class="ic-estimate-warn">
    ⚠ 当前含预估值项目，最终结果仅供测算参考
  </div>

  <div class="ic-amount-list">
    <div v-for="(line, idx) in amountLines" :key="line.id" class="ic-amount-card">
      <div class="ic-amount-card__row1">
        <select v-model="line.category" class="ic-select ic-select--cat">
          <option v-for="opt in addCategoryOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
        <input v-model="line.label" class="ic-input ic-input--label" placeholder="项目名称" />
        <button v-if="amountLines.length > 1" class="btn-remove-sm" @click="emit('removeLine', idx)">✕</button>
      </div>
      <div class="ic-amount-card__row2">
        <div class="ic-amount-field">
          <label>金额（元）</label>
          <input v-model.number="line.amount" class="ic-input ic-input--amount" type="number" step="0.01" placeholder="0.00"
            :disabled="line.sourceMode === 'ENGINE' && line.category.startsWith('GENERAL_INTEREST')" />
        </div>
        <div class="ic-amount-field ic-amount-field--type">
          <label>值类型</label>
          <select v-model="line.valueType" class="ic-select">
            <option value="EXACT">准确值</option>
            <option value="ESTIMATE">预估值</option>
          </select>
        </div>
        <div class="ic-amount-field ic-amount-field--check"
          v-if="line.category === 'LAWYER_FEE' || line.category === 'EXECUTION_FEE_ADVANCE'">
          <label>
            <input type="checkbox" v-model="line.inDelayBase" />
            纳入加倍基数
          </label>
        </div>
        <div class="ic-amount-field ic-amount-field--note">
          <input v-model="line.note" class="ic-input" placeholder="备注（可选）" />
        </div>
      </div>

      <!-- ENGINE/MANUAL 模式切换 (仅一般利息行) -->
      <div v-if="line.category.startsWith('GENERAL_INTEREST')" class="ic-amount-card__mode-toggle">
        <span class="mode-label">数据来源：</span>
        <label class="mode-radio">
          <input type="radio" :name="'mode-'+line.id" value="MANUAL" v-model="line.sourceMode" />
          手动输入
        </label>
        <label class="mode-radio">
          <input type="radio" :name="'mode-'+line.id" value="ENGINE" v-model="line.sourceMode" />
          引擎计算
        </label>
        <span v-if="line.sourceMode === 'ENGINE' && autoGeneralInterest" class="engine-value-badge">
          引擎值：¥{{ money(autoGeneralInterest.total) }}
        </span>
        <span v-if="line.sourceMode === 'MANUAL' && autoGeneralInterest && autoGeneralInterest.total > 0" class="engine-value-hint">
          （引擎参考值：¥{{ money(autoGeneralInterest.total) }}）
        </span>
      </div>

      <!-- 类别专属参数 -->
      <div v-if="line.category === 'GENERAL_INTEREST_FIXED'" class="ic-amount-card__row3">
        <div class="ic-amount-field">
          <label>年利率（%）</label>
          <input v-model.number="line.rateValue" class="ic-input" type="number" step="0.01" placeholder="6.00" />
        </div>
        <div class="ic-amount-field">
          <label>起算日</label>
          <input v-model="line.startDate" class="ic-input" type="date" />
        </div>
      </div>

      <div v-else-if="line.category === 'GENERAL_INTEREST_FLOATING'" class="ic-amount-card__row3">
        <div class="ic-amount-field">
          <label>利率基准</label>
          <select v-model="line.rateBasis" class="ic-select">
            <option value="LPR_1Y">一年期LPR</option>
            <option value="LPR_5Y">五年期以上LPR</option>
            <option value="PBOC_BENCHMARK">央行基准利率</option>
          </select>
        </div>
        <div class="ic-amount-field">
          <label>倍数/上浮</label>
          <input v-model.number="line.rateValue" class="ic-input" type="number" step="0.1" placeholder="1.0" />
        </div>
        <div class="ic-amount-field">
          <label>起算日</label>
          <input v-model="line.startDate" class="ic-input" type="date" />
        </div>
      </div>

      <div v-else-if="line.category === 'PENALTY'" class="ic-amount-card__row3">
        <div class="ic-amount-field">
          <label>违约金计算方式</label>
          <select v-model="line.rateBasis" class="ic-select">
            <option value="DAILY_RATE">日万分之</option>
            <option value="ANNUAL_RATE">年利率%</option>
            <option value="FIXED">固定金额</option>
          </select>
        </div>
        <div v-if="line.rateBasis !== 'FIXED'" class="ic-amount-field">
          <label>{{ line.rateBasis === 'DAILY_RATE' ? '日万分比' : '年利率(%)' }}</label>
          <input v-model.number="line.rateValue" class="ic-input" type="number" step="0.01" :placeholder="line.rateBasis === 'DAILY_RATE' ? '1.75' : '24'" />
        </div>
        <div class="ic-amount-field">
          <label>起算日</label>
          <input v-model="line.startDate" class="ic-input" type="date" />
        </div>
      </div>

      <!-- §10.3.1 来源追溯 -->
      <div class="ic-amount-card__source-toggle" @click="toggleSource(line.id)">
        <span class="source-toggle-icon">{{ expandedSources.has(line.id) ? '▾' : '▸' }}</span>
        <span class="source-toggle-label">来源追溯</span>
        <span v-if="line.sourceReference?.sourceType" class="source-badge">
          {{ TITLE_SOURCE_TYPE_LABELS[line.sourceReference.sourceType] || line.sourceReference.sourceType }}
          <template v-if="line.sourceReference.docNo"> · {{ line.sourceReference.docNo }}</template>
        </span>
      </div>
      <div v-if="expandedSources.has(line.id)" class="ic-amount-card__source-row">
        <div class="ic-amount-field">
          <label>依据类型</label>
          <select class="ic-select" :value="line.sourceReference?.sourceType || ''"
            @change="(e: Event) => { if (!line.sourceReference) line.sourceReference = {}; line.sourceReference.sourceType = (e.target as HTMLSelectElement).value as TitleSourceType || undefined }">
            <option value="">未指定</option>
            <option v-for="opt in sourceTypeOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
        </div>
        <div class="ic-amount-field">
          <label>文号/编号</label>
          <input class="ic-input" :value="line.sourceReference?.docNo || ''" placeholder="如（2024）京0101民初1234号"
            @input="(e: Event) => { if (!line.sourceReference) line.sourceReference = {}; line.sourceReference.docNo = (e.target as HTMLInputElement).value }" />
        </div>
        <div class="ic-amount-field">
          <label>条款引用</label>
          <input class="ic-input" :value="line.sourceReference?.clause || ''" placeholder="如 第三条第2款"
            @input="(e: Event) => { if (!line.sourceReference) line.sourceReference = {}; line.sourceReference.clause = (e.target as HTMLInputElement).value }" />
        </div>
      </div>
    </div>
  </div>

  <div class="ic-add-row">
    <button v-for="opt in addCategoryOptions.slice(0, 5)" :key="opt.value"
      class="btn-add-line" @click="emit('addLine', opt.value)">
      + {{ opt.label }}
    </button>
    <button class="btn-add-line btn-add-line--more" @click="emit('addLine', 'OTHER_MONEY')">+ 其他</button>
  </div>

  <div class="ic-delay-base-bar">
    <span class="dbb-label">加倍部分基数（法定自动）</span>
    <span class="dbb-value">¥{{ money(doubleBaseTotal) }}</span>
    <span class="dbb-items">
      （{{ amountLines.filter(l => {
        const rule = DOUBLE_BASE_RULES[l.category]
        return (rule === 'AUTO_INCLUDE' || (rule === 'MANUAL_DEFAULT_EXCLUDE' && l.inDelayBase)) && (l.amount || 0) > 0
      }).map(l => l.label).join('、') || '无' }}）
    </span>
  </div>
</template>
