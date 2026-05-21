<script setup lang="ts">
/**
 * NodeTaskPanel — §10.2.2 程序分支节点任务面板
 * 按工作流节点分组展示任务，支持新建任务、门控状态指示
 */
import { ref, computed, onMounted, watch } from 'vue'
import {
  nodeTaskApi,
  teamMemberApi,
  type NodeTasksData,
  type NodeWithTasks,
  type NodeTaskItem,
  type NodeTaskCreateRequest,
  type TeamMember,
} from '../../api/proceedings'
import { extractApiError } from '../../composables/useApiError'
import { useToast } from '../../composables/useToast'

const props = defineProps<{ proceedingId: string }>()
const emit = defineEmits<{ (e: 'task-created'): void }>()
const toast = useToast()

const loading = ref(false)
const error = ref('')
const data = ref<NodeTasksData | null>(null)

// ── Task type options ──
const TASK_TYPE_OPTIONS = [
  { value: 'DOC_PREP',      label: '文书准备' },
  { value: 'EVIDENCE',     label: '证据收集' },
  { value: 'COURT_COMM',   label: '法院沟通' },
  { value: 'CLIENT_COMM',  label: '当事人联系' },
  { value: 'FEE',          label: '费用申报' },
  { value: 'PROPERTY_CTRL',label: '财产处置' },
  { value: 'REVIEW',       label: '内部审核' },
  { value: 'OTHER',        label: '其他' },
]

// create form
const showCreate = ref(false)
const createNodeId = ref('')
const form = ref<NodeTaskCreateRequest>({
  title: '',
  taskType: '',
  priority: 'MEDIUM',
  assigneeId: undefined,
  assigneeName: '',
  dueAt: '',
  needsReview: false,
  reviewerId: undefined,
  reviewerName: '',
  note: '',
})
const creating = ref(false)

// team members
const teamMembers = ref<TeamMember[]>([])
const membersDatalistId = `ntp-members-${Math.random().toString(36).slice(2)}`
let membersLoaded = false
async function loadTeamMembers() {
  if (membersLoaded) return
  try {
    teamMembers.value = await teamMemberApi.list()
    membersLoaded = true
  } catch { /* non-critical */ }
}
function onAssigneeInput(e: Event) {
  const name = (e.target as HTMLInputElement).value
  form.value.assigneeName = name
  const m = teamMembers.value.find(tm => tm.displayName === name)
  form.value.assigneeId = m ? m.userId : undefined
}
function onReviewerInput(e: Event) {
  const name = (e.target as HTMLInputElement).value
  form.value.reviewerName = name
  const m = teamMembers.value.find(tm => tm.displayName === name)
  form.value.reviewerId = m ? m.userId : undefined
}

const nodes = computed(() => data.value?.nodes || [])
const unlinked = computed(() => data.value?.unlinkedTasks || [])
const totalTasks = computed(() => {
  let t = 0
  for (const n of nodes.value) t += n.taskStats.total
  return t + unlinked.value.length
})

// ── Status helpers ──
const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  ASSIGNED:  { label: '待开始', color: '#6366f1', bg: '#eef2ff' },
  WORKING:   { label: '进行中', color: '#0369a1', bg: '#e0f2fe' },
  SUBMITTED: { label: '已提交', color: '#7c3aed', bg: '#f5f3ff' },
  REVIEW:    { label: '审核中', color: '#b45309', bg: '#fef3c7' },
  DONE:      { label: '已完成', color: '#15803d', bg: '#dcfce7' },
  COMPLETED: { label: '已完成', color: '#15803d', bg: '#dcfce7' },
  REJECTED:  { label: '已退回', color: '#dc2626', bg: '#fef2f2' },
  CANCELLED: { label: '已取消', color: '#6b7280', bg: '#f3f4f6' },
  PENDING:   { label: '待处理', color: '#6366f1', bg: '#eef2ff' },
}
const DEFAULT_STATUS_META = { label: '待处理', color: '#6366f1', bg: '#eef2ff' }
function statusInfo(s: string): { label: string; color: string; bg: string } {
  return STATUS_META[s] ?? DEFAULT_STATUS_META
}

