<script setup lang="ts">
import WorkbenchActionButton from './WorkbenchActionButton.vue'

const props = withDefaults(defineProps<{
  id: string
  numberLabel: string
  title: string
  icon?: string
  actionLabel?: string
  defaultOpen?: boolean
}>(), {
  icon: '',
  actionLabel: '',
  defaultOpen: true,
})

const emit = defineEmits<{
  (e: 'action'): void
}>()
</script>

<template>
  <section :id="props.id" class="wb-section-block wb-ledger-scroll-anchor wb-print-surface">
    <details class="wb-section-details" :open="props.defaultOpen">
      <summary class="wb-section-summary">
        <h2 class="wb-section-title">
          <span v-if="props.icon" class="wb-section-icon">{{ props.icon }}</span>
          <span class="wb-section-number">{{ props.numberLabel }}</span>
          <span>{{ props.title }}</span>
        </h2>
        <div class="wb-section-actions wb-no-print">
          <slot name="actions">
            <WorkbenchActionButton
              v-if="props.actionLabel"
              class="wb-section-action"
              :label="props.actionLabel"
              variant="secondary"
              size="sm"
              @click.stop="emit('action')"
            />
          </slot>
        </div>
      </summary>
      <div class="wb-section-content">
        <slot />
      </div>
    </details>
  </section>
</template>

<style scoped>
.wb-section-block {
  margin-bottom: 20px;
}

.wb-section-details {
  border-radius: 8px;
  background: var(--wb-content-surface, #ffffff);
  box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04));
}

.wb-section-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 12px;
  list-style: none;
  cursor: pointer;
}

.wb-section-summary::-webkit-details-marker {
  display: none;
}

.wb-section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 16px;
  line-height: 1.4;
  font-weight: 700;
  color: var(--wb-text-strong, #101828);
}

.wb-section-icon,
.wb-section-number {
  color: var(--wb-primary, #0f4c81);
}

.wb-section-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.wb-section-action {
  flex: none;
}

.wb-section-content {
  padding: 0 16px 16px;
}

@media (max-width: 900px) {
  .wb-section-summary {
    flex-direction: column;
    align-items: flex-start;
  }

  .wb-section-content {
    padding: 0 12px 12px;
  }
}
</style>