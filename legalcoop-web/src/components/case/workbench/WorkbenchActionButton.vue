<script setup lang="ts">
const props = withDefaults(defineProps<{
  label?: string
  type?: 'button' | 'submit' | 'reset'
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'text'
  size?: 'sm' | 'md'
  block?: boolean
  disabled?: boolean
}>(), {
  label: '',
  type: 'button',
  variant: 'primary',
  size: 'md',
  block: false,
  disabled: false,
})
</script>

<template>
  <button
    class="wb-action-btn"
    :class="[
      `wb-action-btn--${props.variant}`,
      `wb-action-btn--${props.size}`,
      props.block ? 'wb-action-btn--block' : '',
    ]"
    :type="props.type"
    :disabled="props.disabled"
  >
    <slot>{{ props.label }}</slot>
  </button>
</template>

<style scoped>
.wb-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--wb-action-text, var(--wb-text-body, #344054));
  font-size: 13px;
  line-height: 1;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, opacity 0.16s ease;
}

.wb-action-btn:focus-visible {
  outline: 2px solid rgba(15, 76, 129, 0.18);
  outline-offset: 2px;
}

.wb-action-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.wb-action-btn--sm {
  min-height: 28px;
  padding-inline: 10px;
  font-size: 12px;
}

.wb-action-btn--md {
  min-height: 32px;
}

.wb-action-btn--block {
  width: 100%;
}

.wb-action-btn--primary {
  background: var(--wb-primary, #0f4c81);
  color: #ffffff;
}

.wb-action-btn--primary:hover:not(:disabled) {
  background: var(--wb-primary-strong, #0a3a65);
}

.wb-action-btn--secondary,
.wb-action-btn--ghost {
  border-color: var(--wb-border, #e4e7ec);
  background: var(--wb-content-surface, #ffffff);
}

.wb-action-btn--secondary:hover:not(:disabled),
.wb-action-btn--ghost:hover:not(:disabled) {
  background: var(--wb-row-hover, #f9fafb);
}

.wb-action-btn--secondary {
  color: var(--wb-text-body, #344054);
}

.wb-action-btn--ghost {
  color: var(--wb-text-muted, #667085);
}

.wb-action-btn--danger {
  background: var(--wb-danger, #de350b);
  color: #ffffff;
}

.wb-action-btn--danger:hover:not(:disabled) {
  background: #c72d08;
}

.wb-action-btn--text {
  padding-inline: 0;
  border-color: transparent;
  color: var(--wb-primary, #0f4c81);
}

.wb-action-btn--text:hover:not(:disabled) {
  color: var(--wb-primary-strong, #0a3a65);
}
</style>