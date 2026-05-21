<script setup lang="ts">
import WorkbenchActionButton from './WorkbenchActionButton.vue'

const props = withDefaults(defineProps<{
  title: string
  description?: string
  actionLabel?: string
  actionVariant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'text'
  compact?: boolean
}>(), {
  description: '',
  actionLabel: '',
  actionVariant: 'ghost',
  compact: false,
})

const emit = defineEmits<{
  (e: 'action'): void
}>()
</script>

<template>
  <div class="wb-empty-state" :class="props.compact ? 'wb-empty-state--compact' : ''">
    <div class="wb-empty-state__icon" aria-hidden="true"></div>
    <div class="wb-empty-state__copy">
      <p class="wb-empty-state__title">{{ props.title }}</p>
      <p v-if="props.description" class="wb-empty-state__description">{{ props.description }}</p>
    </div>
    <WorkbenchActionButton
      v-if="props.actionLabel"
      :label="props.actionLabel"
      :variant="props.actionVariant"
      size="sm"
      @click="emit('action')"
    />
  </div>
</template>

<style scoped>
.wb-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px 12px;
  text-align: center;
}

.wb-empty-state--compact {
  padding: 14px 8px;
  gap: 6px;
}

.wb-empty-state__icon {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  border: 1px solid var(--wb-border, #e4e7ec);
  background: radial-gradient(circle at 50% 50%, rgba(15, 76, 129, 0.12) 0 36%, transparent 37% 100%), var(--wb-empty-icon-bg, #eef3f8);
}

.wb-empty-state__copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 520px;
}

.wb-empty-state__title {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  font-weight: 600;
  color: var(--wb-empty-title, var(--wb-text-body, #344054));
}

.wb-empty-state__description {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--wb-empty-description, var(--wb-text-muted, #667085));
}
</style>