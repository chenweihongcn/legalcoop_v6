<script setup lang="ts">
/**
 * InvestigationTaskPanel — §10.2.3 调查分支任务面板
 * 围绕线索核实组织调查子任务，支持创建/提交/查看交付物
 */
import { ref, onMounted, watch } from 'vue'
import {
  investigationTaskApi,
  type InvestigationTaskItem,
  type InvestigationTaskStats,
  type InvestigationTaskCreateRequest,
} from '../../api/cases'
import { extractApiError } from '../../composables/useApiError'
import { useToast } from '../../composables/useToast'

const props = defineProps<{ caseId: string; branchId: string; branchTitle: string }>()
const emit = defineEmits<{ (e: 'task-changed'): void }>()
const toast = useToast()

const loading = ref(false)
const error = ref('')
const tasks = ref<InvestigationTaskItem[]>([])
const stats = ref<InvestigationTaskStats>({ total: 0, done: 0, pending: 0 })

// create form
const showCreate = ref(false)
const creating = ref(false)
const form = ref<InvestigationTaskCreateRequest>({ title: '', priority: 'MEDIUM', note: '' })

// submit form
const showSubmit = ref(false)
const submitting = ref(false)
const submitTaskId = ref('')
const submitForm = ref({ resultSummary: '' })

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

