<script setup lang="ts">
import type { SectionDef } from '../../types/case-engine'

const props = defineProps<{
  sections: SectionDef[]
  activeKey: string
}>()

const emit = defineEmits<{
  sectionVisible: [key: string]
  fieldBlur: [path: string, value: unknown]
}>()


function scrollToSection(key: string) {
  const el = document.getElementById(`section-${key}`)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

defineExpose({ scrollToSection })
</script>

<template>
  <div class="workspace-canvas" ref="canvasRef">
    <div class="canvas-sheet">
      <div
        v-for="section in sections"
        :key="section.key"
        :id="`section-${section.key}`"
        class="canvas-section"
        :class="{ 'canvas-section--active': activeKey === section.key }"
      >
        <div class="canvas-section__header">
          <h3 class="canvas-section__title">{{ section.title }}</h3>
          <span
            v-if="section.status === 'ERROR'"
            class="canvas-section__error-badge"
          >
            {{ section.errorCount || 0 }} 项需修正
          </span>
          <span
            v-else-if="section.status === 'COMPLETED'"
            class="canvas-section__done-badge"
          >
            ✓ 已完成
          </span>
        </div>

        <div class="canvas-section__body">
          <slot :name="section.key" :section="section" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.workspace-canvas {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
  background: var(--surface, #f9f9ff);
}

.canvas-sheet {
  background: var(--surface-container-lowest, #ffffff);
  border-radius: 6px;
  box-shadow: 0 0 24px rgba(17, 28, 45, 0.04);
  overflow: hidden;
}

.canvas-section {
  background: transparent;
  padding: 12px;
  transition: background-color 0.15s, border-color 0.15s;
  border-bottom: 1px solid rgba(196, 197, 217, 0.15);
  border-left: 3px solid transparent;
}

.canvas-section:last-child {
  border-bottom: none;
}

.canvas-section--active {
  background: rgba(10, 102, 255, 0.05);
  border-left-color: var(--primary, #0a66ff);
}

.canvas-section__header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 6px;
}

.canvas-section__title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary, #0f172a);
  flex: 1;
}

.canvas-section__error-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 4px;
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

.canvas-section__done-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 4px;
  background: rgba(34, 197, 94, 0.1);
  color: #22c55e;
}

.canvas-section__body {
  min-height: 40px;
}
</style>
