<script setup lang="ts">
import { ref, computed } from 'vue'
import { NodeViewWrapper } from '@tiptap/vue-3'

const props = defineProps<{
  node: { attrs: { code: string; label: string; value: string; source: string; manuallyEdited: boolean } }
  updateAttributes: (attrs: Record<string, any>) => void
  deleteNode: () => void
}>()

const showPopover = ref(false)
const editValue = ref('')

const displayText = computed(() => {
  return props.node.attrs.value || ('\u007B\u007B' + props.node.attrs.label + '\u007D\u007D')
})

function openPopover() {
  editValue.value = props.node.attrs.value
  showPopover.value = true
}

function saveValue() {
  props.updateAttributes({ value: editValue.value, manuallyEdited: true })
  showPopover.value = false
}

function resetValue() {
  props.updateAttributes({ manuallyEdited: false })
  showPopover.value = false
}
</script>

<template>
  <NodeViewWrapper as="span" class="var-slot-wrap">
    <span
      class="var-slot"
      :class="{ filled: node.attrs.value, edited: node.attrs.manuallyEdited }"
      :title="`${node.attrs.label}${node.attrs.value ? ': ' + node.attrs.value : ''}`"
      @click="openPopover"
      contenteditable="false"
    >
      {{ displayText }}
    </span>

    <!-- Popover -->
    <div v-if="showPopover" class="var-popover" contenteditable="false">
      <div class="var-pop-header">
        <b>{{ node.attrs.label }}</b>
        <button class="var-pop-close" @click="showPopover = false">✕</button>
      </div>
      <div class="var-pop-row">
        <span class="var-pop-label">代码</span>
        <code>{{ node.attrs.code }}</code>
      </div>
      <div class="var-pop-row">
        <span class="var-pop-label">来源</span>
        <span>{{ node.attrs.source || '案件数据' }}</span>
      </div>
      <div class="var-pop-row">
        <span class="var-pop-label">当前值</span>
        <input v-model="editValue" class="var-pop-input" />
      </div>
      <div class="var-pop-actions">
        <button class="var-pop-btn primary" @click="saveValue">确定</button>
        <button class="var-pop-btn" @click="resetValue">重置</button>
        <button class="var-pop-btn danger" @click="deleteNode(); showPopover = false">删除</button>
      </div>
    </div>
  </NodeViewWrapper>
</template>

<style scoped>
.var-slot-wrap { display: inline; position: relative; }
.var-slot {
  display: inline-block; padding: 1px 6px; border-radius: 4px;
  background: rgba(59,130,246,.1); color: #2563eb; border: 1px solid rgba(59,130,246,.25);
  font-size: 0.9em; cursor: pointer; user-select: none; white-space: nowrap;
  transition: all .15s;
}
.var-slot:hover { background: rgba(59,130,246,.18); border-color: #3b82f6; }
.var-slot.filled { background: rgba(59,130,246,.08); color: #1e40af; }
.var-slot.edited { border-style: dashed; }

/* Popover */
.var-popover {
  position: absolute; top: calc(100% + 4px); left: 0; z-index: 100;
  background: #fff; border: 1px solid #e2e8f0; border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0,0,0,.12); padding: 12px; min-width: 260px;
  font-size: 12px;
}
.var-pop-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.var-pop-header b { font-size: 13px; }
.var-pop-close { border: none; background: none; cursor: pointer; font-size: 14px; color: #94a3b8; }
.var-pop-row { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.var-pop-label { color: #64748b; min-width: 40px; }
.var-pop-input { flex: 1; border: 1px solid #e2e8f0; border-radius: 6px; padding: 4px 8px; font-size: 12px; }
.var-pop-actions { display: flex; gap: 6px; margin-top: 8px; }
.var-pop-btn { padding: 4px 12px; border: 1px solid #e2e8f0; border-radius: 6px; background: #fff; cursor: pointer; font-size: 11px; }
.var-pop-btn.primary { background: #3b82f6; color: #fff; border-color: #3b82f6; }
.var-pop-btn.danger { color: #dc2626; border-color: #fecaca; }
</style>
