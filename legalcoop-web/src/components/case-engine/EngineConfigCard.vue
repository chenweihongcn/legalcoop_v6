<script setup lang="ts">
import { computed } from 'vue'
import type { CardState } from '../../types/case-engine'

const props = withDefaults(defineProps<{
  code: string
  title: string
  description?: string
  tags?: string[]
  icon?: string
  selected?: boolean
  disabled?: boolean
  disabledReason?: string
}>(), {
  selected: false,
  disabled: false,
})

const emit = defineEmits<{
  select: [code: string]
}>()

const cardState = computed<CardState>(() => {
  if (props.disabled) return 'disabled'
  if (props.selected) return 'selected'
  return 'default'
})

function handleClick() {
  if (props.disabled) return
  emit('select', props.code)
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    handleClick()
  }
}
</script>

<template>
  <div
    class="engine-card"
    :class="[cardState, { 'engine-card--selected': selected }]"
    :tabindex="disabled ? -1 : 0"
    role="option"
    :aria-selected="selected"
    :aria-disabled="disabled"
    :title="disabled ? disabledReason : undefined"
    @click="handleClick"
    @keydown="handleKeydown"
  >
    <!-- Icon -->
    <div v-if="icon" class="engine-card__icon" :class="{ 'engine-card__icon--selected': selected }">
      <span class="engine-card__icon-char">{{ icon }}</span>
    </div>

    <!-- Content -->
    <div class="engine-card__body">
      <div class="engine-card__title">{{ title }}</div>
      <div v-if="description" class="engine-card__desc">{{ description }}</div>
      <div v-if="tags?.length" class="engine-card__tags">
        <span v-for="tag in tags" :key="tag" class="engine-card__tag">{{ tag }}</span>
      </div>
    </div>

    <!-- Check ribbon -->
    <div v-if="selected" class="engine-card__ribbon" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M6 10l3 3 5-6" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>

    <!-- Disabled overlay -->
    <div v-if="disabled" class="engine-card__disabled-overlay">
      <span v-if="disabledReason" class="engine-card__disabled-tip">{{ disabledReason }}</span>
    </div>
  </div>
</template>

<style scoped>
.engine-card {
  position: relative;
  display: flex;
  gap: 14px;
  align-items: flex-start;
  padding: 18px 20px;
  border: 1px solid rgba(196, 197, 217, 0.15);
  border-radius: 6px;
  background: var(--surface-container-lowest, #ffffff);
  cursor: pointer;
  transition: all 0.15s cubic-bezier(0.2, 0.8, 0.2, 1);
  box-shadow: 0 8px 24px rgba(17, 28, 45, 0.04);
  user-select: none;
  outline: none;
}

.engine-card:hover:not(.disabled) {
  border-color: rgba(0, 55, 208, 0.25);
  transform: translateY(-2px);
  background: var(--surface-container-high, #dfe8ff);
}

.engine-card:focus-visible:not(.disabled) {
  border-color: var(--primary, #0037d0);
  box-shadow: 0 0 0 2px rgba(0, 55, 208, 0.2);
}

.engine-card--selected {
  border-color: rgba(0, 55, 208, 0.45);
  background: var(--surface-container-high, #dfe8ff);
  box-shadow: 0 8px 24px rgba(17, 28, 45, 0.04);
}

.engine-card.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.engine-card__icon {
  width: 44px;
  height: 44px;
  border-radius: 6px;
  background: var(--surface-container-low, #f0f3ff);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.18s;
}

.engine-card__icon--selected {
  background: var(--primary, #0037d0);
}

.engine-card__icon-char {
  font-size: 20px;
  font-weight: 800;
  color: var(--primary, #0037d0);
  line-height: 1;
}

.engine-card__icon--selected .engine-card__icon-char {
  color: #fff;
}

.engine-card__body {
  flex: 1;
  min-width: 0;
}

.engine-card__title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary, #0f172a);
  line-height: 1.3;
}

.engine-card__desc {
  font-size: 13px;
  color: var(--text-secondary, #475569);
  margin-top: 4px;
  line-height: 1.5;
}

.engine-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.engine-card__tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--surface-container-low, #f0f3ff);
  color: var(--primary, #0037d0);
  font-weight: 600;
}

.engine-card__ribbon {
  position: absolute;
  top: -1px;
  right: -1px;
  width: 32px;
  height: 32px;
  background: var(--primary, #0037d0);
  border-radius: 0 6px 0 6px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.engine-card__disabled-overlay {
  position: absolute;
  inset: 0;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.engine-card__disabled-tip {
  font-size: 11px;
  color: var(--text-secondary, #475569);
  background: rgba(255, 255, 255, 0.85);
  padding: 4px 10px;
  border-radius: 6px;
}
</style>
