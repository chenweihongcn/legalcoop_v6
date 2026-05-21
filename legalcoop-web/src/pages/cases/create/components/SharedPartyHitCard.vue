<script setup lang="ts">
const props = defineProps<{
  sourceCaseNo: string
  sourceType: string
}>()

const emit = defineEmits<{
  (e: 'apply'): void
}>()
</script>

<template>
  <div class="hit-card">
    <p>命中共享主体</p>
    <p>来源案件：{{ props.sourceCaseNo }}</p>
    <p>来源类型：{{ props.sourceType }}</p>
    <button @click="emit('apply')">带入</button>
  </div>
</template>

<style scoped>
.hit-card {
  border: 1px dashed #0b5bd3;
  border-radius: 8px;
  padding: 8px;
  margin: 8px 0;
}
</style>
