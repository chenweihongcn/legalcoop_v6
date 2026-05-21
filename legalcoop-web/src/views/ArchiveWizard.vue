<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { archiveApi, type CreateSnapshotRequest } from '../api/archive'
import { documentApi, type DocumentListItem } from '../api/documents'

const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{ (e: 'done'): void; (e: 'cancel'): void }>()

// Steps: 1=Select docs, 2=Configure, 3=Confirm
const step = ref(1)
const loading = ref(false)
const submitting = ref(false)
const error = ref('')

// Step 1: Document selection
const allDocs = ref<DocumentListItem[]>([])
const selectedIds = ref<Set<string>>(new Set())

// Step 2: Configuration
const archiveName = ref('')
const archiveType = ref<'STAGE' | 'FINAL'>('STAGE')
const processStage = ref('')
const retentionYears = ref(10)
const remark = ref('')

// Computed
const selectedDocs = computed(() => allDocs.value.filter(d => selectedIds.value.has(d.documentId)))
const finalizedDocs = computed(() => allDocs.value.filter(d => d.status === 'FINALIZED' || d.status === 'ARCHIVED'))
const draftDocs = computed(() => allDocs.value.filter(d => d.status === 'DRAFT' || d.status === 'REVIEWING'))

const stageOptions = [
  { value: 'INVESTIGATION', label: '调查阶段' },
  { value: 'LITIGATION', label: '诉讼阶段' },
  { value: 'EXECUTION', label: '执行阶段' },
  { value: 'SETTLEMENT', label: '和解阶段' },
  { value: 'CLOSURE', label: '结案阶段' },
]
const retentionOptions = [
  { value: 5, label: '5年' },
  { value: 10, label: '10年（默认）' },
  { value: 20, label: '20年' },
  { value: 99, label: '永久保管' },
]

async function fetchDocs() {
  loading.value = true
  try {
    allDocs.value = await documentApi.listDocuments(props.caseId)
    // Auto-select all finalized docs
    finalizedDocs.value.forEach(d => selectedIds.value.add(d.documentId))
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '加载文档失败' }
  finally { loading.value = false }
}

function toggleDoc(id: string) {
  if (selectedIds.value.has(id)) selectedIds.value.delete(id)
  else selectedIds.value.add(id)
}

function selectAll() { allDocs.value.forEach(d => selectedIds.value.add(d.documentId)) }
function deselectAll() { selectedIds.value.clear() }
function selectFinalized() {
  selectedIds.value.clear()
  finalizedDocs.value.forEach(d => selectedIds.value.add(d.documentId))
}

function nextStep() {
  if (step.value === 1 && selectedIds.value.size === 0) { error.value = '请至少选择一份文档'; return }
  if (step.value === 2 && !archiveName.value.trim()) { error.value = '请输入归档名称'; return }
  error.value = ''
  step.value++
}

function prevStep() { error.value = ''; step.value-- }

