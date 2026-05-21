<script setup lang="ts">
/**
 * InterestConfigPanel — 两分法利率配置（一般债务利息 + 加倍部分 + 迟延起算）
 */
import {
  type DelayRateScheme,
  type GeneralInterestConfig,
  type DelayInterestStartConfig,
  type DelayInterestRateConfig,
  DOUBLE_INTEREST_DAILY_RATE,
  LPR_INDEX_LABELS,
  PBOC_LOAN_TENOR_LABELS,
} from '../../types/interest-calc'
import type { RateIndexEntry } from '../../api/funds'
import { money, type JudgmentPattern } from './types'

defineProps<{
  generalInterestConfig: GeneralInterestConfig
  delayStartConfig: DelayInterestStartConfig
  delayRateConfig: DelayInterestRateConfig
  doubleBaseTotal: number
  judgmentPatterns: JudgmentPattern[]
  ratePreviewText: string
  lprRates: RateIndexEntry[]
  lprRates5Y: RateIndexEntry[]
  rateSchemeLabels: Record<DelayRateScheme, string>
  rateTableOptions: Array<{ value: string; label: string }>
}>()

const emit = defineEmits<{
  (e: 'applyPattern', pat: JudgmentPattern): void
  (e: 'applyPatternToGeneral', pat: JudgmentPattern): void
  (e: 'fetchRatePreview'): void
}>()
</script>

