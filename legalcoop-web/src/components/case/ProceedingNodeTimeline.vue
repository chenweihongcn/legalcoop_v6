<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { proceedingWorkflowApi, type ProceedingWorkflow, type WorkflowNodeInstance } from '../../api/proceedings'
import { extractApiError } from '../../composables/useApiError'

const props = defineProps<{
  proceedingId: string
  readonly?: boolean
}>()

const emit = defineEmits<{
  (e: 'advanced', data: { progress: number; status: string; currentNode: string }): void
  (e: 'init-workflow'): void
}>()

const loading = ref(false)
const error = ref('')
const workflow = ref<ProceedingWorkflow | null>(null)
const advancing = ref(false)
const advanceNote = ref('')
const showAdvanceConfirm = ref(false)
const advanceTargetNode = ref<WorkflowNodeInstance | null>(null)

const activeNode = computed(() =>
  workflow.value?.nodes.find(n => n.status === 'ACTIVE') ?? null
)

const activeNodeIndex = computed(() =>
  workflow.value?.nodes.findIndex(n => n.status === 'ACTIVE') ?? -1
)

const canAdvance = computed(() =>
  !props.readonly &&
  workflow.value?.status === 'ACTIVE' &&
  activeNodeIndex.value >= 0 &&
  activeNodeIndex.value < (workflow.value?.nodes.length ?? 0) - 1
)

const jumpTargets = computed(() => {
  if (!workflow.value || activeNodeIndex.value < 0) return []
  return workflow.value.nodes.filter((n, i) => i > activeNodeIndex.value && n.status === 'PENDING')
})

function nodeStatusClass(node: WorkflowNodeInstance): string {
  switch (node.status) {
    case 'COMPLETED': return 'pnt-node--done'
    case 'ACTIVE': return 'pnt-node--active'
    case 'SKIPPED': return 'pnt-node--skipped'
    default: return 'pnt-node--pending'
  }
}

function nodeStatusLabel(status: string): string {
  const m: Record<string, string> = {
    COMPLETED: '已完成', ACTIVE: '进行中', SKIPPED: '已跳过', PENDING: '待开始'
  }
  return m[status] || status
}

