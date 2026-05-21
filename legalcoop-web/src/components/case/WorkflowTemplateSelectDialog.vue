<template>
  <div class="wtsd-overlay" @click.self="$emit('close')">
    <div class="wtsd-box">
      <!-- 头部 -->
      <div class="wtsd-head">
        <span class="wtsd-title">选择工作流模板</span>
        <button class="wtsd-close" @click="$emit('close')">✕</button>
      </div>

      <!-- 错误 -->
      <div v-if="error" class="wtsd-error">{{ error }}</div>

      <!-- 加载 -->
      <div v-if="loading" class="wtsd-loading">加载中…</div>

      <template v-else>
        <!-- 筛选提示 -->
        <div v-if="procType" class="wtsd-hint">
          当前程序类型：<b>{{ procTypeLabel }}</b>，已优先展示匹配模板
        </div>

        <!-- 租户模板 -->
        <section v-if="tenantTemplates.length" class="wtsd-section">
          <div class="wtsd-section-title">
            <span class="wtsd-badge wtsd-badge--tenant">本团队</span>
            自定义模板
            <button class="wtsd-link-btn" @click="$emit('create')">+ 新建模板</button>
          </div>
          <div
            v-for="t in tenantTemplates" :key="t.id"
            class="wtsd-card"
            :class="{ 'wtsd-card--selected': selectedId === t.id }"
            @click="selectedId = t.id"
          >
            <div class="wtsd-card-name">{{ t.templateName }}</div>
            <div class="wtsd-card-meta">
              <span v-if="t.procedureType" class="wtsd-tag">{{ t.procedureType }}</span>
              <span class="wtsd-tag wtsd-tag--nodes">{{ t.nodeCount }} 个节点</span>
              <span v-if="t.sourceType === 'FORKED_FROM_PLATFORM'" class="wtsd-tag wtsd-tag--forked">fork 自平台</span>
            </div>
            <div v-if="t.description" class="wtsd-card-desc">{{ t.description }}</div>
            <div class="wtsd-card-nodes" v-if="t.nodes?.length">
              <span v-for="(n, i) in t.nodes" :key="n.id" class="wtsd-node-chip">
                {{ n.nodeName }}<span v-if="i < t.nodes.length - 1"> →</span>
              </span>
            </div>
            <div class="wtsd-card-actions" @click.stop>
              <button class="wtsd-link-btn" @click="$emit('edit', t)">编辑</button>
              <button class="wtsd-link-btn wtsd-link-btn--danger" @click="confirmDelete(t)">删除</button>
            </div>
          </div>
        </section>

        <!-- 空租户模板提示 -->
        <section v-else class="wtsd-section">
          <div class="wtsd-section-title">
            <span class="wtsd-badge wtsd-badge--tenant">本团队</span>
            自定义模板
          </div>
          <div class="wtsd-empty">
            暂无自定义模板
            <button class="wtsd-link-btn" @click="$emit('create')">+ 新建模板</button>
            或从平台模板复制
          </div>
        </section>

        <!-- 平台模板 -->
        <section class="wtsd-section">
          <div class="wtsd-section-title">
            <span class="wtsd-badge wtsd-badge--platform">平台</span>
            预置模板（只读）
          </div>
          <div
            v-for="t in platformTemplates" :key="t.id"
            class="wtsd-card"
            :class="{ 'wtsd-card--selected': selectedId === t.id }"
            @click="selectedId = t.id"
          >
            <div class="wtsd-card-name">{{ t.templateName }}</div>
            <div class="wtsd-card-meta">
              <span v-if="t.procedureType" class="wtsd-tag">{{ t.procedureType }}</span>
              <span class="wtsd-tag wtsd-tag--nodes">{{ t.nodeCount }} 个节点</span>
            </div>
            <div v-if="t.description" class="wtsd-card-desc">{{ t.description }}</div>
            <div class="wtsd-card-nodes" v-if="t.nodes?.length">
              <span v-for="(n, i) in t.nodes" :key="n.id" class="wtsd-node-chip">
                {{ n.nodeName }}<span v-if="i < t.nodes.length - 1"> →</span>
              </span>
            </div>
            <div class="wtsd-card-actions" @click.stop>
              <button class="wtsd-link-btn" @click="forkTemplate(t)">复制到我的模板</button>
            </div>
          </div>
        </section>
      </template>

      <!-- 底部操作 -->
      <div class="wtsd-footer">
        <button class="wtsd-btn wtsd-btn--ghost" @click="$emit('close')">取消</button>
        <button
          class="wtsd-btn wtsd-btn--primary"
          :disabled="!selectedId || confirming"
          @click="confirmInit"
        >
          {{ confirming ? '初始化中…' : '⚡ 使用此模板初始化' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import apiClient from '../../api/client'

export interface WorkflowTemplate {
  id: string
  procedureType: string | null
  templateName: string
  description: string | null
  isDefault: boolean
  nodeCount: number
  version: number
  status: string
  sourceType: string
  sourceTemplateId: string | null
  scope: 'TENANT' | 'PLATFORM'
  nodes: { id: string; nodeCode: string; nodeName: string; weight: number; sortOrder: number; gateMode: string; description: string | null }[]
}

const props = defineProps<{
  proceedingId: string
  procType?: string | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'inited', data: { instanceId: string; templateId: string; nodeCount: number }): void
  (e: 'create'): void
  (e: 'edit', template: WorkflowTemplate): void
}>()

const loading = ref(false)
const error = ref('')
const confirming = ref(false)
const selectedId = ref<string | null>(null)
const allTemplates = ref<WorkflowTemplate[]>([])

const PROC_TYPE_LABELS: Record<string, string> = {
  CIVIL_LITIGATION: '民事诉讼', CRIMINAL_LITIGATION: '刑事诉讼',
  ADMINISTRATIVE_LITIGATION: '行政诉讼', COMMERCIAL_ARBITRATION: '商事仲裁',
  LABOR_ARBITRATION: '劳动仲裁', EXECUTION: '执行程序',
  PRESERVATION: '保全程序', CRIMINAL_PROSECUTION: '刑事控告',
}
const procTypeLabel = computed(() => props.procType ? (PROC_TYPE_LABELS[props.procType] || props.procType) : '')

const tenantTemplates = computed(() =>
  allTemplates.value.filter(t => t.scope === 'TENANT')
)
const platformTemplates = computed(() =>
  allTemplates.value.filter(t => t.scope === 'PLATFORM')
)

async function loadTemplates() {
  loading.value = true
  error.value = ''
  try {
    const params = props.procType ? `?procedureType=${props.procType}` : ''
    const res = await apiClient.get(`/api/tenant/workflow-templates${params}`)
    allTemplates.value = res.data?.data ?? []
    // 默认选中第一个租户模板（或第一个平台模板）
    const first = allTemplates.value[0]
    if (first) selectedId.value = first.id
  } catch (e: any) {
    error.value = '加载模板失败'
  } finally {
    loading.value = false
  }
}

async function forkTemplate(t: WorkflowTemplate) {
  try {
    const res = await apiClient.post(`/api/tenant/workflow-templates/fork/${t.id}`, {})
    await loadTemplates()
    selectedId.value = res.data?.data?.id ?? null
  } catch {
    error.value = '复制模板失败'
  }
}

async function confirmDelete(t: WorkflowTemplate) {
  if (!confirm(`确认删除模板「${t.templateName}」？`)) return
  try {
    await apiClient.delete(`/api/tenant/workflow-templates/${t.id}`)
    await loadTemplates()
  } catch {
    error.value = '删除失败'
  }
}

async function confirmInit() {
  if (!selectedId.value) return
  confirming.value = true
  error.value = ''
  try {
    const res = await apiClient.post(`/api/tenant/proceedings/${props.proceedingId}/workflow/init`, {
      templateId: selectedId.value
    })
    emit('inited', res.data?.data)
  } catch (e: any) {
    const msg = e?.response?.data?.message || '初始化失败'
    error.value = msg
  } finally {
    confirming.value = false
  }
}

// 供父组件刷新列表（编辑/新建后）
function refresh() { loadTemplates() }
defineExpose({ refresh })

onMounted(loadTemplates)
</script>

<style scoped>
.wtsd-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,0.55);
  display: flex; align-items: center; justify-content: center; z-index: 1100;
}
.wtsd-box {
  background: var(--color-bg, #1a1a2e); border: 1px solid var(--color-border, #2a2a4a);
  border-radius: 14px; width: 660px; max-width: 95vw; max-height: 85vh;
  display: flex; flex-direction: column; overflow: hidden;
}
.wtsd-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 18px 22px 14px; border-bottom: 1px solid var(--color-border, #2a2a4a);
  flex-shrink: 0;
}
.wtsd-title { font-size: 16px; font-weight: 700; }
.wtsd-close {
  background: none; border: none; color: var(--color-text-muted, #888);
  font-size: 16px; cursor: pointer; padding: 2px 6px;
}
.wtsd-close:hover { color: var(--color-text, #fff); }
.wtsd-error {
  margin: 10px 22px 0; padding: 8px 12px; background: rgba(239,68,68,0.12);
  border: 1px solid rgba(239,68,68,0.3); border-radius: 6px;
  color: #f87171; font-size: 12px;
}
.wtsd-loading { padding: 32px; text-align: center; color: var(--color-text-muted, #888); }
.wtsd-hint {
  margin: 10px 22px 0; padding: 6px 10px; background: rgba(88,86,214,0.08);
  border-radius: 6px; font-size: 12px; color: var(--color-text-muted, #888);
}
.wtsd-hint b { color: var(--color-primary, #5856d6); }

/* 滚动区域 */
.wtsd-section { padding: 14px 22px 0; }
.wtsd-section:last-of-type { padding-bottom: 10px; }
.wtsd-section-title {
  display: flex; align-items: center; gap: 8px;
  font-size: 12px; font-weight: 600; color: var(--color-text-muted, #888);
  margin-bottom: 10px;
}
.wtsd-badge {
  display: inline-block; padding: 2px 7px; border-radius: 20px; font-size: 10px; font-weight: 700;
}
.wtsd-badge--tenant { background: rgba(88,86,214,0.18); color: #8b8fe8; }
.wtsd-badge--platform { background: rgba(16,185,129,0.14); color: #34d399; }

.wtsd-card {
  border: 1.5px solid var(--color-border, #2a2a4a); border-radius: 10px;
  padding: 12px 14px; margin-bottom: 8px; cursor: pointer; transition: border-color .15s, background .15s;
}
.wtsd-card:hover { border-color: var(--color-primary, #5856d6); background: rgba(88,86,214,0.05); }
.wtsd-card--selected { border-color: var(--color-primary, #5856d6); background: rgba(88,86,214,0.08); }
.wtsd-card-name { font-size: 14px; font-weight: 600; margin-bottom: 5px; }
.wtsd-card-meta { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 5px; }
.wtsd-tag {
  display: inline-block; padding: 1px 7px; border-radius: 4px; font-size: 11px;
  background: rgba(255,255,255,0.07); color: var(--color-text-muted, #888);
}
.wtsd-tag--nodes { color: var(--color-primary, #5856d6); background: rgba(88,86,214,0.1); }
.wtsd-tag--forked { color: #f59e0b; background: rgba(245,158,11,0.1); }
.wtsd-card-desc { font-size: 12px; color: var(--color-text-muted, #888); margin-bottom: 5px; }
.wtsd-card-nodes {
  display: flex; flex-wrap: wrap; gap: 4px; font-size: 11px;
  color: var(--color-text-muted, #888); margin-bottom: 6px;
}
.wtsd-node-chip { white-space: nowrap; }
.wtsd-card-actions { display: flex; gap: 12px; }
.wtsd-link-btn {
  background: none; border: none; cursor: pointer; font-size: 12px;
  color: var(--color-primary, #5856d6); padding: 0; text-decoration: underline; text-underline-offset: 2px;
}
.wtsd-link-btn:hover { opacity: 0.8; }
.wtsd-link-btn--danger { color: #f87171; }
.wtsd-empty {
  padding: 16px; text-align: center; font-size: 13px;
  color: var(--color-text-muted, #888); border: 1px dashed var(--color-border, #2a2a4a);
  border-radius: 8px; display: flex; align-items: center; justify-content: center; gap: 8px;
}

/* 主体可滚动 */
.wtsd-box > section, .wtsd-box > .wtsd-hint, .wtsd-box > .wtsd-loading,
.wtsd-box > .wtsd-error { overflow-y: auto; }
.wtsd-box { overflow-y: auto; }

.wtsd-footer {
  display: flex; justify-content: flex-end; gap: 10px;
  padding: 14px 22px; border-top: 1px solid var(--color-border, #2a2a4a);
  flex-shrink: 0; background: var(--color-bg, #1a1a2e);
}
.wtsd-btn {
  padding: 7px 18px; border-radius: 8px; font-size: 13px; font-weight: 600;
  cursor: pointer; border: none; transition: opacity .15s;
}
.wtsd-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.wtsd-btn--ghost {
  background: transparent; border: 1px solid var(--color-border, #2a2a4a);
  color: var(--color-text-muted, #888);
}
.wtsd-btn--ghost:hover:not(:disabled) { border-color: var(--color-text-muted, #888); }
.wtsd-btn--primary { background: var(--color-primary, #5856d6); color: #fff; }
.wtsd-btn--primary:hover:not(:disabled) { opacity: 0.85; }
</style>
