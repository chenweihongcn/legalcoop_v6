<script setup lang="ts">
/**
 * RepaymentEventPanel — 回款冲抵 + 时间轴事件
 */
import {
  type AmountCategory,
  type RepaymentRecord,
  type TimelineEvent,
  TIMELINE_EVENT_LABELS,
} from '../../types/interest-calc'
import { money } from './types'

defineProps<{
  repayments: RepaymentRecord[]
  timelineEvents: TimelineEvent[]
  repaymentsExpanded: boolean
  timelineExpanded: boolean
  totalPaid: number
  offsetTargetOptions: Array<{ value: AmountCategory; label: string }>
}>()

const emit = defineEmits<{
  (e: 'addRepayment'): void
  (e: 'removeRepayment', index: number): void
  (e: 'addManualOffset', rep: RepaymentRecord): void
  (e: 'removeOffset', rep: RepaymentRecord, index: number): void
  (e: 'addTimelineEvent', type: string): void
  (e: 'removeTimelineEvent', index: number): void
  (e: 'update:repaymentsExpanded', value: boolean): void
  (e: 'update:timelineExpanded', value: boolean): void
}>()
</script>

<template>
  <!-- ═══ Repayments ═══ -->
  <section class="ic-section ic-section--collapsible">
    <div class="ic-section__head ic-section__head--toggle" @click="emit('update:repaymentsExpanded', !repaymentsExpanded)">
      <h2>
        <span class="ic-toggle-icon">{{ repaymentsExpanded ? '▼' : '▶' }}</span>
        💸 回款与冲抵（{{ repayments.length }} 笔）
      </h2>
      <button class="btn-add-sm" @click.stop="emit('addRepayment')">+ 新增回款</button>
    </div>

    <div v-show="repaymentsExpanded">
      <div v-if="repayments.length === 0" class="ic-empty">暂无回款记录</div>

      <div v-for="(rep, idx) in repayments" :key="rep.id" class="ic-repay-card">
        <div class="ic-repay-card__head">
          <span class="repay-seq">#{{ idx + 1 }}</span>
          <input type="date" v-model="rep.date" class="ic-input ic-input--date" />
          <div class="ic-repay-amount-group">
            <span>¥</span>
            <input type="number" v-model.number="rep.amount" class="ic-input ic-input--amount" placeholder="0.00" />
          </div>
          <select v-model="rep.offsetMode" class="ic-select ic-select--mode">
            <option value="AUTO">自动冲抵</option>
            <option value="MANUAL">手工指定</option>
          </select>
          <button class="btn-remove-sm" @click="emit('removeRepayment', idx)" title="删除">✕</button>
        </div>

        <!-- Manual offsets -->
        <div v-if="rep.offsetMode === 'MANUAL'" class="ic-offsets">
          <div v-for="(off, oi) in rep.offsets" :key="oi" class="ic-offset-row">
            <select v-model="off.target" class="ic-select ic-select--target">
              <option v-for="opt in offsetTargetOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
            <input type="number" v-model.number="off.amount" class="ic-input ic-input--amount" placeholder="冲抵金额" />
            <button class="btn-remove-sm" @click="emit('removeOffset', rep, oi)">✕</button>
          </div>
          <button class="btn-add-sm" @click="emit('addManualOffset', rep)">+ 冲抵项</button>
        </div>

        <div v-if="rep.offsetMode === 'AUTO'" class="ic-auto-hint">
          按默认顺序冲抵：诉讼费 → 保全费 → 评估费 → 律师费 → 一般利息 → 违约金 → 本金
        </div>

        <input v-model="rep.note" class="ic-input ic-input--note" placeholder="回款备注（可选）" />
      </div>

      <div class="ic-paid-total" v-if="totalPaid > 0">
        已回款合计：<b>¥{{ money(totalPaid) }}</b>
      </div>
    </div>
  </section>

  <!-- ═══ Timeline Events ═══ -->
  <section class="ic-section ic-section--collapsible">
    <div class="ic-section__head ic-section__head--toggle" @click="emit('update:timelineExpanded', !timelineExpanded)">
      <h2>
        <span class="ic-toggle-icon">{{ timelineExpanded ? '▼' : '▶' }}</span>
        📅 时间轴事件（{{ timelineEvents.length }} 笔）
      </h2>
      <button class="btn-add-sm" @click.stop="emit('addTimelineEvent', 'SUSPEND')">+ 暂停/终止</button>
    </div>

    <div v-show="timelineExpanded">
      <div v-if="timelineEvents.length === 0" class="ic-empty">暂无暂停/终止/恢复事件</div>

      <div v-for="(evt, idx) in timelineEvents" :key="evt.id" class="ic-event-card">
        <div class="ic-event-card__head">
          <select v-model="evt.type" class="ic-select">
            <option v-for="(label, key) in TIMELINE_EVENT_LABELS" :key="key" :value="key">{{ label }}</option>
          </select>
          <input type="date" v-model="evt.startDate" class="ic-input ic-input--date" placeholder="开始日" />
          <span class="ic-to">至</span>
          <input type="date" v-model="evt.endDate" class="ic-input ic-input--date" placeholder="结束日(可选)" />
          <label class="ic-check-label">
            <input type="checkbox" v-model="evt.pauseDelayInterest" />
            暂停计息
          </label>
          <button class="btn-remove-sm" @click="emit('removeTimelineEvent', idx)">✕</button>
        </div>
        <input v-model="evt.reason" class="ic-input ic-input--reason" placeholder="事件原因" />
      </div>
    </div>
  </section>
</template>
