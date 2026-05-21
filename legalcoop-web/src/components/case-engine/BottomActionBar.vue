<script setup lang="ts">
import type { DraftSaveState } from '../../types/case-engine'

const props = withDefaults(defineProps<{
  draftState: DraftSaveState
  lastSavedAt?: string
  hasValidationError: boolean
  blockingErrorCount: number
  disableSubmit?: boolean
  showConfigAction?: boolean
}>(), {
  disableSubmit: false,
  showConfigAction: true,
})

const emit = defineEmits<{
  saveDraft: []
  deleteDraft: []
  openCheckout: []
  unlockConfig: []
}>()

function draftStateLabel(state: DraftSaveState): string {
  const map: Record<DraftSaveState, string> = {
    IDLE: '未保存',
    SAVING: '保存中...',
    SAVED: '已保存',
    CONFLICT: '版本冲突',
    FAILED: '保存失败',
  }
  return map[state] || state
}

function draftStateClass(state: DraftSaveState): string {
  if (state === 'SAVED') return 'status--saved'
  if (state === 'SAVING') return 'status--saving'
  if (state === 'CONFLICT' || state === 'FAILED') return 'status--error'
  return ''
}
</script>

<template>
  <div class="bottom-action-bar">
    <div class="bottom-action-bar__left">
      <span class="draft-status" :class="draftStateClass(draftState)">
        {{ draftStateLabel(draftState) }}
      </span>
      <span v-if="lastSavedAt" class="draft-time">{{ lastSavedAt }}</span>
      <span v-if="hasValidationError" class="validation-hint">
        {{ blockingErrorCount }} 个章节有错误
      </span>
    </div>

    <div class="bottom-action-bar__right">
      <button v-if="showConfigAction" class="bar-btn bar-btn--text" @click="emit('unlockConfig')">
        返回配置
      </button>
      <button class="bar-btn bar-btn--ghost" @click="emit('saveDraft')">
        保存草稿
      </button>
      <button
        class="bar-btn bar-btn--primary"
        :disabled="disableSubmit || hasValidationError"
        @click="emit('openCheckout')"
      >
        完成填报，预览并创建案件
      </button>
    </div>
  </div>
</template>

<style scoped>
.bottom-action-bar {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 24px;
  background: var(--surface-container-low, #f0f3ff);
  box-shadow: 0 -8px 24px rgba(17, 28, 45, 0.04);
  border-radius: 0 0 6px 6px;
  z-index: 20;
}

.bottom-action-bar__left {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--text-secondary, #475569);
}

.draft-status {
  font-weight: 600;
}

.status--saved { color: #22c55e; }
.status--saving { color: var(--brand-primary, #6d28d9); }
.status--error { color: #ef4444; }

.draft-time {
  color: var(--text-secondary, #475569);
}

.validation-hint {
  color: #ef4444;
  font-weight: 600;
}

.bottom-action-bar__right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.bar-btn {
  padding: 10px 20px;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s;
  border: none;
}

.bar-btn--text {
  background: none;
  color: var(--text-secondary, #475569);
}

.bar-btn--text:hover {
  color: var(--text-primary, #0f172a);
}

.bar-btn--ghost {
  background: var(--surface-container-lowest, #ffffff);
  border: 1px solid rgba(196, 197, 217, 0.15);
  color: var(--text-primary, #0f172a);
}

.bar-btn--ghost:hover {
  border-color: rgba(0, 55, 208, 0.35);
  color: var(--primary, #0037d0);
}

.bar-btn--primary {
  background: linear-gradient(135deg, #0037d0 0%, #1b4dff 100%);
  color: #fff;
  box-shadow: 0 8px 24px rgba(17, 28, 45, 0.04);
}

.bar-btn--primary:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 10px 28px rgba(17, 28, 45, 0.08);
}

.bar-btn--primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
}
</style>