function formatDateTime(d: string | null): string {
  if (!d) return ''
  return new Date(d).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

async function fetchWorkflow() {
  if (!props.proceedingId) return
  loading.value = true
  error.value = ''
  try {
    workflow.value = await proceedingWorkflowApi.get(props.proceedingId)
  } catch (e: any) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

function openAdvanceConfirm(target?: WorkflowNodeInstance) {
  advanceTargetNode.value = target || null
  advanceNote.value = ''
  showAdvanceConfirm.value = true
}

async function doAdvance() {
  advancing.value = true
  error.value = ''
  try {
    const result = await proceedingWorkflowApi.advance(props.proceedingId, {
      targetNodeId: advanceTargetNode.value?.templateNodeId || undefined,
      note: advanceNote.value || undefined,
    })
    showAdvanceConfirm.value = false
    emit('advanced', result)
    await fetchWorkflow()
  } catch (e: any) {
    error.value = extractApiError(e).message
  } finally {
    advancing.value = false
  }
}

async function initWorkflow() {
  emit('init-workflow')
}

watch(() => props.proceedingId, fetchWorkflow)
onMounted(fetchWorkflow)
</script>

<template>
  <div class="pnt">
    <div v-if="loading" class="pnt__loading">{{"加载中…"}}</div>
    <div v-else-if="error" class="pnt__error">{{ error }}</div>

    <div v-else-if="!workflow" class="pnt__empty">
      <p>{{"该程序尚未绑定工作流模板"}}</p>
      <button v-if="!readonly" class="pnt__init-btn" @click="initWorkflow">{{"⚡ 初始化工作流"}}</button>
    </div>

    <div v-else class="pnt__content">
      <div class="pnt__header">
        <span class="pnt__tpl-name">{{ workflow.templateName }}</span>
        <span class="pnt__progress-badge" :class="{ 'pnt__progress-badge--done': workflow.status === 'COMPLETED' }">
          {{ workflow.progress }}%
        </span>
        <span v-if="workflow.status === 'COMPLETED'" class="pnt__completed-label">{{"已完结"}}</span>
      </div>

      <div class="pnt__bar">
        <div class="pnt__bar-fill" :style="{ width: workflow.progress + '%' }"
             :class="{ 'pnt__bar-fill--done': workflow.status === 'COMPLETED' }"></div>
      </div>

      <div class="pnt__timeline">
        <div v-for="(node, idx) in workflow.nodes" :key="node.id"
             class="pnt-node" :class="nodeStatusClass(node)">
          <div v-if="idx > 0" class="pnt-node__line"
               :class="{ 'pnt-node__line--done': node.status === 'COMPLETED' || node.status === 'SKIPPED' }"></div>
          <div class="pnt-node__dot">
            <span v-if="node.status === 'COMPLETED'" class="pnt-node__check">{{"✓"}}</span>
            <span v-else-if="node.status === 'SKIPPED'" class="pnt-node__skip">{{"⤏"}}</span>
            <span v-else-if="node.status === 'ACTIVE'" class="pnt-node__pulse"></span>
            <span v-else class="pnt-node__num">{{ idx + 1 }}</span>
          </div>
          <div class="pnt-node__body">
            <div class="pnt-node__name">{{ node.nodeName }}</div>
            <div class="pnt-node__status">{{ nodeStatusLabel(node.status) }}</div>
            <div v-if="node.reachedAt" class="pnt-node__time">
              {{"到达"}} {{ formatDateTime(node.reachedAt) }}
            </div>
            <div v-if="node.completedAt" class="pnt-node__time">
              {{"完成"}} {{ formatDateTime(node.completedAt) }}
            </div>
            <div v-if="node.note" class="pnt-node__note">{{ node.note }}</div>
            <div class="pnt-node__weight">{{"权重"}} {{ node.weight }}%</div>
          </div>
        </div>
      </div>

      <div v-if="canAdvance" class="pnt__actions">
        <button class="pnt__advance-btn" @click="openAdvanceConfirm()">
          {{"▶ 推进到下一节点"}}
        </button>
        <div v-if="jumpTargets.length > 1" class="pnt__jump">
          <span class="pnt__jump-label">{{"跳跃："}}</span>
          <button v-for="jt in jumpTargets" :key="jt.id"
                  class="pnt__jump-btn"
                  @click="openAdvanceConfirm(jt)">
            {{"→"}} {{ jt.nodeName }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showAdvanceConfirm" class="pnt__overlay" @click.self="showAdvanceConfirm = false">
      <div class="pnt__confirm-dialog">
        <h4 class="pnt__confirm-title">
          {{ advanceTargetNode ? `跳跃到「${advanceTargetNode.nodeName}」` : '推进到下一节点' }}
        </h4>
        <p class="pnt__confirm-hint" v-if="advanceTargetNode">
          {{'中间节点将自动标记为“已跳过”，进度只进不退。'}}
        </p>
        <p class="pnt__confirm-hint" v-else>
          {{ `当前节点「${activeNode?.nodeName}」将标记为“已完成”。` }}
        </p>
        <label class="pnt__confirm-label">
          {{"备注（可选）"}}
          <textarea v-model="advanceNote" class="pnt__confirm-input" rows="2" :placeholder="'记录本节点完成要点…'"></textarea>
        </label>
        <div class="pnt__confirm-actions">
          <button class="pnt__confirm-cancel" @click="showAdvanceConfirm = false">{{"取消"}}</button>
          <button class="pnt__confirm-ok" @click="doAdvance" :disabled="advancing">
            {{ advancing ? '处理中…' : '确认推进' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pnt { margin-bottom: 16px; }
.pnt__loading, .pnt__error, .pnt__empty {
  text-align: center; padding: 20px; color: #64748b; font-size: 0.875rem;
}
.pnt__error { color: #dc2626; }
.pnt__empty p { margin: 0 0 12px; }
.pnt__init-btn {
  background: #f0f4ff; border: 1px dashed #93c5fd; border-radius: 6px;
  padding: 8px 20px; color: #1d4ed8; cursor: pointer; font-size: 0.8125rem;
}
.pnt__init-btn:hover { background: #dbeafe; }

.pnt__header { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.pnt__tpl-name { font-size: 0.875rem; font-weight: 600; color: #1e293b; }
.pnt__progress-badge {
  background: #eff6ff; color: #0037d0; font-size: 0.75rem; font-weight: 600;
  padding: 2px 8px; border-radius: 10px;
}
.pnt__progress-badge--done { background: #dcfce7; color: #16a34a; }
.pnt__completed-label { font-size: 0.75rem; color: #16a34a; font-weight: 500; }

.pnt__bar { height: 4px; background: #e2e8f0; border-radius: 2px; margin-bottom: 16px; }
.pnt__bar-fill {
  height: 100%; background: linear-gradient(90deg, #3b82f6, #0037d0);
  border-radius: 2px; transition: width 0.5s ease;
}
.pnt__bar-fill--done { background: linear-gradient(90deg, #22c55e, #16a34a); }

.pnt__timeline { position: relative; padding-left: 20px; }

.pnt-node { position: relative; padding-left: 24px; padding-bottom: 20px; }
.pnt-node:last-child { padding-bottom: 0; }

.pnt-node__line {
  position: absolute; left: 9px; top: -20px; width: 2px; height: 20px;
  background: #cbd5e1;
}
.pnt-node__line--done { background: #0037d0; }

.pnt-node__dot {
  position: absolute; left: 0; top: 2px;
  width: 20px; height: 20px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 0.625rem; font-weight: 700;
  border: 2px solid #cbd5e1; background: #fff;
}
.pnt-node--done .pnt-node__dot { border-color: #0037d0; background: #0037d0; }
.pnt-node--active .pnt-node__dot { border-color: #3b82f6; background: #eff6ff; }
.pnt-node--skipped .pnt-node__dot { border-color: #94a3b8; background: #f1f5f9; }

.pnt-node__check { color: #fff; font-size: 0.6875rem; }
.pnt-node__skip { color: #94a3b8; font-size: 0.6875rem; }
.pnt-node__pulse {
  width: 8px; height: 8px; border-radius: 50%; background: #3b82f6;
  animation: pnt-pulse 1.5s ease-in-out infinite;
}
@keyframes pnt-pulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.4); opacity: 0.5; }
}
.pnt-node__num { color: #94a3b8; font-size: 0.625rem; }

.pnt-node__body { min-height: 20px; }
.pnt-node__name { font-size: 0.875rem; font-weight: 600; color: #1e293b; }
.pnt-node--pending .pnt-node__name { color: #94a3b8; }
.pnt-node--skipped .pnt-node__name { color: #94a3b8; text-decoration: line-through; }
.pnt-node__status { font-size: 0.6875rem; margin-top: 1px; }
.pnt-node--done .pnt-node__status { color: #0037d0; }
.pnt-node--active .pnt-node__status { color: #3b82f6; font-weight: 500; }
.pnt-node--skipped .pnt-node__status { color: #94a3b8; }
.pnt-node--pending .pnt-node__status { color: #cbd5e1; }
.pnt-node__time { font-size: 0.6875rem; color: #94a3b8; }
.pnt-node__note { font-size: 0.75rem; color: #475569; margin-top: 2px; padding: 3px 8px; background: #f8fafc; border-radius: 3px; }
.pnt-node__weight { font-size: 0.625rem; color: #cbd5e1; margin-top: 2px; }

.pnt__actions { margin-top: 12px; padding-top: 12px; border-top: 1px solid #f1f5f9; }
.pnt__advance-btn {
  background: linear-gradient(135deg, #0037d0, #1b4dff); color: #fff;
  border: none; border-radius: 6px; padding: 8px 20px; font-size: 0.8125rem;
  cursor: pointer; font-weight: 500;
}
.pnt__advance-btn:hover { opacity: 0.9; }
.pnt__jump { margin-top: 8px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pnt__jump-label { font-size: 0.6875rem; color: #94a3b8; }
.pnt__jump-btn {
  background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px;
  padding: 3px 10px; font-size: 0.6875rem; color: #475569; cursor: pointer;
}
.pnt__jump-btn:hover { background: #eff6ff; color: #0037d0; border-color: #93c5fd; }

.pnt__overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,0.3); z-index: 1000;
  display: flex; align-items: center; justify-content: center;
}
.pnt__confirm-dialog {
  background: #fff; border-radius: 12px; padding: 24px 28px;
  width: 420px; max-width: 90vw; box-shadow: 0 0 24px rgba(10,85,255,0.08);
}
.pnt__confirm-title { font-size: 1rem; font-weight: 600; color: #1e293b; margin: 0 0 8px; }
.pnt__confirm-hint { font-size: 0.8125rem; color: #64748b; margin: 0 0 16px; }
.pnt__confirm-label { display: block; font-size: 0.8125rem; color: #475569; }
.pnt__confirm-input {
  display: block; width: 100%; margin-top: 4px;
  padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 4px;
  font-size: 0.875rem; color: #1e293b; box-sizing: border-box; resize: vertical;
}
.pnt__confirm-input:focus { outline: none; border-color: #0037d0; box-shadow: 0 0 0 2px rgba(0,55,208,0.1); }
.pnt__confirm-actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 16px; }
.pnt__confirm-cancel {
  background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 4px;
  padding: 8px 18px; font-size: 0.875rem; cursor: pointer; color: #475569;
}
.pnt__confirm-ok {
  background: linear-gradient(135deg, #0037d0, #1b4dff); color: #fff;
  border: none; border-radius: 4px; padding: 8px 22px; font-size: 0.875rem; cursor: pointer;
}
.pnt__confirm-ok:disabled { opacity: 0.6; cursor: not-allowed; }
</style>
