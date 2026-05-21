<script setup lang="ts">

import type { SectionDef, SectionStatus } from '../../types/case-engine'

const props = defineProps<{
  sections: SectionDef[]
  activeKey: string
}>()

const emit = defineEmits<{
  jump: [sectionKey: string]
}>()

function statusIcon(status: SectionStatus): string {
  switch (status) {
    case 'COMPLETED': return '✓'
    case 'ERROR': return '!'
    case 'IN_PROGRESS': return '●'
    default: return '○'
  }
}

function statusClass(status: SectionStatus): string {
  return `nav-item--${status.toLowerCase().replace('_', '-')}`
}
</script>

<template>
  <nav class="section-navigator" aria-label="章节导航">
    <div
      v-for="section in sections"
      :key="section.key"
      class="nav-item"
      :class="[
        statusClass(section.status),
        { 'nav-item--active': activeKey === section.key }
      ]"
      role="button"
      :tabindex="0"
      :aria-current="activeKey === section.key ? 'step' : undefined"
      @click="emit('jump', section.key)"
      @keydown.enter="emit('jump', section.key)"
    >
      <span class="nav-item__indicator" :class="statusClass(section.status)">
        {{ statusIcon(section.status) }}
      </span>
      <span class="nav-item__label">{{ section.title }}</span>
      <span v-if="section.errorCount" class="nav-item__badge">{{ section.errorCount }}</span>
    </div>
  </nav>
</template>

<style scoped>
.section-navigator {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 148px;
  flex-shrink: 0;
  position: sticky;
  top: 12px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.15s;
  user-select: none;
  outline: none;
}

.nav-item:hover {
  background: rgba(10, 102, 255, 0.08);
}

.nav-item--active {
  background: var(--brand-primary-weak, #ede9fe);
}

.nav-item__indicator {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
  border: 2px solid var(--border-default, #e2e8f0);
  color: var(--text-secondary, #475569);
  background: transparent;
  transition: all 0.15s;
}

.nav-item__indicator.nav-item--completed {
  background: #22c55e;
  border-color: #22c55e;
  color: #fff;
}

.nav-item__indicator.nav-item--error {
  background: #ef4444;
  border-color: #ef4444;
  color: #fff;
}

.nav-item__indicator.nav-item--in-progress {
  border-color: var(--primary, #0a66ff);
  color: var(--primary, #0a66ff);
}

.nav-item__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #0f172a);
  flex: 1;
}

.nav-item__badge {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 10px;
  background: #ef4444;
  color: #fff;
  min-width: 18px;
  text-align: center;
}
</style>
