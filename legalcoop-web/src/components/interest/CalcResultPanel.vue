<script setup lang="ts">
/**
 * CalcResultPanel — 计算结果展示 + 导出 + 历史记录
 */
import {
  type AmountCategory, type AmountValueType,
  type CalcPeriodLine, type CalcResultSummary,
  DOUBLE_INTEREST_DAILY_RATE,
} from '../../types/interest-calc'
import type { CalcRun } from '../../api/funds'
import { money } from './types'

defineProps<{
  calcResult: {
    calcScope?: string
    summary: CalcResultSummary
    delayPeriods: CalcPeriodLine[]
    generalInterestPeriods?: CalcPeriodLine[]
    doubleInterestPeriods?: CalcPeriodLine[]
    outstandingBreakdown: Array<{
      category: AmountCategory; label: string; original: number; paid: number; outstanding: number; valueType: AmountValueType
    }>
  } | null
  calcHistoryRuns: CalcRun[]
  isStandaloneToolMode: boolean
  calculating: boolean
}>()

const emit = defineEmits<{
  (e: 'exportExcel'): void
  (e: 'exportPdf'): void
  (e: 'exportCourtDoc'): void
  (e: 'copyResult'): void
  (e: 'serverCalc'): void
  (e: 'confirmRun', run: CalcRun): void
}>()
</script>

