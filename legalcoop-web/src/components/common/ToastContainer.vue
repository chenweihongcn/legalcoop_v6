<script setup lang="ts">
import { useToast } from '../../composables/useToast'

const { items, removeToast } = useToast()

const typeClass: Record<string, string> = {
  success: 'toast-success',
  error: 'toast-error',
  info: 'toast-info',
}
</script>

<template>
  <Teleport to="body">
    <TransitionGroup name="toast" tag="div" class="toast-container">
      <div
        v-for="t in items"
        :key="t.id"
        class="toast-item"
        :class="typeClass[t.type]"
      >
        <span class="toast-msg">{{ t.message }}</span>
        <button
          v-if="t.action"
          class="toast-action"
          @click="t.action!.handler(); removeToast(t.id)"
        >{{ t.action!.label }}</button>
        <button class="toast-close" @click="removeToast(t.id)">&times;</button>
      </div>
    </TransitionGroup>
  </Teleport>
</template>

<style scoped>
.toast-container {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
}

.toast-item {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 260px;
  max-width: 420px;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 13px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, .12);
  background: #fff;
  border-left: 4px solid #94a3b8;
  color: #334155;
}

.toast-success { border-left-color: #22c55e; background: #f0fdf4; }
.toast-error   { border-left-color: #ef4444; background: #fef2f2; }
.toast-info    { border-left-color: #3b82f6; background: #eff6ff; }

.toast-msg { flex: 1; line-height: 1.4; }

.toast-action {
  flex-shrink: 0;
  border: none;
  background: transparent;
  color: var(--color-primary, #3b82f6);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 4px;
  white-space: nowrap;
}
.toast-action:hover { background: rgba(59, 130, 246, .1); }

.toast-close {
  flex-shrink: 0;
  border: none;
  background: transparent;
  color: #94a3b8;
  font-size: 16px;
  cursor: pointer;
  padding: 0 2px;
  line-height: 1;
}
.toast-close:hover { color: #475569; }

/* ── transitions ── */
.toast-enter-active { transition: all .25s ease-out; }
.toast-leave-active { transition: all .2s ease-in; }
.toast-enter-from { opacity: 0; transform: translateX(40px); }
.toast-leave-to   { opacity: 0; transform: translateX(40px); }
.toast-move       { transition: transform .25s ease; }
</style>