<template>
  <div class="ic-two-part-rate">
    <!-- ① 一般债务利息配置 -->
    <div class="ic-rate-block ic-rate-block--general">
      <h3 class="ic-rate-block__title">📐 一般债务利息配置</h3>
      <div class="ic-rate-block__hint">按判决/合同约定利率计算，基数通常为本金</div>
      <div class="ic-delay-row">
        <select v-model="generalInterestConfig.scheme" class="ic-select">
          <option v-for="(label, key) in rateSchemeLabels" :key="key" :value="key">{{ label }}</option>
        </select>
      </div>
      <div class="ic-rate-detail">
        <template v-if="generalInterestConfig.scheme === 'DAILY_RATE'">
          <div class="ic-form-field">
            <label>日利率（万分之）</label>
            <input type="number" v-model="generalInterestConfig.dailyRate" class="ic-input" step="0.01" placeholder="1.75" />
          </div>
        </template>
        <template v-else-if="generalInterestConfig.scheme === 'LPR_MULTIPLE'">
          <div class="ic-form-field">
            <label>LPR口径</label>
            <select v-model="generalInterestConfig.lprTenor" class="ic-select">
              <option value="LPR_1Y">一年期LPR</option>
              <option value="LPR_5Y">五年期以上LPR</option>
            </select>
          </div>
          <div class="ic-form-field">
            <label>倍数</label>
            <input type="number" v-model="generalInterestConfig.lprMultiple" class="ic-input" step="0.1" placeholder="1.0" />
          </div>
          <div class="ic-lpr-hint" v-if="(generalInterestConfig.lprTenor === 'LPR_5Y' ? lprRates5Y : lprRates).length > 0">
            当前{{ LPR_INDEX_LABELS[generalInterestConfig.lprTenor || 'LPR_1Y'] }}：{{ (((generalInterestConfig.lprTenor === 'LPR_5Y' ? lprRates5Y[0]?.rateValue : lprRates[0]?.rateValue) ?? 0) * 100).toFixed(2) }}%
          </div>
        </template>
        <template v-else-if="generalInterestConfig.scheme === 'FIXED_ANNUAL'">
          <div class="ic-form-field">
            <label>年利率（%）</label>
            <input type="number" v-model="generalInterestConfig.annualRate" class="ic-input" step="0.01" placeholder="6.00" />
          </div>
        </template>
        <template v-else-if="generalInterestConfig.scheme === 'TABLE_FLOAT'">
          <div class="ic-form-field">
            <label>利率表</label>
            <select v-model="generalInterestConfig.rateTableCode" class="ic-select">
              <option v-for="opt in rateTableOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
          </div>
          <div class="ic-form-field">
            <label>加点方式</label>
            <select v-model="generalInterestConfig.rateSpreadMode" class="ic-select">
              <option value="NONE">无</option>
              <option value="ADD_BP">加基点(BP)</option>
              <option value="ADD_PCT">加百分比(%)</option>
              <option value="MULTIPLY">倍数</option>
            </select>
          </div>
          <div class="ic-form-field" v-if="generalInterestConfig.rateSpreadMode && generalInterestConfig.rateSpreadMode !== 'NONE'">
            <label>{{ generalInterestConfig.rateSpreadMode === 'ADD_BP' ? '基点数' : generalInterestConfig.rateSpreadMode === 'MULTIPLY' ? '倍数' : '百分比' }}</label>
            <input type="number" v-model.number="generalInterestConfig.rateSpreadValue" class="ic-input" step="0.01" />
          </div>
        </template>
        <template v-else-if="generalInterestConfig.scheme === 'SNAPSHOT_LOCK'">
          <div class="ic-form-field">
            <label>利率表</label>
            <select v-model="generalInterestConfig.rateTableCode" class="ic-select">
              <option v-for="opt in rateTableOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
          </div>
          <div class="ic-form-field">
            <label>锁定年利率（%）</label>
            <input type="number" v-model.number="generalInterestConfig.rateLockedValue" class="ic-input" step="0.0001" placeholder="自动锁定最新值" />
          </div>
        </template>
        <template v-else-if="generalInterestConfig.scheme === 'SEGMENT_SWITCH'">
          <div class="ic-form-field">
            <label>分段切换日期</label>
            <input type="date" v-model="generalInterestConfig.segmentSwitchDate" class="ic-input" />
          </div>
        </template>
        <template v-else-if="generalInterestConfig.scheme === 'AUTO_LEGAL'">
          <div class="ic-form-field">
            <label>LPR期限（2019.08.20后）</label>
            <select v-model="generalInterestConfig.lprTenor" class="ic-select">
              <option value="LPR_1Y">一年期LPR</option>
              <option value="LPR_5Y">五年期以上LPR</option>
            </select>
          </div>
          <div class="ic-form-field">
            <label>PBOC贷款期限（2019.08.20前）</label>
            <select v-model="generalInterestConfig.autoLegalConfig!.pbocTenor" class="ic-select">
              <option v-for="(label, key) in PBOC_LOAN_TENOR_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
          </div>
          <div class="ic-form-field">
            <label>倍数</label>
            <input type="number" v-model.number="generalInterestConfig.autoLegalConfig!.multiple" class="ic-input" step="0.1" placeholder="1.0" />
          </div>
          <div class="ic-form-field">
            <label>利率体系切换日</label>
            <input type="date" v-model="generalInterestConfig.autoLegalConfig!.switchDate" class="ic-input" />
            <span class="ic-hint">默认2019-08-20（LPR改革日）</span>
          </div>
        </template>
      </div>

      <!-- ── 利率上限 ── -->
      <div class="ic-cap-row">
        <div class="ic-form-field">
          <label>利率上限</label>
          <select v-model="generalInterestConfig.rateCap" class="ic-select">
            <option value="NONE">不设上限</option>
            <option value="FIXED_24PCT">固定24%（旧民间借贷）</option>
            <option value="FIXED_36PCT">固定36%（旧无效线）</option>
            <option value="LPR_4X">LPR四倍（新民间借贷）</option>
            <option value="AUTO_LEGAL_CAP">自动法定上限（2020.08.20前24%/后LPR*4）</option>
            <option value="CUSTOM">自定义上限</option>
          </select>
        </div>
        <div class="ic-form-field" v-if="generalInterestConfig.rateCap === 'CUSTOM'">
          <label>上限年利率（%）</label>
          <input type="number" v-model.number="generalInterestConfig.rateCapCustomValue" class="ic-input" step="0.01" placeholder="24" />
        </div>
      </div>

      <!-- ── 基数递减 ── -->
      <div class="ic-reduce-row">
        <div class="ic-form-field">
          <label>还款对基数影响</label>
          <select v-model="generalInterestConfig.baseReduceMode" class="ic-select">
            <option value="FIXED">固定基数（不扣减）</option>
            <option value="REDUCE_ON_REPAY">回款递减（按还款日扣减本金）</option>
          </select>
        </div>
      </div>

      <!-- ── 复利 ── -->
      <div class="ic-compound-row">
        <label class="ic-checkbox-label">
          <input type="checkbox" v-model="generalInterestConfig.compoundEnabled" />
          启用复利（利息转本金）
        </label>
        <div class="ic-form-field" v-if="generalInterestConfig.compoundEnabled">
          <label>复利周期</label>
          <select v-model="generalInterestConfig.compoundPeriod" class="ic-select">
            <option value="MONTHLY">月复利</option>
            <option value="QUARTERLY">季复利</option>
            <option value="YEARLY">年复利</option>
          </select>
        </div>
      </div>

      <!-- ── 逾期利率分段 ── -->
      <div class="ic-overdue-row">
        <label class="ic-checkbox-label">
          <input type="checkbox" v-model="generalInterestConfig.hasOverdueRate" />
          合同到期后按逾期利率计算
        </label>
        <template v-if="generalInterestConfig.hasOverdueRate">
          <div class="ic-form-field">
            <label>合同到期日</label>
            <input type="date" v-model="generalInterestConfig.contractEndDate" class="ic-input" />
          </div>
          <div class="ic-form-field">
            <label>逾期利率方案</label>
            <select v-model="generalInterestConfig.overdueScheme" class="ic-select">
              <option value="FIXED_ANNUAL">固定年利率</option>
              <option value="DAILY_RATE">日万分比</option>
              <option value="LPR_MULTIPLE">LPR倍数</option>
            </select>
          </div>
          <div class="ic-form-field" v-if="generalInterestConfig.overdueScheme === 'FIXED_ANNUAL'">
            <label>逾期年利率（%）</label>
            <input type="number" v-model.number="generalInterestConfig.overdueAnnualRate" class="ic-input" step="0.01" placeholder="24" />
          </div>
          <div class="ic-form-field" v-if="generalInterestConfig.overdueScheme === 'DAILY_RATE'">
            <label>逾期日利率（万分之）</label>
            <input type="number" v-model.number="generalInterestConfig.overdueDailyRate" class="ic-input" step="0.01" placeholder="5" />
          </div>
          <div class="ic-form-field" v-if="generalInterestConfig.overdueScheme === 'LPR_MULTIPLE'">
            <label>逾期LPR倍数</label>
            <input type="number" v-model.number="generalInterestConfig.overdueLprMultiple" class="ic-input" step="0.1" placeholder="1.5" />
          </div>
        </template>
      </div>
      <div class="ic-form-grid ic-form-grid--dates">
        <div class="ic-form-field">
          <label>起算日</label>
          <input type="date" v-model="generalInterestConfig.startDate" class="ic-input" />
        </div>
        <div class="ic-form-field">
          <label>截止日（留空=计算日）</label>
          <input type="date" v-model="generalInterestConfig.endDate" class="ic-input" />
        </div>
      </div>
      <div class="ic-pattern-bar" v-if="judgmentPatterns.length > 0">
        <span class="ic-pattern-label">快捷模板：</span>
        <button v-for="pat in judgmentPatterns" :key="pat.code" class="btn-pattern"
          :class="{ active: generalInterestConfig.judgmentPatternCode === pat.code }"
          @click="emit('applyPatternToGeneral', pat)" :title="pat.description || pat.label">
          {{ pat.label }}
        </button>
      </div>
    </div>

    <!-- ② 加倍部分债务利息 + 迟延起算配置（融合） -->
    <div class="ic-rate-block ic-rate-block--double">
      <h3 class="ic-rate-block__title">⚖️ 加倍部分债务利息</h3>
      <div class="ic-rate-block__hint">法释〔2014〕8号 · 法定固定利率，不可修改</div>
      <div class="ic-double-info">
        <div class="ic-double-row">
          <span class="ic-double-label">日利率</span>
          <span class="ic-double-value">万分之 {{ DOUBLE_INTEREST_DAILY_RATE }}</span>
          <span class="ic-double-note">（≈ 年化 {{ (DOUBLE_INTEREST_DAILY_RATE / 10000 * 365 * 100).toFixed(2) }}%）</span>
        </div>
        <div class="ic-double-row">
          <span class="ic-double-label">计息基数</span>
          <span class="ic-double-value">¥{{ money(doubleBaseTotal) }}</span>
        </div>
      </div>

      <!-- 迟延起算（内嵌） -->
      <div class="ic-double-delay-cfg">
        <div class="ic-delay-row">
          <label class="ic-radio-label">
            <input type="radio" v-model="delayStartConfig.deriveMode" value="AUTO" /> 自动推导
          </label>
          <label class="ic-radio-label">
            <input type="radio" v-model="delayStartConfig.deriveMode" value="MANUAL" /> 手工指定
          </label>
        </div>

        <div class="ic-form-grid" v-if="delayStartConfig.deriveMode === 'AUTO'">
          <div class="ic-form-field">
            <label>文书生效日</label>
            <input type="date" v-model="delayStartConfig.effectiveDate" class="ic-input" />
          </div>
          <div class="ic-form-field">
            <label>自动履行期（天）</label>
            <input type="number" v-model="delayStartConfig.autoFulfillDays" class="ic-input" min="1" max="90" />
          </div>
          <div class="ic-form-field">
            <label>履行届满日</label>
            <input type="date" v-model="delayStartConfig.fulfillmentDeadline" class="ic-input" disabled />
          </div>
          <div class="ic-form-field ic-form-field--highlight">
            <label>迟延起算日（自动推导）</label>
            <input type="date" v-model="delayStartConfig.delayStartDate" class="ic-input" disabled />
          </div>
        </div>

        <div class="ic-form-grid" v-else>
          <div class="ic-form-field">
            <label>迟延起算日</label>
            <input type="date" v-model="delayStartConfig.delayStartDate" class="ic-input" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