const NODE_STATUS: Record<string, { label: string; icon: string }> = {
  PENDING:   { label: '未开始', icon: '○' },
  ACTIVE:    { label: '进行中', icon: '●' },
  COMPLETED: { label: '已完成', icon: '✓' },
  SKIPPED:   { label: '已跳过', icon: '→' },
}
const DEFAULT_NODE_STATUS = { label: '未开始', icon: '○' }
function nodeStatusInfo(s: string): { label: string; icon: string } {
  return NODE_STATUS[s] ?? DEFAULT_NODE_STATUS
}

const GATE_LABEL: Record<string, { label: string; tip: string }> = {
  NONE: { label: '', tip: '' },
  SOFT: { label: '软门控', tip: '任务未完成时推进会警告' },
  HARD: { label: '硬门控', tip: '必须完成所有任务才能推进' },
}
const DEFAULT_GATE_LABEL = { label: '', tip: '' }
function gateLabelInfo(gateType: string): { label: string; tip: string } {
  return GATE_LABEL[gateType] ?? DEFAULT_GATE_LABEL
}

const PRIORITY_META: Record<string, { label: string; color: string }> = {
  LOW:    { label: '低', color: '#94a3b8' },
  MEDIUM: { label: '中', color: '#0369a1' },
  HIGH:   { label: '高', color: '#ea580c' },
  URGENT: { label: '紧急', color: '#dc2626' },
}
const DEFAULT_PRIORITY_META = { label: '中', color: '#0369a1' }
function priorityInfo(p: string): { label: string; color: string } {
  return PRIORITY_META[p] ?? DEFAULT_PRIORITY_META
}

function shortDate(d: string | null): string {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
}
function isOverdue(d: string | null): boolean {
  if (!d) return false
  return new Date(d) < new Date()
}

