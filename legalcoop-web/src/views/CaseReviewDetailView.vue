<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { caseApi } from '../api/cases'
import '../styles/workbench-ledger.css'
import BusinessBackButton from '../components/common/BusinessBackButton.vue'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import { getTypeByCode, getFieldGroupsForType, getStageLabel } from '../config/caseTypeLabels'
import { extractApiError } from '../composables/useApiError'
import type { TemplateField } from '../config/caseTypeLabels'

const router = useRouter()
const route = useRoute()
const caseId = computed(() => route.params.caseId as string)

// ── Data ──
const caseDetail = ref<any>(null)
const intakeSnapshot = ref<any>({})
const attachedFiles = ref<{ id: string; name: string; url: string; type: string }[]>([])
const loading = ref(true)
const error = ref('')

// ── Review actions ──
const actionLoading = ref(false)
const showRejectDialog = ref(false)
const rejectReason = ref('')
const actionResult = ref<'approved' | 'rejected' | null>(null)

// ── File nav ──
const activeFileAnchor = ref('')

async function loadCase() {
  loading.value = true
  error.value = ''
  try {
    const data = await caseApi.getCaseDetail(caseId.value)
    caseDetail.value = data

    // Parse intakeSnapshot from stage_data (JSON stored in DB)
    if (data.stageData) {
      try { intakeSnapshot.value = typeof data.stageData === 'string' ? JSON.parse(data.stageData) : data.stageData }
      catch { intakeSnapshot.value = {} }
    }

    // Load attached files (from documents API)
    try {
      const docs = await fetch(`/api/tenant/cases/${caseId.value}/documents`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('lc_token')}` }
      }).then(r => r.json())
      if (docs.code === 'OK' && docs.data?.items) {
        attachedFiles.value = docs.data.items.map((d: any) => ({
          id: d.documentId || d.id,
          name: d.title || d.fileName || 'Untitled',
          url: d.fileUrl || `/api/tenant/files/${d.fileId}/download`,
          type: d.documentType || 'OTHER',
        }))
      }
    } catch { /* no documents endpoint available - ok */ }
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message
  } finally {
    loading.value = false
  }
}

// ── Template info ──
const templateObj = computed(() => getTypeByCode(caseDetail.value?.caseType || ''))
const templateIcon = computed(() => templateObj.value?.category.icon || '⚖️')
const templateName = computed(() => templateObj.value?.type.label || '')
const fieldGroups = computed(() => getFieldGroupsForType(caseDetail.value?.caseType || ''))

function formatReviewAmount(value?: string | number | null) {
  const amount = typeof value === 'number' ? value : Number.parseFloat(String(value || '0'))
  if (!Number.isFinite(amount) || amount <= 0) return '—'
  if (amount >= 1e8) return `¥${(amount / 1e8).toFixed(2)}亿`
  return `¥${amount.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`
}

const reviewDetailMetrics = computed(() => {
  if (!caseDetail.value) return []
  const stageLabel = getStageLabel(caseDetail.value.stageCode) || '未标注'
  const filledFieldCount = Object.values(intakeSnapshot.value || {}).reduce<number>((count, value) => {
    if (value === null || value === undefined) return count
    if (Array.isArray(value)) return value.length > 0 ? count + 1 : count
    if (typeof value === 'object') return Object.keys(value as Record<string, unknown>).length > 0 ? count + 1 : count
    return String(value).trim() ? count + 1 : count
  }, 0)
  return [
    {
      key: 'template',
      label: '案件类型',
      value: templateName.value || '未识别',
      note: caseDetail.value.caseNo ? `案件编号 ${caseDetail.value.caseNo}` : '当前审核案件模板类型',
    },
    {
      key: 'stage',
      label: '当前阶段',
      value: stageLabel,
      note: '按系统当前阶段口径展示',
    },
    {
      key: 'principal',
      label: '标的金额',
      value: formatReviewAmount(caseDetail.value.principalAmount),
      note: '按审核详情展示的标的口径统计',
    },
    {
      key: 'files',
      label: '附件数量',
      value: String(attachedFiles.value.length),
      note: attachedFiles.value.length ? '右侧可预览提交附件' : '当前未上传附件文件',
      tone: attachedFiles.value.length > 0 ? 'success' as const : undefined,
    },
    {
      key: 'filledFields',
      label: '已填字段',
      value: String(filledFieldCount),
      note: '按当前提交快照中非空字段统计',
    },
  ]
})

function getFieldDisplayValue(field: TemplateField): string {
  const val = intakeSnapshot.value[field.key]
  if (!val) return '—'
  if (field.type === 'select' && field.options) {
    const opt = field.options.find(o => o.value === val)
    return opt ? opt.label : val
  }
  if (field.key === 'principalAmount' || field.key.includes('Amount') || field.key.includes('金额')) {
    return '¥' + val
  }
  return val
}

// ── Actions ──
async function approveCase() {
  actionLoading.value = true
  try {
    await caseApi.updateCase(caseId.value, { status: 'ACTIVE', stageCode: 'INTAKE' })
    actionResult.value = 'approved'
  } catch (e: unknown) {
    alert('审核失败: ' + ((e as any)?.message || '未知错误'))
  } finally {
    actionLoading.value = false
  }
}

function openRejectDialog() {
  rejectReason.value = ''
  showRejectDialog.value = true
}

async function submitReject() {
  if (!rejectReason.value.trim()) return
  actionLoading.value = true
  try {
    await caseApi.updateCase(caseId.value, {
      status: 'REJECTED',
      rejectReason: rejectReason.value.trim(),
    })
    showRejectDialog.value = false
    actionResult.value = 'rejected'
  } catch (e: unknown) {
    alert('驳回失败: ' + ((e as any)?.message || '未知错误'))
  } finally {
    actionLoading.value = false
  }
}

function scrollToFile(fileId: string) {
  activeFileAnchor.value = fileId
  const el = document.getElementById('file-' + fileId)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

onMounted(loadCase)
</script>

<template>
  <div class="review-detail-page theme-ops-density theme-workbench-ledger">
    <!-- Header -->
    <header class="page-header wb-print-surface">
      <div class="header-left">
        <BusinessBackButton />
        <div class="header-title" v-if="caseDetail">
          <h1>案件审核</h1>
          <span class="case-info">{{ caseDetail.caseName }} · {{ caseDetail.caseNo }}</span>
        </div>
      </div>
      <div v-if="caseDetail" class="header-right">
        <div class="header-badges">
          <span class="type-badge" v-if="templateObj">{{ templateIcon }} {{ templateName }}</span>
          <span class="stage-badge">{{ getStageLabel(caseDetail.stageCode) }}</span>
        </div>
        <WorkbenchActionButton variant="secondary" size="sm" :disabled="loading" @click="loadCase">刷新详情</WorkbenchActionButton>
      </div>
    </header>

    <WorkbenchDashboardStrip
      v-if="!loading && !error && !actionResult && reviewDetailMetrics.length"
      class="review-detail-dashboard"
      :metrics="reviewDetailMetrics"
    />

    <!-- Loading / Error -->
    <div v-if="loading" class="loading-msg">加载案件数据中...</div>
    <div v-else-if="error" class="error-msg">{{ error }}</div>

    <!-- Success result -->
    <div v-else-if="actionResult" class="result-banner" :class="actionResult">
      <div v-if="actionResult === 'approved'" class="result-content">
        <span class="result-icon">✅</span>
        <div>
          <h3>审核通过</h3>
          <p>该案件已正式立案</p>
        </div>
      </div>
      <div v-else class="result-content">
        <span class="result-icon">❌</span>
        <div>
          <h3>已驳回</h3>
          <p>提交人将收到驳回通知，可修改后重新提交</p>
        </div>
      </div>
      <BusinessBackButton />
    </div>

    <!-- Main content: split layout -->
    <div v-else class="review-body">
      <!-- Left: Form snapshot -->
      <div class="form-panel wb-print-surface">
        <h2 class="panel-title">提交内容</h2>

        <div v-if="Object.keys(intakeSnapshot).length === 0" class="empty-snapshot">
          <p>暂无表单快照数据</p>
        </div>

        <div v-else class="snapshot-groups">
          <div v-for="group in fieldGroups" :key="group?.label" class="snapshot-group">
            <h3 class="group-title">{{ group?.label }}</h3>
            <div class="snapshot-grid">
              <div
                v-for="field in group?.fields"
                :key="field.key"
                class="snapshot-field"
              >
                <span class="field-label">{{ field.label }}</span>
                <span class="field-value" :class="{ empty: !intakeSnapshot[field.key] }">
                  {{ getFieldDisplayValue(field) }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Initial Clues Custom Rendering -->
        <div class="snapshot-group" v-if="intakeSnapshot.initClues && intakeSnapshot.initClues.length > 0">
          <h3 class="group-title">已知财产信息或线索</h3>
          <div class="clue-table">
            <div class="clue-header">
              <span class="clue-col" style="flex: 1">财产类别</span>
              <span class="clue-col" style="flex: 2">线索详情</span>
              <span class="clue-col" style="flex: 1">线索来源</span>
              <span class="clue-col" style="flex: 1">相关材料</span>
            </div>
            <div v-for="(clue, idx) in intakeSnapshot.initClues" :key="idx" class="clue-row">
              <span class="clue-col" style="flex: 1; font-weight: 600">{{ clue.category || '—' }}</span>
              <span class="clue-col" style="flex: 2; word-break: break-all;">{{ clue.detail || '—' }}</span>
              <span class="clue-col" style="flex: 1">{{ clue.source || '—' }}</span>
              <span class="clue-col" style="flex: 1">
                <a class="clue-file-link" v-if="clue.fileId" :href="'/api/tenant/files/' + clue.fileId + '/download'" target="_blank" title="点击下载/查看">📎 {{ clue.fileName || '查看文件' }}</a>
                <span v-else class="text-muted">—</span>
              </span>
            </div>
          </div>
        </div>

        <!-- Basic case info fallback (always shown) -->
        <div class="snapshot-group" v-if="caseDetail">
          <h3 class="group-title">系统信息</h3>
          <div class="snapshot-grid">
            <div class="snapshot-field">
              <span class="field-label">案件编号</span>
              <span class="field-value mono">{{ caseDetail.caseNo }}</span>
            </div>
            <div class="snapshot-field">
              <span class="field-label">案件名称</span>
              <span class="field-value">{{ caseDetail.caseName }}</span>
            </div>
            <div class="snapshot-field">
              <span class="field-label">委托人</span>
              <span class="field-value">{{ caseDetail.clientName || '—' }}</span>
            </div>
            <div class="snapshot-field">
              <span class="field-label">标的金额</span>
              <span class="field-value">¥{{ caseDetail.principalAmount || '0' }}</span>
            </div>
            <div class="snapshot-field">
              <span class="field-label">风险等级</span>
              <span class="field-value">{{ caseDetail.riskLevel || '—' }}</span>
            </div>
            <div class="snapshot-field">
              <span class="field-label">管辖法院</span>
              <span class="field-value">{{ caseDetail.filingCourt || '—' }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Right: File viewer -->
      <div class="file-panel wb-print-surface">
        <h2 class="panel-title">附件文件</h2>

        <!-- File navigation -->
        <div v-if="attachedFiles.length > 0" class="file-nav">
          <button
            v-for="file in attachedFiles"
            :key="file.id"
            :class="['file-nav-item', { active: activeFileAnchor === file.id }]"
            @click="scrollToFile(file.id)"
          >
            📎 {{ file.name }}
          </button>
        </div>

        <!-- File viewer area -->
        <div class="file-viewer" v-if="attachedFiles.length > 0">
          <div
            v-for="file in attachedFiles"
            :key="file.id"
            :id="'file-' + file.id"
            class="file-section"
          >
            <div class="file-header">
              <span class="file-name">📎 {{ file.name }}</span>
              <span class="file-type">{{ file.type }}</span>
            </div>
            <div class="file-embed">
              <iframe
                :src="file.url"
                class="pdf-frame"
                frameborder="0"
              ></iframe>
            </div>
          </div>
        </div>

        <div v-else class="empty-files">
          <p>📂 暂无附件文件</p>
          <p class="hint">提交人未上传任何文件</p>
        </div>
      </div>
    </div>

    <!-- Bottom action bar -->
    <div v-if="!loading && !error && !actionResult && caseDetail" class="action-bar">
      <div class="action-info">
        <span class="action-case-name">{{ caseDetail.caseName }}</span>
        <span class="action-status">状态：待审核</span>
      </div>
      <div class="action-buttons">
        <WorkbenchActionButton :disabled="actionLoading" @click="approveCase">
          {{ actionLoading ? '处理中...' : '通过立案' }}
        </WorkbenchActionButton>
        <WorkbenchActionButton variant="danger" :disabled="actionLoading" @click="openRejectDialog">
          驳回
        </WorkbenchActionButton>
      </div>
    </div>

    <!-- Reject dialog -->
    <div v-if="showRejectDialog" class="dlg-overlay" @click.self="showRejectDialog = false">
      <div class="dlg-box wb-print-surface">
        <h2>驳回收案 — {{ caseDetail?.caseName }}</h2>
        <label class="dlg-label">驳回原因 *</label>
        <textarea v-model="rejectReason" class="dlg-input" rows="4" placeholder="请填写驳回原因，提交人将看到此内容..."></textarea>
        <div class="dlg-btns">
          <WorkbenchActionButton variant="secondary" @click="showRejectDialog = false">取消</WorkbenchActionButton>
          <WorkbenchActionButton variant="danger" :disabled="!rejectReason.trim() || actionLoading" @click="submitReject">
            {{ actionLoading ? '提交中...' : '确认驳回' }}
          </WorkbenchActionButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.review-detail-page {
  --rd-surface: var(--wb-surface, #f9fafb);
  --rd-surface-card: var(--wb-content-surface, #ffffff);
  --rd-surface-high: var(--wb-head-bg, #f2f4f7);
  --rd-border: var(--wb-border, #e4e7ec);
  --rd-text: var(--wb-text-strong, #101828);
  --rd-text-muted: var(--wb-text-muted, #667085);
  --rd-primary: var(--wb-primary, #0f4c81);
  --rd-primary-soft: var(--wb-primary-soft, rgba(15, 76, 129, 0.08));
  --rd-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04));
  display: flex; flex-direction: column; height: calc(100vh - 52px);
  font-family: 'PingFang SC', 'Manrope', sans-serif; color: var(--rd-text);
  background: var(--rd-surface);
}

.review-detail-dashboard { margin: 16px 0; }

/* Header */
.page-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 16px 24px; border: 1px solid var(--rd-border);
  border-radius: 8px; background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(249,250,251,.98));
  flex-shrink: 0; box-shadow: var(--rd-shadow);
}
.header-left { display: flex; align-items: center; gap: 16px; }
.header-right { display: flex; align-items: center; gap: 10px; }
.header-title h1 { font-size: 16px; font-weight: 700; margin: 0; }
.case-info { font-size: 12px; color: var(--rd-text-muted); }
.header-badges { display: flex; gap: 8px; }
.type-badge {
  padding: 4px 12px; border-radius: 6px;
  background: var(--rd-primary-soft); color: var(--rd-primary);
  font-size: 12px; font-weight: 600;
}
.stage-badge {
  padding: 4px 12px; border-radius: 6px;
  background: rgba(245,158,11,0.1); color: #d97706;
  font-size: 12px; font-weight: 600; border: 1px solid rgba(245,158,11,0.22);
}

/* Loading / Error / Result */
.loading-msg { padding: 60px; text-align: center; color: var(--rd-text-muted); font-size: 13px; }
.error-msg { padding: 60px; text-align: center; color: #ef4444; font-size: 13px; }

.result-banner {
  margin: 40px auto; padding: 32px; max-width: 480px; border-radius: 16px;
  text-align: center; display: flex; flex-direction: column; align-items: center; gap: 20px;
}
.result-banner.approved { background: rgba(34,197,94,0.06); border: 1px solid rgba(34,197,94,0.2); }
.result-banner.rejected { background: rgba(239,68,68,0.06); border: 1px solid rgba(239,68,68,0.2); }
.result-content { display: flex; align-items: center; gap: 16px; }
.result-icon { font-size: 36px; }
.result-content h3 { margin: 0; font-size: 18px; }
.result-content p { margin: 4px 0 0; font-size: 13px; color: var(--rd-text-muted); }

/* Split layout */
.review-body {
  flex: 1; display: grid; grid-template-columns: 1fr 1fr;
  gap: 0; overflow: hidden;
}

/* Form panel */
.form-panel {
  padding: 20px 24px; overflow-y: auto;
  border: 1px solid var(--rd-border);
  border-right: none;
  background: var(--rd-surface-card);
}
.panel-title { font-size: 14px; font-weight: 700; margin: 0 0 16px; color: var(--rd-primary); }

.snapshot-groups { display: flex; flex-direction: column; gap: 16px; }
.snapshot-group { margin-bottom: 8px; }
.group-title {
  font-size: 12px; font-weight: 700; color: var(--rd-text-muted);
  padding-bottom: 6px; border-bottom: 1px solid var(--rd-border); margin: 0 0 10px;
}
.snapshot-grid {
  display: grid; grid-template-columns: 1fr 1fr; gap: 10px 16px;
}
.snapshot-field {
  display: flex; flex-direction: column; gap: 2px;
  padding: 8px 10px; border-radius: 6px; background: var(--rd-surface-high);
}
.snapshot-field.col-span-2 { grid-column: span 2; }
.snapshot-field.highlight {
  border: 1px solid rgba(245,158,11,0.3);
  background: rgba(245,158,11,0.04);
}
.field-label { font-size: 10px; font-weight: 600; color: var(--rd-text-muted); }
.field-value { font-size: 13px; color: var(--rd-text); word-break: break-all; }
.field-value.empty { color: var(--rd-text-muted); font-style: italic; }
.field-value.mono { font-family: 'Manrope', monospace; }

.empty-snapshot { padding: 20px; text-align: center; color: var(--rd-text-muted); font-size: 13px; }

/* Custom Clue Style */
.clue-table { display: flex; flex-direction: column; gap: 8px; font-size: 13px; margin-top: 6px; }
.clue-header { display: flex; padding: 6px 10px; background: var(--rd-primary-soft); border-radius: 6px; font-weight: 600; color: var(--rd-primary); font-size: 11px; }
.clue-col { display: flex; align-items: center; padding-right: 8px; }
.clue-row { display: flex; padding: 8px 10px; border: 1px solid var(--rd-border); border-radius: 6px; background: var(--rd-surface-high); align-items: flex-start; }
.clue-file-link { color: var(--rd-primary); text-decoration: none; word-break: break-all; font-weight: 500;}
.clue-file-link:hover { text-decoration: underline; background: rgba(88,86,214,0.1); border-radius: 4px; padding: 2px 4px; margin: -2px -4px; }
.text-muted { color: var(--rd-text-muted); }

/* File panel */
.file-panel { display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--rd-border); background: var(--rd-surface-card); }
.file-panel .panel-title { padding: 20px 24px 0; }

.file-nav {
  display: flex; gap: 6px; padding: 10px 24px; flex-wrap: wrap;
  border-bottom: 1px solid var(--rd-border); flex-shrink: 0;
}
.file-nav-item {
  padding: 4px 12px; border: 1px solid var(--rd-border); border-radius: 6px;
  background: transparent; color: var(--rd-text-muted); font-size: 12px;
  cursor: pointer; transition: all 0.15s; white-space: nowrap;
}
.file-nav-item:hover { color: var(--rd-primary); border-color: rgba(15, 76, 129, 0.24); }
.file-nav-item.active {
  background: var(--rd-primary-soft); color: var(--rd-primary);
  border-color: rgba(15, 76, 129, 0.24); font-weight: 600;
}

.file-viewer { flex: 1; overflow-y: auto; padding: 16px 24px; }
.file-section { margin-bottom: 24px; }
.file-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 8px 12px; background: var(--rd-surface-high); border-radius: 6px 6px 0 0;
  border: 1px solid var(--rd-border); border-bottom: none;
}
.file-name { font-size: 13px; font-weight: 600; color: var(--rd-text); }
.file-type { font-size: 11px; color: var(--rd-text-muted); }
.file-embed {
  border: 1px solid var(--rd-border); border-radius: 0 0 6px 6px;
  overflow: hidden;
}
.pdf-frame { width: 100%; height: 600px; border: none; background: #f8f9fa; }

.empty-files { padding: 60px; text-align: center; color: var(--rd-text-muted); }
.empty-files p { margin: 4px 0; }
.hint { font-size: 12px; }

/* Action bar */
.action-bar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 24px; border-top: 1px solid var(--rd-border);
  background: var(--rd-surface-card); flex-shrink: 0;
  box-shadow: 0 -2px 8px rgba(0,0,0,0.04);
}
.action-info { display: flex; align-items: center; gap: 12px; }
.action-case-name { font-size: 14px; font-weight: 600; }
.action-status { font-size: 12px; color: #d97706; }
.action-buttons { display: flex; gap: 10px; }

/* Dialog */
.dlg-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,0.3);
  display: flex; align-items: center; justify-content: center; z-index: 1000;
}
.dlg-box {
  width: 460px; padding: 28px; background: var(--rd-surface-card);
  border: 1px solid var(--rd-border); border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0,0,0,0.12);
}
.dlg-box h2 { font-size: 16px; font-weight: 600; margin-bottom: 16px; }
.dlg-label { display: block; font-size: 11px; color: var(--rd-text-muted); margin: 10px 0 4px; font-weight: 600; }
.dlg-input {
  width: 100%; padding: 10px 12px; border: 1px solid var(--rd-border);
  border-radius: 6px; background: var(--rd-surface-card); color: var(--rd-text);
  font-size: 13px; box-sizing: border-box; font-family: inherit; resize: vertical;
}
.dlg-input:focus { outline: none; border-color: var(--rd-primary); }
.dlg-btns { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

@media (max-width: 980px) {
  .review-body { grid-template-columns: 1fr; }
  .form-panel { border-right: 1px solid var(--rd-border); border-bottom: none; }
}

@media (max-width: 760px) {
  .page-header { flex-direction: column; align-items: flex-start; gap: 10px; }
  .header-right { width: 100%; justify-content: space-between; }
  .action-bar { flex-direction: column; align-items: flex-start; gap: 10px; }
  .action-buttons { width: 100%; flex-wrap: wrap; }
}
</style>
