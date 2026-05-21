<template>
  <div class="wted-overlay" @click.self="$emit('close')">
    <div class="wted-box">
      <div class="wted-head">
        <span class="wted-title">{{ isEdit ? '编辑模板' : '新建工作流模板' }}</span>
        <button class="wted-close" @click="$emit('close')">✕</button>
      </div>

      <div v-if="error" class="wted-error">{{ error }}</div>

      <div class="wted-body">
        <!-- 基本信息 -->
        <div class="wted-field">
          <label class="wted-label">模板名称 <span class="wted-required">*</span></label>
          <input v-model="form.templateName" class="wted-input" placeholder="例：刑事辩护内部流程" maxlength="120" />
        </div>
        <div class="wted-field">
          <label class="wted-label">适用程序类型</label>
          <select v-model="form.procedureType" class="wted-input">
            <option value="">通用（不限程序类型）</option>
            <option v-for="opt in PROC_TYPES" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
        </div>
        <div class="wted-field">
          <label class="wted-label">说明</label>
          <textarea v-model="form.description" class="wted-input wted-textarea" placeholder="简要说明此模板的适用场景" rows="2" />
        </div>

        <!-- 节点列表 -->
        <div class="wted-nodes-header">
          <span class="wted-label">节点列表 <span class="wted-hint-text">（拖拽可排序）</span></span>
          <button class="wted-add-node-btn" @click="addNode">+ 添加节点</button>
        </div>
        <div class="wted-nodes">
          <div
            v-for="(node, idx) in form.nodes" :key="node._key"
            class="wted-node-row"
            draggable="true"
            @dragstart="onDragStart(idx)"
            @dragover.prevent="onDragOver(idx)"
            @drop="onDrop(idx)"
          >
            <span class="wted-drag-handle">⠿</span>
            <span class="wted-node-idx">{{ idx + 1 }}</span>
            <input
              v-model="node.nodeName"
              class="wted-input wted-node-name"
              placeholder="节点名称"
              maxlength="100"
            />
            <select v-model="node.gateMode" class="wted-input wted-node-gate">
              <option value="SOFT">软门控</option>
              <option value="HARD">硬门控</option>
            </select>
            <button class="wted-del-node-btn" @click="removeNode(idx)" :disabled="form.nodes.length <= 1">✕</button>
          </div>
        </div>
        <div v-if="form.nodes.length === 0" class="wted-nodes-empty">请至少添加一个节点</div>
      </div>

      <div class="wted-footer">
        <button class="wted-btn wted-btn--ghost" @click="$emit('close')">取消</button>
        <button class="wted-btn wted-btn--primary" :disabled="saving" @click="save">
          {{ saving ? '保存中…' : (isEdit ? '保存修改' : '创建模板') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import apiClient from '../../api/client'
import type { WorkflowTemplate } from './WorkflowTemplateSelectDialog.vue'

const props = defineProps<{
  template?: WorkflowTemplate | null   // null = 新建
  defaultProcType?: string | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved', id: string): void
}>()

const isEdit = !!props.template
const saving = ref(false)
const error = ref('')
const dragFromIdx = ref<number | null>(null)

interface NodeRow { _key: string; nodeCode: string; nodeName: string; gateMode: string; weight: number }
interface FormData { templateName: string; procedureType: string; description: string; nodes: NodeRow[] }

const PROC_TYPES = [
  { value: 'CIVIL_LITIGATION', label: '民事诉讼' },
  { value: 'CRIMINAL_LITIGATION', label: '刑事诉讼' },
  { value: 'ADMINISTRATIVE_LITIGATION', label: '行政诉讼' },
  { value: 'COMMERCIAL_ARBITRATION', label: '商事仲裁' },
  { value: 'LABOR_ARBITRATION', label: '劳动仲裁' },
  { value: 'EXECUTION', label: '执行程序' },
  { value: 'PRESERVATION', label: '保全程序' },
  { value: 'CRIMINAL_PROSECUTION', label: '刑事控告' },
]

function makeKey() { return Math.random().toString(36).slice(2) }

const form = reactive<FormData>({
  templateName: props.template?.templateName ?? '',
  procedureType: props.template?.procedureType ?? props.defaultProcType ?? '',
  description: props.template?.description ?? '',
  nodes: props.template?.nodes?.map(n => ({
    _key: makeKey(),
    nodeCode: n.nodeCode,
    nodeName: n.nodeName,
    gateMode: n.gateMode,
    weight: n.weight,
  })) ?? [
    { _key: makeKey(), nodeCode: 'NODE_1', nodeName: '', gateMode: 'SOFT', weight: 10 },
    { _key: makeKey(), nodeCode: 'NODE_2', nodeName: '', gateMode: 'SOFT', weight: 10 },
    { _key: makeKey(), nodeCode: 'NODE_3', nodeName: '', gateMode: 'HARD', weight: 10 },
  ],
})

function addNode() {
  form.nodes.push({ _key: makeKey(), nodeCode: `NODE_${form.nodes.length + 1}`, nodeName: '', gateMode: 'SOFT', weight: 10 })
}
function removeNode(idx: number) {
  if (form.nodes.length <= 1) return
  form.nodes.splice(idx, 1)
}

// 拖拽排序
function onDragStart(idx: number) { dragFromIdx.value = idx }
function onDragOver(_idx: number) {}
function onDrop(toIdx: number) {
  if (dragFromIdx.value === null || dragFromIdx.value === toIdx) return
  const moved = form.nodes.splice(dragFromIdx.value, 1)[0]
  if (!moved) return
  form.nodes.splice(toIdx, 0, moved)
  dragFromIdx.value = null
}

async function save() {
  if (!form.templateName.trim()) { error.value = '请填写模板名称'; return }
  const validNodes = form.nodes.filter(n => n.nodeName.trim())
  if (validNodes.length === 0) { error.value = '请至少填写一个节点名称'; return }
  saving.value = true
  error.value = ''
  try {
    const payload = {
      templateName: form.templateName.trim(),
      procedureType: form.procedureType || null,
      description: form.description.trim() || null,
      nodes: validNodes.map((n, i) => ({
        nodeCode: n.nodeCode || `NODE_${i + 1}`,
        nodeName: n.nodeName.trim(),
        gateMode: n.gateMode,
        weight: n.weight ?? 10,
      })),
    }
    if (isEdit && props.template) {
      await apiClient.put(`/api/tenant/workflow-templates/${props.template.id}`, payload)
      emit('saved', props.template.id)
    } else {
      const res = await apiClient.post('/api/tenant/workflow-templates', payload)
      emit('saved', res.data?.data?.id)
    }
  } catch (e: any) {
    error.value = e?.response?.data?.message || '保存失败'
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.wted-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,0.55);
  display: flex; align-items: center; justify-content: center; z-index: 1200;
}
.wted-box {
  background: var(--color-bg, #1a1a2e); border: 1px solid var(--color-border, #2a2a4a);
  border-radius: 14px; width: 560px; max-width: 95vw; max-height: 88vh;
  display: flex; flex-direction: column; overflow: hidden;
}
.wted-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 18px 22px 14px; border-bottom: 1px solid var(--color-border, #2a2a4a);
  flex-shrink: 0;
}
.wted-title { font-size: 15px; font-weight: 700; }
.wted-close {
  background: none; border: none; color: var(--color-text-muted, #888);
  font-size: 16px; cursor: pointer; padding: 2px 6px;
}
.wted-close:hover { color: var(--color-text, #fff); }
.wted-error {
  margin: 10px 22px 0; padding: 8px 12px; background: rgba(239,68,68,0.12);
  border: 1px solid rgba(239,68,68,0.3); border-radius: 6px;
  color: #f87171; font-size: 12px; flex-shrink: 0;
}
.wted-body { flex: 1; overflow-y: auto; padding: 16px 22px; }

.wted-field { margin-bottom: 14px; }
.wted-label { display: block; font-size: 12px; font-weight: 600; margin-bottom: 5px; color: var(--color-text-muted, #888); }
.wted-required { color: #f87171; }
.wted-hint-text { font-weight: 400; color: var(--color-text-muted, #888); }
.wted-input {
  width: 100%; padding: 7px 10px; background: var(--color-surface, #252540);
  border: 1px solid var(--color-border, #2a2a4a); border-radius: 7px;
  color: var(--color-text, #e8e8f0); font-size: 13px; box-sizing: border-box;
}
.wted-input:focus { outline: none; border-color: var(--color-primary, #5856d6); }
.wted-textarea { resize: vertical; min-height: 56px; }

.wted-nodes-header {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 8px;
}
.wted-add-node-btn {
  background: none; border: 1px solid var(--color-primary, #5856d6);
  color: var(--color-primary, #5856d6); border-radius: 6px;
  padding: 3px 10px; font-size: 12px; cursor: pointer;
}
.wted-add-node-btn:hover { background: rgba(88,86,214,0.1); }
.wted-nodes { display: flex; flex-direction: column; gap: 6px; }
.wted-node-row {
  display: flex; align-items: center; gap: 6px; padding: 6px 8px;
  background: var(--color-surface, #252540); border: 1px solid var(--color-border, #2a2a4a);
  border-radius: 8px; cursor: grab;
}
.wted-node-row:active { cursor: grabbing; }
.wted-drag-handle { color: var(--color-text-muted, #888); font-size: 14px; user-select: none; }
.wted-node-idx { font-size: 11px; color: var(--color-text-muted, #888); min-width: 16px; text-align: center; }
.wted-node-name { flex: 1; padding: 5px 8px; }
.wted-node-gate { width: 76px; padding: 5px 6px; font-size: 12px; flex-shrink: 0; }
.wted-del-node-btn {
  background: none; border: none; color: var(--color-text-muted, #888);
  font-size: 12px; cursor: pointer; padding: 2px 5px;
}
.wted-del-node-btn:hover:not(:disabled) { color: #f87171; }
.wted-del-node-btn:disabled { opacity: 0.3; cursor: not-allowed; }
.wted-nodes-empty {
  text-align: center; font-size: 12px; color: var(--color-text-muted, #888);
  padding: 16px; border: 1px dashed var(--color-border, #2a2a4a); border-radius: 8px;
}
.wted-footer {
  display: flex; justify-content: flex-end; gap: 10px;
  padding: 14px 22px; border-top: 1px solid var(--color-border, #2a2a4a);
  flex-shrink: 0;
}
.wted-btn {
  padding: 7px 18px; border-radius: 8px; font-size: 13px; font-weight: 600;
  cursor: pointer; border: none; transition: opacity .15s;
}
.wted-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.wted-btn--ghost {
  background: transparent; border: 1px solid var(--color-border, #2a2a4a);
  color: var(--color-text-muted, #888);
}
.wted-btn--ghost:hover:not(:disabled) { border-color: var(--color-text-muted, #888); }
.wted-btn--primary { background: var(--color-primary, #5856d6); color: #fff; }
.wted-btn--primary:hover:not(:disabled) { opacity: 0.85; }
</style>
