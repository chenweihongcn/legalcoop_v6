<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { WorkbenchAnchorSection } from './workbenchShared'

const props = defineProps<{
  sections: WorkbenchAnchorSection[]
  currentSectionId: string
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
}>()

const isOpen = ref(false)
const panelRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const panelId = 'case-workbench-anchor-panel'

function closePanel() {
  isOpen.value = false
}

function togglePanel() {
  isOpen.value = !isOpen.value
}

function handleSelect(id: string) {
  emit('select', id)
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 960px)').matches) {
    closePanel()
  }
}

function handlePointerDown(event: PointerEvent) {
  if (!isOpen.value) return
  const target = event.target
  if (!(target instanceof Node)) return
  if (panelRef.value?.contains(target) || triggerRef.value?.contains(target)) return
  closePanel()
}

function handleKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') closePanel()
}

onMounted(() => {
  document.addEventListener('pointerdown', handlePointerDown, true)
  document.addEventListener('keydown', handleKeyDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handlePointerDown, true)
  document.removeEventListener('keydown', handleKeyDown)
})
</script>

<template>
  <div class="wb-anchor-shell wb-no-print">
    <button
      ref="triggerRef"
      type="button"
      class="wb-anchor-trigger wb-print-surface"
      :class="{ 'is-open': isOpen }"
      :aria-expanded="isOpen ? 'true' : 'false'"
      :aria-controls="panelId"
      :aria-label="isOpen ? '收起快速定位' : '展开快速定位'"
      :title="isOpen ? '收起快速定位' : '展开快速定位'"
      @click="togglePanel"
    >
      <span class="wb-anchor-trigger-icon">{{ isOpen ? '›' : '‹' }}</span>
    </button>

    <Transition name="wb-anchor-panel">
      <aside
        v-if="isOpen"
        :id="panelId"
        ref="panelRef"
        class="wb-anchor-panel wb-print-surface"
      >
        <p class="wb-anchor-label">快速定位</p>
        <nav class="wb-anchor-nav" aria-label="案件详情页内快速定位">
          <button
            v-for="section in props.sections"
            :key="section.id"
            class="wb-anchor-item"
            :class="{ 'is-active': props.currentSectionId === section.id }"
            type="button"
            @click="handleSelect(section.id)"
          >
            <span class="wb-anchor-icon" v-if="section.icon">{{ section.icon }}</span>
            <span>{{ section.numberLabel }} {{ section.label }}</span>
          </button>
        </nav>
      </aside>
    </Transition>
  </div>
</template>

<style scoped>
.wb-anchor-shell {
  position: fixed;
  top: 0;
  right: 0;
  z-index: 32;
}

.wb-anchor-trigger {
  position: fixed;
  top: 50%;
  right: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  min-height: 76px;
  padding: 14px 8px;
  transform: translateY(-50%);
  border: 1px solid rgba(15, 76, 129, 0.12);
  border-right: none;
  border-radius: 18px 0 0 18px;
  background: rgba(255, 255, 255, 0.92);
  color: var(--wb-text-muted, #667085);
  box-shadow: 0 10px 24px rgba(16, 24, 40, 0.08);
  cursor: pointer;
  backdrop-filter: blur(10px);
}

.wb-anchor-trigger:hover,
.wb-anchor-trigger.is-open {
  color: var(--wb-primary, #0f4c81);
  background: rgba(255, 255, 255, 0.98);
}

.wb-anchor-trigger-icon {
  font-size: 16px;
  font-weight: 700;
  line-height: 1;
}

.wb-anchor-panel {
  position: fixed;
  top: 124px;
  right: 46px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: clamp(188px, 18vw, 224px);
  max-height: calc(100vh - 156px);
  padding: 12px 10px;
  overflow: hidden;
  border-radius: 8px;
  border: 1px solid rgba(15, 76, 129, 0.08);
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 18px 36px rgba(16, 24, 40, 0.1);
  backdrop-filter: blur(12px);
}

.wb-anchor-label {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--wb-text-muted, #667085);
}

.wb-anchor-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow: auto;
}

.wb-anchor-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 7px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--wb-text-muted, #667085);
  font-size: 12px;
  line-height: 1.45;
  text-align: left;
  cursor: pointer;
}

.wb-anchor-item:hover,
.wb-anchor-item.is-active {
  background: rgba(15, 76, 129, 0.07);
  color: var(--wb-primary, #0f4c81);
  font-weight: 600;
}

.wb-anchor-icon {
  flex: none;
  margin-top: 1px;
}

.wb-anchor-panel-enter-active,
.wb-anchor-panel-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.wb-anchor-panel-enter-from,
.wb-anchor-panel-leave-to {
  opacity: 0;
  transform: translate3d(10px, 0, 0);
}

@media (max-width: 960px) {
  .wb-anchor-trigger {
    top: auto;
    right: 16px;
    bottom: 18px;
    width: 44px;
    min-height: 44px;
    padding: 0;
    transform: none;
    border-right: 1px solid rgba(15, 76, 129, 0.12);
    border-radius: 999px;
  }

  .wb-anchor-panel {
    top: auto;
    right: 16px;
    bottom: 74px;
    left: 16px;
    width: auto;
    max-height: min(52vh, 420px);
  }
}
</style>