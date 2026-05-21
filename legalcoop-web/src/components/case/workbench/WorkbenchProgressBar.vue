<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  title?: string
  label?: string
  note?: string
  value: number
  milestones?: string[]
}>(), {
  title: '',
  label: '',
  note: '',
  milestones: () => [],
})

const clampedValue = computed(() => Math.max(0, Math.min(100, Number(props.value) || 0)))
</script>

<template>
  <section class="wb-progress-bar">
    <div v-if="props.title || props.label || props.note" class="wb-progress-bar__head">
      <p v-if="props.title" class="wb-progress-bar__title">{{ props.title }}</p>
      <p v-if="props.label || props.note" class="wb-progress-bar__meta">
        <template v-if="props.label">当前阶段：<span>{{ props.label }}</span></template>
        <template v-if="props.note">{{ props.label ? ' | ' : '' }}{{ props.note }}</template>
      </p>
    </div>

    <div
      class="wb-progress-bar__track"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="clampedValue"
    >
      <div class="wb-progress-bar__fill" :style="{ width: `${clampedValue}%` }"></div>
    </div>

    <div v-if="props.milestones.length" class="wb-progress-bar__steps">
      <span v-for="milestone in props.milestones" :key="milestone">{{ milestone }}</span>
    </div>
  </section>
</template>

<style scoped>
.wb-progress-bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wb-progress-bar__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.wb-progress-bar__title,
.wb-progress-bar__meta,
.wb-progress-bar__steps {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--wb-text-muted, #667085);
}

.wb-progress-bar__meta span {
  color: var(--wb-primary, #0f4c81);
  font-weight: 600;
}

.wb-progress-bar__track {
  height: 8px;
  border-radius: 999px;
  background: var(--wb-head-bg, #f2f4f7);
  overflow: hidden;
}

.wb-progress-bar__fill {
  height: 100%;
  border-radius: 999px;
  background: var(--wb-primary, #0f4c81);
}

.wb-progress-bar__steps {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

@media (max-width: 900px) {
  .wb-progress-bar__head,
  .wb-progress-bar__steps {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>