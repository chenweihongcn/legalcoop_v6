<script setup lang="ts">
import { useBusinessBackNav } from '../../composables/useBusinessBackNav'

const { backLabel, goBack } = useBusinessBackNav()
</script>

<template>
  <button type="button" class="business-back-button" :title="backLabel" @click="goBack">
    <span class="business-back-button__icon" aria-hidden="true">←</span>
    <span class="business-back-button__label">{{ backLabel }}</span>
  </button>
</template>

<style scoped>
.business-back-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  min-height: 32px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--wb-primary, var(--color-primary, #0037d0));
  font-family: 'PingFang SC', 'Manrope', sans-serif;
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  text-align: left;
}

.business-back-button:hover {
  color: var(--wb-primary-strong, #1b4dff);
}

.business-back-button:focus-visible {
  outline: 2px solid rgba(0, 55, 208, 0.18);
  outline-offset: 2px;
  border-radius: 4px;
}

.business-back-button__icon {
  flex: none;
  font-size: 0.9375rem;
}

.business-back-button__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 767px) {
  .business-back-button {
    max-width: 100%;
  }
}
</style>