const PRIORITY_META: Record<string, { label: string; color: string }> = {
  LOW:    { label: '低', color: '#94a3b8' },
  MEDIUM: { label: '中', color: '#0369a1' },
  NORMAL: { label: '中', color: '#0369a1' },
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
function isTerminal(s: string): boolean {
  return ['DONE', 'COMPLETED', 'CANCELLED'].includes(s)
}

async function fetchTasks() {
  loading.value = true
  error.value = ''
  try {
    const data = await investigationTaskApi.list(props.caseId, props.branchId)
    tasks.value = data.tasks
    stats.value = data.stats
  } catch (e: any) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

function openCreate() {
  form.value = { title: '', priority: 'MEDIUM', note: '' }
  showCreate.value = true
}

async function submitCreate() {
  if (!form.value.title.trim()) return
  creating.value = true
  try {
    await investigationTaskApi.create(props.caseId, props.branchId, {
      ...form.value,
      title: form.value.title.trim(),
    })
    toast.success('调查任务已创建')
    showCreate.value = false
    emit('task-changed')
    await fetchTasks()
  } catch (e: any) {
    toast.error(extractApiError(e).message)
  } finally {
    creating.value = false
  }
}

function openSubmit(taskId: string) {
  submitTaskId.value = taskId
  submitForm.value = { resultSummary: '' }
  showSubmit.value = true
}

async function doSubmit() {
  submitting.value = true
  try {
    await investigationTaskApi.submit(
      props.caseId, props.branchId, submitTaskId.value,
      { resultSummary: submitForm.value.resultSummary || undefined }
    )
    toast.success('任务已提交')
    showSubmit.value = false
    emit('task-changed')
    await fetchTasks()
  } catch (e: any) {
    toast.error(extractApiError(e).message)
  } finally {
    submitting.value = false
  }
}

watch(() => props.branchId, fetchTasks)
onMounted(fetchTasks)
</script>

<template>
  <section class="itp">
    <div class="itp-head">
      <span class="itp-head__icon">☑</span>
      <span class="itp-head__title">调查子任务</span>
      <span class="itp-head__stats" v-if="stats.total">
        {{ stats.done }}/{{ stats.total }} 完成
      </span>
      <button class="itp-head__add" @click="openCreate" title="新建调查任务">+ 新建</button>
    </div>

    <div v-if="loading" class="itp-loading">加载中…</div>
    <div v-else-if="error" class="itp-error">{{ error }}</div>

    <div v-else-if="tasks.length" class="itp-tasks">
      <div v-for="t in tasks" :key="t.id" class="itp-task"
           :class="{ 'itp-task--done': isTerminal(t.status), 'itp-task--overdue': isOverdue(t.dueAt) && !isTerminal(t.status) }">
        <div class="itp-task__row">
          <span class="itp-task__priority" :style="{ color: priorityInfo(t.priority).color }">
            {{ priorityInfo(t.priority).label }}
          </span>
          <span class="itp-task__title">{{ t.title }}</span>
          <span class="itp-task__status" :style="{ color: statusInfo(t.status).color, background: statusInfo(t.status).bg }">
            {{ statusInfo(t.status).label }}
          </span>
        </div>

        <div class="itp-task__meta">
          <span v-if="t.assigneeName">👤 {{ t.assigneeName }}</span>
          <span v-if="t.dueAt" :class="{ 'itp-task__overdue-date': isOverdue(t.dueAt) && !isTerminal(t.status) }">
            → {{ shortDate(t.dueAt) }}
          </span>
          <span v-if="t.needsReview" class="itp-task__review-badge">需审核</span>
          <span v-if="t.deliverables?.length" class="itp-task__deliverable-count">
            📎 {{ t.deliverables.length }}
          </span>
        </div>

        <div v-if="t.resultSummary" class="itp-task__result">
          📝 {{ t.resultSummary }}
        </div>

        <!-- Submit button for active tasks -->
        <button v-if="t.status === 'ASSIGNED' || t.status === 'WORKING'"
                class="itp-task__submit-btn" @click="openSubmit(t.id)">
          提交结果
        </button>
      </div>
    </div>

    <div v-else class="itp-empty">暂无调查任务，点击“新建”添加</div>

    <!-- Create Task Drawer -->
    <div v-if="showCreate" class="itp-overlay" @click.self="showCreate = false">
      <div class="itp-drawer">
        <h5 class="itp-drawer__title">新建调查任务</h5>
        <p class="itp-drawer__subtitle">线索：{{ branchTitle }}</p>
        <div class="itp-drawer__field">
          <label>任务名称 *</label>
          <input v-model="form.title" placeholder="例如：联系前员工核实" class="itp-input" />
        </div>
        <div class="itp-drawer__field">
          <label>优先级</label>
          <select v-model="form.priority" class="itp-input">
            <option value="LOW">低</option>
            <option value="MEDIUM">中</option>
            <option value="HIGH">高</option>
            <option value="URGENT">紧急</option>
          </select>
        </div>
        <div class="itp-drawer__field">
          <label>备注</label>
          <textarea v-model="form.note" rows="2" class="itp-input" placeholder="调查要求、交付期限等"></textarea>
        </div>
        <div class="itp-drawer__actions">
          <button class="itp-btn itp-btn--cancel" @click="showCreate = false">取消</button>
          <button class="itp-btn itp-btn--primary" :disabled="creating || !form.title.trim()" @click="submitCreate">
            {{ creating ? '创建中…' : '创建' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Submit Result Drawer -->
    <div v-if="showSubmit" class="itp-overlay" @click.self="showSubmit = false">
      <div class="itp-drawer">
        <h5 class="itp-drawer__title">提交调查结果</h5>
        <div class="itp-drawer__field">
          <label>结果说明</label>
          <textarea v-model="submitForm.resultSummary" rows="4" class="itp-input"
                    placeholder="看到了什么、怎么得出的、还缺什么…"></textarea>
        </div>
        <div class="itp-drawer__actions">
          <button class="itp-btn itp-btn--cancel" @click="showSubmit = false">取消</button>
          <button class="itp-btn itp-btn--primary" :disabled="submitting" @click="doSubmit">
            {{ submitting ? '提交中…' : '提交' }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.itp { margin-top: 10px; padding: 10px 14px; background: #fafbfc; border-radius: 8px; border: 1px solid #e2e8f0; }

.itp-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.itp-head__icon { font-size: 0.875rem; }
.itp-head__title { font-size: 0.8125rem; font-weight: 600; color: #1e293b; }
.itp-head__stats { font-size: 0.6875rem; color: #64748b; margin-left: auto; }
.itp-head__add {
  font-size: 0.75rem; color: #0e7490; background: none; border: 1px dashed #0e7490;
  border-radius: 4px; padding: 2px 10px; cursor: pointer;
}
.itp-head__add:hover { background: #ecfeff; }

.itp-loading, .itp-error, .itp-empty { text-align: center; padding: 12px; color: #94a3b8; font-size: 0.8125rem; }
.itp-error { color: #dc2626; }

/* ── Tasks ── */
.itp-tasks { display: flex; flex-direction: column; gap: 6px; }

.itp-task {
  background: #fff; border-radius: 6px; padding: 8px 10px;
  border: 1px solid #e2e8f0; transition: box-shadow 0.15s;
}
.itp-task:hover { box-shadow: 0 1px 4px rgba(0,0,0,0.04); }
.itp-task--done { opacity: 0.65; }
.itp-task--overdue { border-color: #fca5a5; }

.itp-task__row { display: flex; align-items: center; gap: 6px; }
.itp-task__priority { font-size: 0.625rem; font-weight: 700; width: 24px; text-align: center; }
.itp-task__title { font-size: 0.8125rem; font-weight: 500; color: #1e293b; flex: 1; }
.itp-task__status { font-size: 0.625rem; font-weight: 500; padding: 1px 6px; border-radius: 6px; white-space: nowrap; }

.itp-task__meta { display: flex; gap: 10px; font-size: 0.6875rem; color: #64748b; margin-top: 3px; padding-left: 30px; }
.itp-task__overdue-date { color: #dc2626; font-weight: 600; }
.itp-task__review-badge { color: #7c3aed; font-weight: 600; }
.itp-task__deliverable-count { color: #0e7490; }

.itp-task__result {
  margin-top: 4px; padding: 4px 8px 4px 30px; font-size: 0.75rem; color: #475569;
  background: #f8fafc; border-radius: 4px;
}

.itp-task__submit-btn {
  margin-top: 6px; margin-left: 30px; font-size: 0.6875rem; color: #0e7490;
  background: #ecfeff; border: 1px solid #a5f3fc; border-radius: 4px;
  padding: 3px 10px; cursor: pointer;
}
.itp-task__submit-btn:hover { background: #cffafe; }

/* ── Overlay / Drawer ── */
.itp-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,0.25); z-index: 1000;
  display: flex; align-items: center; justify-content: center;
}
.itp-drawer {
  background: #fff; border-radius: 10px; padding: 24px; width: 380px; max-width: 90vw;
  box-shadow: 0 8px 30px rgba(0,0,0,0.12);
}
.itp-drawer__title { font-size: 1rem; font-weight: 700; color: #1e293b; margin: 0 0 4px; }
.itp-drawer__subtitle { font-size: 0.75rem; color: #64748b; margin: 0 0 14px; }
.itp-drawer__field { margin-bottom: 12px; }
.itp-drawer__field label { display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 4px; }
.itp-input {
  width: 100%; padding: 6px 10px; border: 1px solid #d1d5db; border-radius: 6px;
  font-size: 0.8125rem; outline: none; box-sizing: border-box;
}
.itp-input:focus { border-color: #0e7490; box-shadow: 0 0 0 2px rgba(14,116,144,0.15); }
textarea.itp-input { resize: vertical; }

.itp-drawer__actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; }
.itp-btn { padding: 6px 16px; border-radius: 6px; font-size: 0.8125rem; font-weight: 500; cursor: pointer; border: none; }
.itp-btn--cancel { background: #f1f5f9; color: #475569; }
.itp-btn--cancel:hover { background: #e2e8f0; }
.itp-btn--primary { background: #0e7490; color: #fff; }
.itp-btn--primary:hover { background: #0c6378; }
.itp-btn--primary:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
