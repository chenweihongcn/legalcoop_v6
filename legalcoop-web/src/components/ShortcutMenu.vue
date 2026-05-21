<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

type ShortcutAction = 'interest-tool' | 'case-create'

const emit = defineEmits<{
  (e: 'select', action: ShortcutAction): void
}>()

const open = ref(false)
const menuRef = ref<HTMLElement | null>(null)

function toggleOpen() {
  open.value = !open.value
}

function selectAction(action: ShortcutAction) {
  emit('select', action)
  open.value = false
}

function onDocClick(e: MouseEvent) {
  if (!open.value) return
  const target = e.target as Node
  if (menuRef.value && !menuRef.value.contains(target)) {
    open.value = false
  }
}

function onDocKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}

onMounted(() => {
  document.addEventListener('mousedown', onDocClick)
  document.addEventListener('keydown', onDocKeydown)
})

onUnmounted(() => {
  document.removeEventListener('mousedown', onDocClick)
  document.removeEventListener('keydown', onDocKeydown)
})
</script>

<template>
  <div class="shortcut" ref="menuRef">
    <button class="shortcut-trigger" @click="toggleOpen" :aria-expanded="open" title="快捷工作">
      ⚡ 快捷工作
      <span class="caret" :class="{ open }">▾</span>
    </button>

    <div v-if="open" class="shortcut-menu" @click.stop>
      <button class="shortcut-item" @click="selectAction('interest-tool')">
        📈 利息计算引擎
      </button>
      <button class="shortcut-item" @click="selectAction('case-create')">
        ➕ 新建案件
      </button>
    </div>
  </div>
</template>

<style scoped>
.shortcut {
  position: relative;
}

.shortcut-trigger {
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--lc-ghost-border);
  border-radius: 4px;
  background: var(--lc-surface-lowest);
  color: var(--lc-on-surface);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: all 0.15s;
}

.shortcut-trigger:hover {
  border-color: var(--lc-primary);
  color: var(--lc-primary);
}

.caret {
  font-size: 11px;
  transition: transform 0.15s;
}

.caret.open {
  transform: rotate(180deg);
}

.shortcut-menu {
  position: absolute;
  top: 38px;
  right: 0;
  width: 180px;
  background: var(--lc-surface-lowest);
  border: 1px solid var(--lc-ghost-border);
  border-radius: 4px;
  box-shadow: var(--lc-ambient-shadow);
  z-index: 120;
  padding: 6px;
}

.shortcut-item {
  width: 100%;
  border: none;
  background: transparent;
  border-radius: 4px;
  text-align: left;
  padding: 8px 10px;
  font-size: 12px;
  color: var(--lc-on-surface);
  cursor: pointer;
}

.shortcut-item:hover {
  background: var(--lc-surface-low);
  color: var(--lc-primary);
}
</style>