async function submit() {
  submitting.value = true; error.value = ''
  try {
    const req: CreateSnapshotRequest = {
      archiveName: archiveName.value.trim(),
      archiveType: archiveType.value,
      processStage: processStage.value || undefined,
      documentIds: [...selectedIds.value],
      retentionYears: retentionYears.value,
      remark: remark.value || undefined,
    }
    await archiveApi.createSnapshot(props.caseId, req)
    emit('done')
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建归档失败' }
  finally { submitting.value = false }
}

function formatSize(bytes: number | null): string {
  if (!bytes) return '-'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
}

const statusLabel: Record<string, string> = { DRAFT: '草稿', REVIEWING: '审核中', FINALIZED: '已定稿', ARCHIVED: '已归档' }
const statusClass: Record<string, string> = { DRAFT: 'draft', REVIEWING: 'reviewing', FINALIZED: 'finalized', ARCHIVED: 'archived' }

onMounted(fetchDocs)
</script>

<template>
  <div class="wizard-overlay" @click.self="emit('cancel')">
    <div class="wizard-dialog">
      <!-- Header -->
      <div class="wizard-header">
        <h3>📁 新建文档归档</h3>
        <button class="btn-close" @click="emit('cancel')">✕</button>
      </div>

      <!-- Progress -->
      <div class="wizard-progress">
        <div class="step-item" :class="{ active: step >= 1, done: step > 1 }">
          <span class="step-num">1</span><span class="step-label">选择文档</span>
        </div>
        <div class="step-line" :class="{ done: step > 1 }"></div>
        <div class="step-item" :class="{ active: step >= 2, done: step > 2 }">
          <span class="step-num">2</span><span class="step-label">归档配置</span>
        </div>
        <div class="step-line" :class="{ done: step > 2 }"></div>
        <div class="step-item" :class="{ active: step >= 3 }">
          <span class="step-num">3</span><span class="step-label">确认归档</span>
        </div>
      </div>

      <div v-if="error" class="error-banner">{{ error }}</div>

      <!-- Step 1: Select Documents -->
      <div v-if="step === 1" class="wizard-body">
        <div v-if="loading" class="loading-state">加载文档列表...</div>
        <template v-else>
          <div class="doc-toolbar">
            <span class="select-info">已选 {{ selectedIds.size }} / {{ allDocs.length }} 份</span>
            <button class="btn-sm" @click="selectAll">全选</button>
            <button class="btn-sm" @click="selectFinalized">仅定稿</button>
            <button class="btn-sm" @click="deselectAll">清空</button>
          </div>

          <div v-if="draftDocs.length" class="draft-warn">
            ⚠ {{ draftDocs.length }} 份草稿/审核中文档（建议先定稿再归档）
          </div>

          <div class="doc-list">
            <div v-for="doc in allDocs" :key="doc.documentId" class="doc-item"
                 :class="{ selected: selectedIds.has(doc.documentId) }"
                 @click="toggleDoc(doc.documentId)">
              <input type="checkbox" :checked="selectedIds.has(doc.documentId)" @click.stop="toggleDoc(doc.documentId)" />
              <div class="doc-info">
                <span class="doc-title">{{ doc.title }}</span>
                <span class="doc-meta">{{ doc.documentType }} · {{ formatSize(doc.fileSize) }}</span>
              </div>
              <span class="doc-status" :class="statusClass[doc.status]">{{ statusLabel[doc.status] || doc.status }}</span>
            </div>
          </div>
        </template>
      </div>

      <!-- Step 2: Configuration -->
      <div v-if="step === 2" class="wizard-body">
        <div class="form-block">
          <label>📝 归档名称 <span class="required">*</span></label>
          <input v-model="archiveName" placeholder="如：二审材料归档、执行阶段全套文书" maxlength="200" />
        </div>

        <div class="form-block">
          <label>📂 归档类型</label>
          <div class="type-options">
            <div class="type-opt" :class="{ active: archiveType === 'STAGE' }" @click="archiveType = 'STAGE'">
              <strong>📋 阶段归档</strong>
              <span>按流程阶段保存文档快照，可创建多个</span>
            </div>
            <div class="type-opt" :class="{ active: archiveType === 'FINAL' }" @click="archiveType = 'FINAL'">
              <strong>🏛 终局归档</strong>
              <span>结案时创建完整卷宗包，仅可创建一个</span>
            </div>
          </div>
        </div>

        <div class="form-row">
          <div class="form-block">
            <label>📍 流程阶段</label>
            <select v-model="processStage">
              <option value="">不指定</option>
              <option v-for="s in stageOptions" :key="s.value" :value="s.value">{{ s.label }}</option>
            </select>
          </div>
          <div class="form-block">
            <label>⏱ 保管期限</label>
            <select v-model.number="retentionYears">
              <option v-for="r in retentionOptions" :key="r.value" :value="r.value">{{ r.label }}</option>
            </select>
          </div>
        </div>

        <div class="form-block">
          <label>💬 备注</label>
          <textarea v-model="remark" rows="2" placeholder="归档说明（可选）"></textarea>
        </div>
      </div>

      <!-- Step 3: Confirm -->
      <div v-if="step === 3" class="wizard-body">
        <div class="confirm-summary">
          <h4>📦 归档确认</h4>
          <div class="confirm-grid">
            <div class="cg-item"><span class="cg-label">归档名称</span><span class="cg-value">{{ archiveName }}</span></div>
            <div class="cg-item"><span class="cg-label">类型</span><span class="cg-value">{{ archiveType === 'FINAL' ? '终局归档' : '阶段归档' }}</span></div>
            <div class="cg-item"><span class="cg-label">文档数量</span><span class="cg-value">{{ selectedIds.size }} 份</span></div>
            <div class="cg-item"><span class="cg-label">保管期限</span><span class="cg-value">{{ retentionYears >= 99 ? '永久' : retentionYears + '年' }}</span></div>
            <div class="cg-item" v-if="processStage"><span class="cg-label">阶段</span><span class="cg-value">{{ stageOptions.find(s => s.value === processStage)?.label }}</span></div>
          </div>

          <div class="confirm-docs">
            <h5>📄 包含文档</h5>
            <div class="cd-list">
              <div v-for="doc in selectedDocs" :key="doc.documentId" class="cd-item">
                <span>{{ doc.title }}</span>
                <span class="cd-type">{{ doc.documentType }}</span>
              </div>
            </div>
          </div>

          <div class="confirm-notice">
            ⚠ 归档将创建文档快照，记录当前时刻的文档清单与完整性摘要。后续可封存为不可修改状态。
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="wizard-footer">
        <button v-if="step > 1" class="btn-ghost" @click="prevStep">← 上一步</button>
        <div class="footer-spacer"></div>
        <button v-if="step < 3" class="btn-primary" @click="nextStep">下一步 →</button>
        <button v-if="step === 3" class="btn-primary" :disabled="submitting" @click="submit">
          {{ submitting ? '创建中...' : '✓ 确认创建归档' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.wizard-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); z-index: 1000; display: flex; align-items: center; justify-content: center; }
.wizard-dialog { background: var(--color-bg, #121212); border: 1px solid var(--color-border, #333); border-radius: 16px; width: 640px; max-width: 95vw; max-height: 85vh; display: flex; flex-direction: column; }

.wizard-header { display: flex; justify-content: space-between; align-items: center; padding: 18px 24px 0; }
.wizard-header h3 { font-size: 18px; font-weight: 800; margin: 0; }
.btn-close { background: none; border: none; color: var(--color-text-secondary, #aaa); font-size: 18px; cursor: pointer; padding: 4px 8px; }

/* Progress */
.wizard-progress { display: flex; align-items: center; justify-content: center; gap: 0; padding: 16px 24px; }
.step-item { display: flex; align-items: center; gap: 6px; }
.step-num { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--color-border, #444); display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; color: var(--color-text-secondary, #aaa); }
.step-item.active .step-num { border-color: var(--color-primary, #5856d6); color: var(--color-primary, #5856d6); background: rgba(88,86,214,0.1); }
.step-item.done .step-num { border-color: #34c759; background: #34c759; color: #fff; }
.step-label { font-size: 12px; color: var(--color-text-secondary, #aaa); font-weight: 600; }
.step-item.active .step-label { color: var(--color-text, #fff); }
.step-line { width: 40px; height: 2px; background: var(--color-border, #444); margin: 0 8px; }
.step-line.done { background: #34c759; }

.error-banner { background: rgba(255,59,48,0.1); color: #ff3b30; padding: 8px 12px; border-radius: 8px; font-size: 12px; margin: 0 24px; }
.loading-state { text-align: center; padding: 32px; color: var(--color-text-secondary, #aaa); }

.wizard-body { flex: 1; overflow-y: auto; padding: 16px 24px; }

/* Step 1 */
.doc-toolbar { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.select-info { font-size: 13px; font-weight: 600; flex: 1; }
.btn-sm { padding: 4px 10px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: var(--color-surface, #1e1e1e); color: var(--color-text, #fff); font-size: 11px; cursor: pointer; }
.draft-warn { font-size: 12px; color: #ff9500; background: rgba(255,149,0,0.06); padding: 6px 10px; border-radius: 6px; margin-bottom: 8px; }

.doc-list { display: flex; flex-direction: column; gap: 2px; max-height: 360px; overflow-y: auto; }
.doc-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid transparent; border-radius: 6px; cursor: pointer; }
.doc-item:hover { background: rgba(255,255,255,0.03); }
.doc-item.selected { background: rgba(88,86,214,0.06); border-color: rgba(88,86,214,0.2); }
.doc-item input[type="checkbox"] { accent-color: var(--color-primary, #5856d6); }
.doc-info { flex: 1; }
.doc-title { font-size: 13px; font-weight: 500; display: block; }
.doc-meta { font-size: 10px; color: var(--color-text-secondary, #aaa); }
.doc-status { font-size: 10px; padding: 2px 6px; border-radius: 4px; }
.doc-status.finalized { color: #34c759; background: rgba(52,199,89,0.1); }
.doc-status.archived { color: #007aff; background: rgba(0,122,255,0.1); }
.doc-status.draft { color: #ff9500; background: rgba(255,149,0,0.1); }
.doc-status.reviewing { color: #5856d6; background: rgba(88,86,214,0.1); }

/* Step 2 */
.form-block { margin-bottom: 14px; }
.form-block label { display: block; font-size: 12px; color: var(--color-text-secondary, #aaa); font-weight: 600; margin-bottom: 6px; }
.required { color: #ff3b30; }
.form-block input, .form-block select, .form-block textarea {
  width: 100%; padding: 8px 10px; border: 1px solid var(--color-border, #333); border-radius: 6px;
  background: var(--color-bg, #121212); color: var(--color-text, #fff); font-size: 13px; font-family: inherit;
}
.form-block textarea { resize: vertical; }
.form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

.type-options { display: flex; flex-direction: column; gap: 6px; }
.type-opt { padding: 10px 14px; border: 2px solid var(--color-border, #333); border-radius: 8px; cursor: pointer; transition: all 0.15s; }
.type-opt:hover { border-color: var(--color-primary, #5856d6); }
.type-opt.active { border-color: var(--color-primary, #5856d6); background: rgba(88,86,214,0.06); }
.type-opt strong { font-size: 13px; display: block; }
.type-opt span { font-size: 11px; color: var(--color-text-secondary, #aaa); }

/* Step 3 */
.confirm-summary h4 { font-size: 15px; font-weight: 700; margin: 0 0 12px; }
.confirm-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-bottom: 16px; }
.cg-item { padding: 8px; background: rgba(255,255,255,0.02); border-radius: 6px; }
.cg-label { display: block; font-size: 10px; color: var(--color-text-secondary, #aaa); }
.cg-value { display: block; font-size: 14px; font-weight: 600; margin-top: 2px; }

.confirm-docs h5 { font-size: 12px; font-weight: 700; margin: 0 0 6px; }
.cd-list { max-height: 160px; overflow-y: auto; }
.cd-item { display: flex; justify-content: space-between; align-items: center; padding: 4px 8px; font-size: 12px; }
.cd-type { font-size: 10px; color: var(--color-text-secondary, #aaa); }

.confirm-notice { font-size: 12px; color: #ff9500; background: rgba(255,149,0,0.06); padding: 10px 12px; border-radius: 8px; margin-top: 12px; }

/* Footer */
.wizard-footer { display: flex; align-items: center; gap: 8px; padding: 16px 24px; border-top: 1px solid var(--color-border, #333); }
.footer-spacer { flex: 1; }
.btn-primary { padding: 8px 18px; border: none; border-radius: 6px; background: var(--color-primary, #5856d6); color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
.btn-primary:disabled { opacity: 0.5; }
.btn-ghost { padding: 8px 18px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: transparent; color: var(--color-text, #fff); font-size: 13px; cursor: pointer; }
</style>
