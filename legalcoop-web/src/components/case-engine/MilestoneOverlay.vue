<script setup lang="ts">
import { onUnmounted, watch } from 'vue'
import type { CaseType, MilestoneData } from '../../types/case-engine'
import { getStageLabel } from '../../config/caseTypeLabels'

const props = withDefaults(defineProps<{
  visible: boolean
  data: MilestoneData | null
  autoNavigateMs?: number
}>(), {
  autoNavigateMs: 2500,
})

const emit = defineEmits<{
  finish: []
  skip: []
}>()

let timer: ReturnType<typeof setTimeout> | null = null

function clearTimer() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
}

watch(
  () => [props.visible, props.autoNavigateMs, props.data?.caseNo],
  ([visible, ms]) => {
    clearTimer()
    if (visible && typeof ms === 'number' && ms > 0) {
      timer = setTimeout(() => emit('finish'), ms)
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  clearTimer()
})

function typeLabel(t: CaseType): string {
  if (t === 'FULL_PROCESS') return '全流程代理'
  if (t === 'STAGE_PROCESS') return '阶段代理'
  return '单一事项'
}

function stageOrItemLabel(raw: string): string {
  const value = String(raw || '').trim()
  if (!value) return ''
  return /^[A-Z0-9_]+$/.test(value) ? getStageLabel(value) : value
}
</script>

<template>
  <Transition name="milestone">
    <div v-if="visible && data" class="milestone-overlay">
      <div class="milestone-card">
        <div class="milestone-icon">✅</div>
        <h2 class="milestone-title">案件已立项</h2>
        <div class="milestone-no">案件编号：{{ data.caseNo }}</div>
        <div class="milestone-meta">
          {{ typeLabel(data.caseType) }} · {{ stageOrItemLabel(data.stageOrItem) }}
        </div>

        <div class="milestone-results">
          <div v-if="data.initializedTasks > 0" class="milestone-result">
            📋 {{ data.initializedTasks }} 项首批待办任务
          </div>
          <div v-if="data.battleCenterReady" class="milestone-result">
            🏠 作战中心已就绪
          </div>
        </div>

        <div class="milestone-progress">
          正在跳转...
        </div>

        <button type="button" class="milestone-skip" @click="emit('skip')">
          立即前往
        </button>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.milestone-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(15, 23, 42, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
}

.milestone-card {
  background: var(--surface-container-lowest, #ffffff);
  border-radius: 6px;
  padding: 48px 56px;
  text-align: center;
  max-width: 420px;
  box-shadow: 0 0 24px rgba(17, 28, 45, 0.04);
}

.milestone-icon {
  font-size: 48px;
  margin-bottom: 16px;
}

.milestone-title {
  margin: 0 0 8px;
  font-size: 24px;
  font-weight: 800;
  color: var(--text-primary, #0f172a);
}

.milestone-no {
  font-size: 14px;
  color: var(--primary, #0037d0);
  font-weight: 600;
  margin-bottom: 4px;
}

.milestone-meta {
  font-size: 13px;
  color: var(--text-secondary, #475569);
  margin-bottom: 24px;
}

.milestone-results {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 24px;
}

.milestone-result {
  font-size: 14px;
  color: var(--text-primary, #0f172a);
}

.milestone-progress {
  font-size: 12px;
  color: var(--text-secondary, #475569);
  margin-bottom: 12px;
}

.milestone-skip {
  background: none;
  border: none;
  color: var(--primary, #0037d0);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  padding: 6px 16px;
  border-radius: 4px;
  transition: background 0.15s;
}

.milestone-skip:hover {
  background: var(--surface-container-high, #dfe8ff);
}

/* Transition */
.milestone-enter-active {
  transition: all 0.32s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.milestone-leave-active {
  transition: all 0.22s ease-in;
}

.milestone-enter-from {
  opacity: 0;
}

.milestone-enter-from .milestone-card {
  transform: scale(0.9);
}

.milestone-leave-to {
  opacity: 0;
}
</style>