<template>
  <!-- ═══ Calculation Result ═══ -->
  <section class="ic-section ic-section--result" v-if="calcResult">
    <div class="ic-section__head">
      <h2>📊 计算结果</h2>
      <span class="ic-scope-tag" v-if="calcResult.calcScope === 'ESTIMATION'" style="background:#e0f0ff;color:#1a73e8;font-size:12px;padding:2px 8px;border-radius:4px;margin-left:8px">统一测算口径</span>
      <span class="ic-scope-tag" v-else-if="calcResult.calcScope === 'EXECUTION'" style="background:#fff3e0;color:#e65100;font-size:12px;padding:2px 8px;border-radius:4px;margin-left:8px">迟延履行法定口径</span>
      <span class="ic-asof">截止 {{ calcResult.summary.asOfDate }}</span>
      <span class="ic-estimate-tag" v-if="calcResult.summary.hasEstimates">含预估</span>
    </div>

    <!-- Summary cards -->
    <div class="ic-result-grid">
      <div class="ic-result-card">
        <span class="rc-label">本金</span>
        <span class="rc-value">¥{{ money(calcResult.summary.principalTotal) }}</span>
      </div>
      <div class="ic-result-card" v-if="calcResult.summary.generalInterestTotal > 0">
        <span class="rc-label">一般利息（录入）</span>
        <span class="rc-value">¥{{ money(calcResult.summary.generalInterestTotal) }}</span>
      </div>
      <div class="ic-result-card" v-if="calcResult.summary.penaltyTotal > 0">
        <span class="rc-label">违约金</span>
        <span class="rc-value">¥{{ money(calcResult.summary.penaltyTotal) }}</span>
      </div>
      <div class="ic-result-card" v-if="calcResult.summary.feesTotal > 0">
        <span class="rc-label">费用合计</span>
        <span class="rc-value">¥{{ money(calcResult.summary.feesTotal) }}</span>
      </div>
      <div class="ic-result-card ic-result-card--general-interest" v-if="(calcResult.summary.generalDebtInterestTotal || 0) > 0">
        <span class="rc-label">一般债务利息</span>
        <span class="rc-value">¥{{ money(calcResult.summary.generalDebtInterestTotal || 0) }}</span>
      </div>
      <div class="ic-result-card ic-result-card--double-interest" v-if="(calcResult.summary.doubleInterestTotal || 0) > 0">
        <span class="rc-label">加倍部分利息</span>
        <span class="rc-value">¥{{ money(calcResult.summary.doubleInterestTotal || 0) }}</span>
      </div>
      <div class="ic-result-card ic-result-card--delay" v-if="calcResult.summary.delayInterestTotal > 0">
        <span class="rc-label">迟延利息合计</span>
        <span class="rc-value">¥{{ money(calcResult.summary.delayInterestTotal) }}</span>
      </div>
      <div class="ic-result-card ic-result-card--grand">
        <span class="rc-label">总应收</span>
        <span class="rc-value">¥{{ money(calcResult.summary.grandTotal) }}</span>
      </div>
      <div class="ic-result-card ic-result-card--paid" v-if="calcResult.summary.totalPaid > 0">
        <span class="rc-label">已回款</span>
        <span class="rc-value">¥{{ money(calcResult.summary.totalPaid) }}</span>
      </div>
      <div class="ic-result-card ic-result-card--outstanding">
        <span class="rc-label">剩余未清</span>
        <span class="rc-value">¥{{ money(calcResult.summary.outstandingTotal) }}</span>
      </div>
    </div>

    <!-- 一般债务利息 timeline -->
    <div class="ic-delay-table" v-if="(calcResult.generalInterestPeriods || []).length > 0">
      <h3>一般债务利息 · 时间轴明细</h3>
      <table class="ic-table">
        <thead>
          <tr>
            <th>期间</th>
            <th>天数</th>
            <th>计息基数</th>
            <th>日利率</th>
            <th>年化(%)</th>
            <th>利息</th>
            <th>备注</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, i) in calcResult.generalInterestPeriods" :key="'g'+i"
              :class="{ 'compound-row': p.days === 0 && p.interestAmount === 0, 'overdue-row': (p.eventNote || '').includes('逾期') }">
            <td v-if="p.days === 0 && p.interestAmount === 0" colspan="7" class="compound-note">{{ p.eventNote || '' }}</td>
            <template v-else>
              <td>{{ p.periodStart }} ~ {{ p.periodEnd }}</td>
              <td>{{ p.days }}</td>
              <td>¥{{ money(p.baseAmount) }}</td>
              <td>{{ p.dailyRate > 0 ? (p.dailyRate * 10000).toFixed(2) + '‱' : '-' }}</td>
              <td>{{ p.dailyRate > 0 ? (p.dailyRate * 365 * 100).toFixed(2) : '-' }}</td>
              <td>¥{{ money(p.interestAmount) }}</td>
              <td>{{ p.eventNote || '' }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 加倍部分债务利息 timeline -->
    <div class="ic-delay-table" v-if="(calcResult.doubleInterestPeriods || []).length > 0">
      <h3>加倍部分债务利息 · 时间轴明细（日万分之{{ DOUBLE_INTEREST_DAILY_RATE }}）</h3>
      <table class="ic-table">
        <thead>
          <tr>
            <th>期间</th>
            <th>天数</th>
            <th>计息基数</th>
            <th>日利率</th>
            <th>利息</th>
            <th>备注</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, i) in calcResult.doubleInterestPeriods" :key="'d'+i" :class="{ paused: p.dailyRate === 0 }">
            <td>{{ p.periodStart }} ~ {{ p.periodEnd }}</td>
            <td>{{ p.days }}</td>
            <td>¥{{ money(p.baseAmount) }}</td>
            <td>{{ p.dailyRate > 0 ? (p.dailyRate * 10000).toFixed(2) + '‱' : '-' }}</td>
            <td>¥{{ money(p.interestAmount) }}</td>
            <td>{{ p.eventNote || '' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Legacy combined timeline (fallback if no split data) -->
    <div class="ic-delay-table" v-if="calcResult.delayPeriods.length > 0 && !(calcResult.generalInterestPeriods || []).length && !(calcResult.doubleInterestPeriods || []).length">
      <h3>迟延履行利息 · 时间轴明细</h3>
      <table class="ic-table">
        <thead>
          <tr>
            <th>期间</th>
            <th>天数</th>
            <th>计息基数</th>
            <th>日利率</th>
            <th>利息</th>
            <th>备注</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, i) in calcResult.delayPeriods" :key="i" :class="{ paused: p.eventNote }">
            <td>{{ p.periodStart }} ~ {{ p.periodEnd }}</td>
            <td>{{ p.days }}</td>
            <td>¥{{ money(p.baseAmount) }}</td>
            <td>{{ p.dailyRate > 0 ? (p.dailyRate * 10000).toFixed(2) + '‱' : '-' }}</td>
            <td>¥{{ money(p.interestAmount) }}</td>
            <td>{{ p.eventNote || '' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Outstanding breakdown -->
    <div class="ic-breakdown" v-if="calcResult.outstandingBreakdown.length > 0">
      <h3>各项剩余明细</h3>
      <table class="ic-table">
        <thead>
          <tr>
            <th>项目</th>
            <th>原始金额</th>
            <th>已冲抵</th>
            <th>剩余</th>
            <th>类型</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(b, i) in calcResult.outstandingBreakdown" :key="i">
            <td>{{ b.label }}</td>
            <td>¥{{ money(b.original) }}</td>
            <td>{{ b.paid > 0 ? '¥' + money(b.paid) : '-' }}</td>
            <td :class="{ highlight: b.outstanding > 0 }">¥{{ money(b.outstanding) }}</td>
            <td><span class="vtype-tag" :class="b.valueType.toLowerCase()">{{ b.valueType === 'EXACT' ? '准确' : '预估' }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Action Bar -->
    <div class="ic-action-bar">
      <div class="ic-action-bar__left">
        <button class="ic-btn ic-btn--secondary" @click="emit('exportExcel')" :disabled="!calcResult">
          <span class="ic-btn__icon">📊</span> 导出 Excel
        </button>
        <button class="ic-btn ic-btn--secondary" @click="emit('exportPdf')" :disabled="!calcResult">
          <span class="ic-btn__icon">🖨</span> 打印 / PDF
        </button>
        <button class="ic-btn ic-btn--secondary ic-btn--court" @click="emit('exportCourtDoc')" :disabled="!calcResult">
          <span class="ic-btn__icon">⚖</span> 法院计算书
        </button>
        <button class="ic-btn ic-btn--text" @click="emit('copyResult')" :disabled="!calcResult">
          <span class="ic-btn__icon">📋</span> 复制汇总
        </button>
      </div>
      <button v-if="!isStandaloneToolMode" class="ic-btn ic-btn--primary" @click="emit('serverCalc')" :disabled="calculating || !calcResult">
        <span class="ic-btn__icon">📥</span> 服务端计算并存档
      </button>
    </div>
  </section>

  <!-- ═══ Calc History ═══ -->
  <section class="ic-section ic-section--history" v-if="!isStandaloneToolMode && calcHistoryRuns.length > 0">
    <div class="ic-section__head">
      <h2>📋 历史计算记录</h2>
    </div>
    <div class="ic-history-list">
      <div v-for="run in calcHistoryRuns.slice(0, 10)" :key="run.id" class="ic-history-card">
        <span class="hc-date">{{ run.calcDate }}</span>
        <span class="hc-status" :class="run.status.toLowerCase()">{{ run.status === 'CONFIRMED' ? '已确认' : '草稿' }}</span>
        <span class="hc-total">总计 ¥{{ money(run.grandTotal) }}</span>
        <span class="hc-outstanding">未清 ¥{{ money(run.grandTotal - run.totalPaid) }}</span>
        <button v-if="run.status === 'PREVIEW'" class="ic-btn ic-btn--secondary hc-confirm-btn" @click="emit('confirmRun', run)">确认</button>
      </div>
    </div>
  </section>
</template>
