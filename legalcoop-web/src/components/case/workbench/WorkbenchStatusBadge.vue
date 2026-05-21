<script setup lang="ts">
import type { WorkbenchBadgeTone } from './workbenchShared'

const props = withDefaults(defineProps<{
  tone?: WorkbenchBadgeTone
  label: string
}>(), {
  tone: 'gray',
})
</script>

<template>
  <span class="wb-status-badge" :class="`wb-status-badge--${props.tone}`">{{ props.label }}</span>
</template>

<style scoped>
.wb-status-badge {
  display: inline-flex;
  align-items: center;
  min-height: 20px;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 600;
  white-space: nowrap;
  color: var(--wb-text-body, #344054);
  background: var(--wb-head-bg, #f2f4f7);
}

.wb-status-badge--primary {
  color: var(--wb-primary, #0f4c81);
  background: rgba(15, 76, 129, 0.1);
}

.wb-status-badge--success {
  color: var(--wb-success, #00875a);
  background: rgba(0, 135, 90, 0.1);
}

.wb-status-badge--warning {
  color: var(--wb-warning, #ff8c00);
  background: rgba(255, 140, 0, 0.12);
}

.wb-status-badge--danger {
  color: var(--wb-danger, #de350b);
  background: rgba(222, 53, 11, 0.1);
}

.wb-status-badge--info {
  color: var(--wb-info, #0065ff);
  background: rgba(0, 101, 255, 0.1);
}
</style>