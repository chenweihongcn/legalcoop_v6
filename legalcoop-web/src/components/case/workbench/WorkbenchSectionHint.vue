<script setup lang="ts">
defineProps<{
  text: string
}>()
</script>

<template>
  <p class="wb-section-hint">{{ text }}</p>
</template>

<style scoped>
.wb-section-hint {
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--wb-text-muted, #667085);
}
</style>