<script setup lang="ts">
import WorkbenchActionButton from './WorkbenchActionButton.vue'

const props = withDefaults(defineProps<{
  kicker?: string
  title: string
  description?: string
  actionLabel?: string
}>(), {
  kicker: '',
  description: '',
  actionLabel: '',
})

const emit = defineEmits<{
  (e: 'action'): void
}>()
</script>

<template>
  <section class="wbss-shell">
    <header class="wbss-head">
      <div class="wbss-copy">
        <div v-if="props.kicker" class="wbss-kicker">{{ props.kicker }}</div>
        <h3 class="wbss-title">{{ props.title }}</h3>
        <p v-if="props.description" class="wbss-description">{{ props.description }}</p>
      </div>
      <WorkbenchActionButton
        v-if="props.actionLabel"
        class="wbss-action"
        :label="props.actionLabel"
        variant="text"
        size="sm"
        @click="emit('action')"
      />
    </header>
    <div class="wbss-body">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.wbss-shell {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border-radius: var(--radius-medium, 6px);
  background: var(--surface-container-lowest, #ffffff);
  box-shadow: var(--shadow-ambient, 0 0 24px rgba(17, 28, 45, 0.04));
}

.wbss-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.wbss-copy {
  min-width: 0;
}

.wbss-kicker {
  font-size: 0.6875rem;
  font-weight: 700;
  color: var(--text-secondary, #4f6382);
  letter-spacing: var(--ops-letter-spacing-label, 0.05px);
  text-transform: uppercase;
}

.wbss-title {
  margin: 2px 0 0;
  font-size: 1rem;
  line-height: 1.4;
  font-weight: 800;
  color: var(--on-surface, #111c2d);
}

.wbss-description {
  margin: 6px 0 0;
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--text-secondary, #4f6382);
}

.wbss-action {
  white-space: nowrap;
}

.wbss-body {
  min-width: 0;
}

@media (max-width: 900px) {
  .wbss-head {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
