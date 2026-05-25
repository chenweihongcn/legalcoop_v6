<script setup lang="ts">
const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

function goWorkbench() {
  emit('navigate', 'workbench')
}
</script>

<template>
  <section class="overview-tab-placeholder">
    <header class="placeholder-header">
      <h3>案件中心概览</h3>
      <span>项目ID：{{ props.caseId }}</span>
    </header>

    <p class="placeholder-text">
      总览模块已进入重构阶段，当前提供兼容占位以保证项目详情主流程可用。
    </p>

    <button type="button" class="placeholder-btn" @click="goWorkbench">
      前往工作台
    </button>
  </section>
</template>

<style scoped>
.overview-tab-placeholder {
  background: var(--surface-container-lowest, #fff);
  border: 1px solid var(--border-default, rgba(196, 197, 217, 0.15));
  border-radius: 6px;
  padding: 16px;
}

.placeholder-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  color: var(--text-primary, #111c2d);
}

.placeholder-header h3 {
  margin: 0;
  font-size: 16px;
}

.placeholder-header span {
  font-size: 12px;
  color: var(--text-secondary, #4f6382);
}

.placeholder-text {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--text-secondary, #4f6382);
}

.placeholder-btn {
  height: 32px;
  border-radius: 4px;
  border: none;
  padding: 0 12px;
  color: #fff;
  background: var(--button-primary-bg, linear-gradient(135deg, #0a66ff 0%, #39a7ff 100%));
  cursor: pointer;
}
</style>