async function fetchData() {
  loading.value = true
  error.value = ''
  try {
    data.value = await nodeTaskApi.list(props.proceedingId)
  } catch (e: any) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

function openCreate(nodeId: string) {
  createNodeId.value = nodeId
  form.value = { title: '', taskType: '', priority: 'MEDIUM', assigneeId: undefined, assigneeName: '', dueAt: '', needsReview: false, reviewerId: undefined, reviewerName: '', note: '' }
  showCreate.value = true
  loadTeamMembers()
}

async function submitCreate() {
  if (!form.value.title.trim()) return
  creating.value = true
  try {
    await nodeTaskApi.create(props.proceedingId, {
      ...form.value,
      title: form.value.title.trim(),
      nodeInstanceId: createNodeId.value || undefined,
    })
    toast.success('任务已创建')
    showCreate.value = false
    emit('task-created')
    await fetchData()
  } catch (e: any) {
    toast.error(extractApiError(e).message)
  } finally {
    creating.value = false
  }
}

watch(() => props.proceedingId, fetchData)
onMounted(fetchData)

// 节点折叠状态：默认无任务的节点折叠
const collapsedNodes = ref<Set<string>>(new Set())
function initCollapse() {
  const s = new Set<string>()
  for (const n of nodes.value) {
    if (n.taskStats.total === 0) s.add(n.id)
  }
  collapsedNodes.value = s
}
function toggleNode(nodeId: string) {
  const s = new Set(collapsedNodes.value)
  if (s.has(nodeId)) s.delete(nodeId)
  else s.add(nodeId)
  collapsedNodes.value = s
}
function isCollapsed(nodeId: string) { return collapsedNodes.value.has(nodeId) }

watch(nodes, initCollapse, { immediate: true })
</script>

<template>
  <section class="ntp">
    <div class="ntp-head">
      <h4 class="ntp-head__title">☑ 节点任务</h4>
      <span class="ntp-head__count">{{ totalTasks }} 个任务</span>
    </div>

    <div v-if="loading" class="ntp-loading">加载中…</div>
    <div v-else-if="error" class="ntp-error">{{ error }}</div>

    <div v-else class="ntp-nodes">
      <!-- each workflow node -->
      <div v-for="node in nodes" :key="node.id" class="ntp-node" :class="[`ntp-node--${node.status.toLowerCase()}`, { 'ntp-node--collapsed': isCollapsed(node.id) }]">
        <div class="ntp-node__head" @click="toggleNode(node.id)">
          <span class="ntp-node__icon" :class="`ntp-node__icon--${node.status.toLowerCase()}`">
            {{ nodeStatusInfo(node.status).icon }}
          </span>
          <span class="ntp-node__name">{{ node.nodeName }}</span>
          <span v-if="node.gateType !== 'NONE'" class="ntp-node__gate" :class="`ntp-node__gate--${node.gateType.toLowerCase()}`"
                :title="gateLabelInfo(node.gateType).tip">
            {{ gateLabelInfo(node.gateType).label }}
          </span>
          <span class="ntp-node__stats" v-if="node.taskStats.total">
            {{ node.taskStats.done }}/{{ node.taskStats.total }}
          </span>
          <span v-else class="ntp-node__empty-hint">暂无任务</span>
          <span class="ntp-node__collapse-icon">{{ isCollapsed(node.id) ? '▶' : '▼' }}</span>
          <button class="ntp-node__add" @click.stop="openCreate(node.id)" title="新建任务">+</button>
        </div>

        <!-- tasks under this node (hidden when collapsed) -->
        <template v-if="!isCollapsed(node.id)">
          <div class="ntp-node__tasks" v-if="node.tasks.length">
            <div v-for="t in node.tasks" :key="t.id" class="ntp-task" :class="{ 'ntp-task--overdue': isOverdue(t.dueAt) && t.status !== 'DONE' && t.status !== 'COMPLETED' && t.status !== 'CANCELLED' }">
              <div class="ntp-task__row">
                <span class="ntp-task__priority" :style="{ color: priorityInfo(t.priority).color }">{{ priorityInfo(t.priority).label }}</span>
                <span class="ntp-task__title">{{ t.title }}</span>
                <span class="ntp-task__status" :style="{ color: statusInfo(t.status).color, background: statusInfo(t.status).bg }">
                  {{ statusInfo(t.status).label }}
                </span>
              </div>
              <div class="ntp-task__meta">
                <span v-if="t.assigneeName">👤 {{ t.assigneeName }}</span>
                <span v-if="t.dueAt" :class="{ 'ntp-task__overdue-date': isOverdue(t.dueAt) }">→ {{ shortDate(t.dueAt) }}</span>
                <span v-if="t.needsReview" class="ntp-task__review-badge">需审核</span>
              </div>
            </div>
          </div>
        </template>
      </div>

      <!-- unlinked tasks -->
      <div v-if="unlinked.length" class="ntp-node ntp-node--unlinked">
        <div class="ntp-node__head">
          <span class="ntp-node__icon">…</span>
          <span class="ntp-node__name">未关联节点</span>
          <span class="ntp-node__stats">{{ unlinked.length }}</span>
        </div>
        <div class="ntp-node__tasks">
          <div v-for="t in unlinked" :key="t.id" class="ntp-task">
            <div class="ntp-task__row">
              <span class="ntp-task__priority" :style="{ color: priorityInfo(t.priority).color }">{{ priorityInfo(t.priority).label }}</span>
              <span class="ntp-task__title">{{ t.title }}</span>
              <span class="ntp-task__status" :style="{ color: statusInfo(t.status).color, background: statusInfo(t.status).bg }">
                {{ statusInfo(t.status).label }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Create Task Drawer -->
    <div v-if="showCreate" class="ntp-overlay" @click.self="showCreate = false">
      <div class="ntp-drawer">
        <h5 class="ntp-drawer__title">新建节点任务</h5>

        <div class="ntp-drawer__field">
          <label>任务名称 <span class="ntp-req">*</span></label>
          <input v-model="form.title" placeholder="例如：准备立案材料" class="ntp-input" />
        </div>

        <div class="ntp-drawer__row">
          <div class="ntp-drawer__field ntp-drawer__half">
            <label>任务类型</label>
            <select v-model="form.taskType" class="ntp-input">
              <option value="">请选择</option>
              <option v-for="t in TASK_TYPE_OPTIONS" :key="t.value" :value="t.value">{{ t.label }}</option>
            </select>
          </div>
          <div class="ntp-drawer__field ntp-drawer__half">
            <label>优先级</label>
            <select v-model="form.priority" class="ntp-input">
              <option value="LOW">低</option>
              <option value="MEDIUM">中</option>
              <option value="HIGH">高</option>
              <option value="URGENT">紧急</option>
            </select>
          </div>
        </div>

        <div class="ntp-drawer__row">
          <div class="ntp-drawer__field ntp-drawer__half">
            <label>负责人</label>
            <input
              :value="form.assigneeName"
              @input="onAssigneeInput"
              :list="membersDatalistId"
              placeholder="选择或输入姓名"
              class="ntp-input"
            />
            <datalist :id="membersDatalistId">
              <option v-for="m in teamMembers" :key="m.userId" :value="m.displayName">{{ m.roleLabel }}</option>
            </datalist>
          </div>
          <div class="ntp-drawer__field ntp-drawer__half">
            <label>截止日期</label>
            <input type="date" v-model="form.dueAt" class="ntp-input" />
          </div>
        </div>

        <div class="ntp-drawer__field">
          <label class="ntp-drawer__checkbox-label">
            <input type="checkbox" v-model="form.needsReview" class="ntp-checkbox" />
            <span>需要审核</span>
          </label>
        </div>

        <div v-if="form.needsReview" class="ntp-drawer__field">
          <label>审核人</label>
          <input
            :value="form.reviewerName"
            @input="onReviewerInput"
            :list="membersDatalistId"
            placeholder="选择或输入审核人"
            class="ntp-input"
          />
        </div>

        <div class="ntp-drawer__field">
          <label>备注</label>
          <textarea v-model="form.note" rows="2" class="ntp-input" placeholder="可选"></textarea>
        </div>

        <div class="ntp-drawer__actions">
          <button class="ntp-btn ntp-btn--cancel" @click="showCreate = false">取消</button>
          <button class="ntp-btn ntp-btn--primary" :disabled="creating || !form.title.trim()" @click="submitCreate">
            {{ creating ? '创建中…' : '创建' }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ntp { margin-top: 4px; }
.ntp-head { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.ntp-head__title { font-size: 0.9375rem; font-weight: 700; color: #1e293b; margin: 0; }
.ntp-head__count { font-size: 0.75rem; color: #64748b; }

.ntp-loading, .ntp-error { text-align: center; padding: 20px; color: #64748b; font-size: 0.875rem; }
.ntp-error { color: #dc2626; }

.ntp-nodes { display: flex; flex-direction: column; gap: 10px; }

/* ── Node group ── */
.ntp-node {
  background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; padding: 10px 14px;
}
.ntp-node--active { border-left: 3px solid #0ea5e9; }
.ntp-node--completed { border-left: 3px solid #22c55e; opacity: 0.85; }
.ntp-node--skipped { border-left: 3px solid #94a3b8; opacity: 0.65; }
.ntp-node--unlinked { border-left: 3px solid #e2e8f0; }

.ntp-node__head {
  display: flex; align-items: center; gap: 8px;
  cursor: pointer; user-select: none; padding: 2px 0;
  margin-bottom: 0;
}
.ntp-node__head:hover .ntp-node__name { color: #0ea5e9; }
.ntp-node--collapsed .ntp-node__head { margin-bottom: 0; }
.ntp-node:not(.ntp-node--collapsed) .ntp-node__head { margin-bottom: 6px; }

.ntp-node__icon { font-size: 0.875rem; width: 18px; text-align: center; flex-shrink: 0; }
.ntp-node__icon--active { color: #0ea5e9; }
.ntp-node__icon--completed { color: #22c55e; }
.ntp-node__icon--skipped { color: #94a3b8; }
.ntp-node__name { font-size: 0.875rem; font-weight: 600; color: #1e293b; flex: 1; }

.ntp-node__gate {
  font-size: 0.625rem; font-weight: 600; padding: 1px 6px; border-radius: 4px; cursor: help;
}
.ntp-node__gate--hard { background: #fef2f2; color: #dc2626; border: 1px solid #fca5a5; }
.ntp-node__gate--soft { background: #fffbeb; color: #b45309; border: 1px solid #fcd34d; }

.ntp-node__stats { font-size: 0.6875rem; color: #64748b; font-weight: 500; }
.ntp-node__empty-hint { font-size: 0.6875rem; color: #cbd5e1; font-style: italic; }
.ntp-node__collapse-icon { font-size: 0.5rem; color: #94a3b8; flex-shrink: 0; }

.ntp-node__add {
  width: 22px; height: 22px; border-radius: 4px; border: 1px dashed #94a3b8;
  background: none; cursor: pointer; font-size: 0.875rem; color: #64748b;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.ntp-node__add:hover { border-color: #0ea5e9; color: #0ea5e9; background: #f0f9ff; }

/* ── Task row ── */
.ntp-node__tasks { display: flex; flex-direction: column; gap: 4px; padding-left: 26px; }

.ntp-task {
  background: #fff; border-radius: 6px; padding: 6px 10px;
  border: 1px solid #e2e8f0; transition: box-shadow 0.15s;
}
.ntp-task:hover { box-shadow: 0 1px 4px rgba(0,0,0,0.04); }
.ntp-task--overdue { border-color: #fca5a5; }

.ntp-task__row { display: flex; align-items: center; gap: 6px; }
.ntp-task__priority { font-size: 0.625rem; font-weight: 700; width: 24px; text-align: center; }
.ntp-task__title { font-size: 0.8125rem; font-weight: 500; color: #1e293b; flex: 1; }
.ntp-task__status {
  font-size: 0.625rem; font-weight: 500; padding: 1px 6px; border-radius: 6px; white-space: nowrap;
}

.ntp-task__meta {
  display: flex; gap: 10px; font-size: 0.6875rem; color: #64748b; margin-top: 2px; padding-left: 30px;
}
.ntp-task__overdue-date { color: #dc2626; font-weight: 600; }
.ntp-task__review-badge { color: #7c3aed; font-weight: 600; }

/* ── Overlay / Drawer ── */
.ntp-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,0.25); z-index: 1000;
  display: flex; align-items: center; justify-content: center;
}
.ntp-drawer {
  background: #fff; border-radius: 10px; padding: 24px; width: 380px; max-width: 90vw;
  box-shadow: 0 8px 30px rgba(0,0,0,0.12);
}
.ntp-drawer__title { font-size: 1rem; font-weight: 700; color: #1e293b; margin: 0 0 16px; }
.ntp-drawer__field { margin-bottom: 12px; }
.ntp-drawer__field label { display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px; }
.ntp-input {
  width: 100%; padding: 6px 10px; border: 1px solid #d1d5db; border-radius: 6px;
  font-size: 0.8125rem; outline: none; box-sizing: border-box;
}
.ntp-input:focus { border-color: #0ea5e9; box-shadow: 0 0 0 2px rgba(14,165,233,0.15); }
textarea.ntp-input { resize: vertical; }

.ntp-drawer__actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; }
.ntp-drawer__row { display: flex; gap: 10px; }
.ntp-drawer__half { flex: 1; min-width: 0; }
.ntp-req { color: #dc2626; }
.ntp-drawer__checkbox-label { display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 0.75rem; font-weight: 600; color: #475569; }
.ntp-checkbox { width: 15px; height: 15px; accent-color: #0ea5e9; cursor: pointer; }
.ntp-btn {
  padding: 6px 16px; border-radius: 6px; font-size: 0.8125rem; font-weight: 500;
  cursor: pointer; border: none;
}
.ntp-btn--cancel { background: #f1f5f9; color: #475569; }
.ntp-btn--cancel:hover { background: #e2e8f0; }
.ntp-btn--primary { background: #0ea5e9; color: #fff; }
.ntp-btn--primary:hover { background: #0284c7; }
.ntp-btn--primary:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
