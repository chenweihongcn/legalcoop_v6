<script setup lang="ts">
defineProps<{
  summaryText: string
  locked: boolean
}>()

const emit = defineEmits<{
  unlock: []
}>()

function handleUnlock() {
  emit('unlock')
}
</script>

<template>
  <div class="config-summary-bar" :class="{ locked }">
    <div class="config-summary-bar__icon">🔒</div>
    <div class="config-summary-bar__text">{{ summaryText }}</div>
    <button class="config-summary-bar__unlock" @click="handleUnlock">
      解锁重新配置
    </button>
  </div>
</template>

<style scoped>
.config-summary-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  background: var(--surface-container-low, #f0f3ff);
  border-radius: 6px;
  margin-bottom: 20px;
}

.config-summary-bar__icon {
  font-size: 16px;
  flex-shrink: 0;
}

.config-summary-bar__text {
  flex: 1;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary, #0f172a);
}

.config-summary-bar__unlock {
  background: var(--surface-container-lowest, #ffffff);
  border: 1px solid rgba(196, 197, 217, 0.15);
  border-radius: 4px;
  padding: 6px 14px;
  font-size: 12px;
  font-weight: 600;
  color: var(--primary, #0037d0);
  cursor: pointer;
  transition: all 0.15s;
  white-space: nowrap;
}

.config-summary-bar__unlock:hover {
  background: var(--surface-container-high, #dfe8ff);
  color: var(--primary, #0037d0);
}
</style>
