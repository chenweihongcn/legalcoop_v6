<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { sanitizeCaseDisplayName } from '../../utils/case-display-semantics'

interface ClientCase {
  caseId: string
  caseName: string
  stageCode: string
  status: string
  riskLevel: string
  updatedAt: string
}

interface ClientCaseDetail {
  caseId: string
  caseName: string
  stageCode: string
  status: string
  filingCourt: string
  updatedAt: string
  currentSummary: string
  nextStep: string | null
  nextStepDueAt: string | null
}

interface TimelineItem {
  actionCode: string
  title: string
  createdAt: string
}

interface DocumentItem {
  documentId: string
  title: string
  documentType: string
  status: string
  createdAt: string
}

interface CollabUpdate {
  collabId: string
  category: string
  type: string | null
  title: string
  clientSummary: string | null
  occurredAt: string
  resultStatus: string
  createdAt: string
}

const cases = ref<ClientCase[]>([])
const loading = ref(true)
const error = ref('')
const selectedCase = ref<ClientCaseDetail | null>(null)
const caseLoading = ref(false)
const timeline = ref<TimelineItem[]>([])
const documents = ref<DocumentItem[]>([])
const collabUpdates = ref<CollabUpdate[]>([])

function getToken() {
  return localStorage.getItem('lc_client_token') || localStorage.getItem('lc_token') || ''
}

async function api(url: string) {
  const res = await fetch(url, { headers: { 'Authorization': `Bearer ${getToken()}` } })
  const data = await res.json()
  if (data.code !== 'OK') throw new Error(data.message || 'Request failed')
  return data.data
}

async function fetchCases() {
  loading.value = true; error.value = ''
  try {
    const data = await api('/api/client/cases')
    cases.value = data.items || []
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : '加载失败'
  } finally { loading.value = false }
}

async function selectCase(caseId: string) {
  caseLoading.value = true; selectedCase.value = null; collabUpdates.value = []
  try {
    const [detail, tl, docs, updates] = await Promise.all([
      api(`/api/client/cases/${caseId}`),
      api(`/api/client/cases/${caseId}/timeline`).then(d => d.items || []),
      api(`/api/client/cases/${caseId}/documents`).then(d => d.items || []),
      api(`/api/client/cases/${caseId}/collaboration-updates`).then(d => d.items || []).catch(() => [])
    ])
    selectedCase.value = detail
    timeline.value = tl
    documents.value = docs
    collabUpdates.value = updates
  } catch { /* silent */ }
  finally { caseLoading.value = false }
}

function stageLabel(code: string) {
  const map: Record<string, string> = {
    PRE_FILING: '待立案', IN_EXECUTION: '执行中', SETTLEMENT: '执行和解中',
    TERMINATED: '终本', RESUMED_EXEC: '恢复执行中', EXEC_COMPLETED: '执行完毕',
    CLOSED: '结案归档'
  }
  return map[code] || code
}

function catLabel(code: string) {
  const map: Record<string, string> = { JUDGE: '法官沟通', AGENCY: '协助执行', PARTY: '当事人' }
  return map[code] || code
}

function fmtDate(s: string | null) { return s ? s.substring(0, 10) : '' }

onMounted(fetchCases)
</script>

<template>
  <div class="client-portal">
    <header class="client-header">
      <h1>📋 我的案件</h1>
      <p class="sub">查看您的案件进展与关键文书</p>
    </header>

    <!-- Case list -->
    <div v-if="loading" class="loader"><div class="spinner"></div><span>加载中...</span></div>
    <div v-else-if="error" class="err-box">{{ error }}</div>
    <div v-else-if="cases.length === 0" class="empty">暂无关联案件</div>

    <div v-else class="main-grid">
      <!-- Left: case list -->
      <div class="case-list">
        <div v-for="c in cases" :key="c.caseId" class="case-card"
             :class="{ active: selectedCase?.caseId === c.caseId }"
             @click="selectCase(c.caseId)">
          <div class="case-title">{{ sanitizeCaseDisplayName(c.caseName) || '未命名案件' }}</div>
          <div class="case-meta">
            <span :class="['stage-badge', c.stageCode?.toLowerCase()]">{{ stageLabel(c.stageCode) }}</span>
            <span class="case-time">{{ c.updatedAt?.substring(0, 10) }}</span>
          </div>
        </div>
      </div>

      <!-- Right: case detail -->
      <div class="case-detail">
        <div v-if="caseLoading" class="loader"><div class="spinner"></div></div>
        <div v-else-if="!selectedCase" class="empty-detail">← 请选择案件查看详情</div>
        <template v-else>
          <div class="detail-header">
            <h2>{{ sanitizeCaseDisplayName(selectedCase.caseName) || '未命名案件' }}</h2>
            <span :class="['stage-badge-lg', selectedCase.stageCode?.toLowerCase()]">{{ stageLabel(selectedCase.stageCode) }}</span>
          </div>

          <div class="detail-info">
            <dl>
              <dt>案件编号</dt><dd>{{ selectedCase.caseId }}</dd>
              <dt>管辖法院</dt><dd>{{ selectedCase.filingCourt || '—' }}</dd>
              <dt>当前摘要</dt><dd>{{ selectedCase.currentSummary }}</dd>
              <dt>下一步</dt><dd>{{ selectedCase.nextStep || '暂无' }}</dd>
              <dt>截止日期</dt><dd>{{ selectedCase.nextStepDueAt?.substring(0, 10) || '—' }}</dd>
              <dt>更新时间</dt><dd>{{ selectedCase.updatedAt?.substring(0, 16) }}</dd>
            </dl>
          </div>

          <!-- Timeline -->
          <div class="section">
            <h3>📅 案件时间线</h3>
            <div v-if="timeline.length === 0" class="empty-sm">暂无时间线记录</div>
            <div v-else class="tl-list">
              <div v-for="(t, i) in timeline" :key="i" class="tl-item">
                <span class="tl-dot"></span>
                <div class="tl-content">
                  <span class="tl-title">{{ t.title }}</span>
                  <span class="tl-time">{{ t.createdAt?.substring(0, 16) }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Documents -->
          <div class="section">
            <h3>📄 文书列表</h3>
            <div v-if="documents.length === 0" class="empty-sm">暂无可查看文书</div>
            <div v-else class="doc-list">
              <div v-for="d in documents" :key="d.documentId" class="doc-item">
                <span class="doc-title">{{ d.title }}</span>
                <span class="doc-type">{{ d.documentType }}</span>
                <span class="doc-status">{{ d.status }}</span>
                <span class="doc-time">{{ d.createdAt?.substring(0, 10) }}</span>
              </div>
            </div>
          </div>

          <!-- P1-D: Collaboration Updates -->
          <div class="section">
            <h3>🔔 最新进展</h3>
            <div v-if="collabUpdates.length === 0" class="empty-sm">暂无最新进展</div>
            <div v-else class="update-list">
              <div v-for="u in collabUpdates" :key="u.collabId" class="update-item">
                <div class="update-header">
                  <span class="update-cat">{{ catLabel(u.category) }}</span>
                  <span class="update-title">{{ u.title }}</span>
                  <span class="update-date">{{ fmtDate(u.occurredAt) }}</span>
                </div>
                <p class="update-summary" v-if="u.clientSummary">{{ u.clientSummary }}</p>
                <p class="update-summary" v-else>律师正在推进案件工作</p>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.client-portal { padding: 24px 32px; max-width: 1280px; margin: 0 auto; }
.client-header h1 { font-size: 24px; font-weight: 700; margin-bottom: 4px; }
.sub { font-size: 13px; color: #8b8fa3; margin-bottom: 24px; }

.main-grid { display: grid; grid-template-columns: 320px 1fr; gap: 20px; }

/* Case list */
.case-list { display: flex; flex-direction: column; gap: 8px; }
.case-card { background: rgba(19,21,29,0.8); border: 1px solid rgba(245,158,11,0.1); border-radius: 10px; padding: 16px; cursor: pointer; transition: all 0.2s; }
.case-card:hover { border-color: rgba(245,158,11,0.3); transform: translateY(-1px); }
.case-card.active { border-color: #f59e0b; background: rgba(245,158,11,0.06); }
.case-title { font-size: 14px; font-weight: 600; color: #e2e4e9; margin-bottom: 8px; }
.case-meta { display: flex; justify-content: space-between; align-items: center; }
.case-time { font-size: 11px; color: #5a5d6e; }

/* Stage badges */
.stage-badge, .stage-badge-lg { padding: 2px 8px; border-radius: 4px; font-size: 10px; font-weight: 600; }
.stage-badge-lg { font-size: 12px; padding: 4px 12px; }
.stage-badge.filing, .stage-badge-lg.filing { background: rgba(99,102,241,0.15); color: #818cf8; }
.stage-badge.investigation, .stage-badge-lg.investigation { background: rgba(245,158,11,0.15); color: #f59e0b; }
.stage-badge.preservation, .stage-badge-lg.preservation { background: rgba(236,72,153,0.15); color: #ec4899; }
.stage-badge.enforcement, .stage-badge-lg.enforcement { background: rgba(34,197,94,0.15); color: #22c55e; }
.stage-badge.distribution, .stage-badge-lg.distribution { background: rgba(14,165,233,0.15); color: #0ea5e9; }
.stage-badge.closed, .stage-badge-lg.closed { background: rgba(107,114,128,0.15); color: #6b7280; }

/* Detail */
.case-detail { background: rgba(19,21,29,0.6); border: 1px solid rgba(245,158,11,0.08); border-radius: 12px; padding: 24px; min-height: 400px; }
.detail-header { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; }
.detail-header h2 { font-size: 18px; font-weight: 700; }
.detail-info dl { display: grid; grid-template-columns: 90px 1fr; gap: 8px; font-size: 13px; }
.detail-info dt { color: #8b8fa3; }
.detail-info dd { color: #e2e4e9; }

/* Section */
.section { margin-top: 24px; }
.section h3 { font-size: 14px; font-weight: 600; color: #f59e0b; margin-bottom: 12px; }

/* Timeline */
.tl-list { display: flex; flex-direction: column; gap: 0; }
.tl-item { display: flex; gap: 12px; padding: 10px 0; border-left: 2px solid rgba(245,158,11,0.2); margin-left: 6px; padding-left: 16px; position: relative; }
.tl-dot { width: 10px; height: 10px; border-radius: 50%; background: #f59e0b; position: absolute; left: -6px; top: 14px; }
.tl-content { display: flex; justify-content: space-between; flex: 1; }
.tl-title { font-size: 13px; color: #e2e4e9; }
.tl-time { font-size: 11px; color: #5a5d6e; }

/* Documents */
.doc-list { display: flex; flex-direction: column; gap: 6px; }
.doc-item { display: flex; gap: 16px; padding: 10px 14px; background: rgba(0,0,0,0.2); border-radius: 8px; font-size: 12px; align-items: center; }
.doc-title { flex: 1; color: #e2e4e9; font-weight: 500; }
.doc-type { color: #818cf8; min-width: 80px; }
.doc-status { color: #22c55e; min-width: 60px; }
.doc-time { color: #5a5d6e; }

/* Utils */
.loader { display: flex; align-items: center; gap: 10px; justify-content: center; padding: 40px; color: #8b8fa3; }
.spinner { width: 18px; height: 18px; border: 2px solid rgba(245,158,11,0.2); border-top-color: #f59e0b; border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.err-box { background: rgba(255,59,48,0.08); border: 1px solid rgba(255,59,48,0.2); border-radius: 8px; padding: 16px; color: #ff6b6b; }
.empty, .empty-detail, .empty-sm { text-align: center; color: #5a5d6e; font-size: 13px; padding: 40px; }
.empty-sm { padding: 16px; }

/* P1-D: Updates */
.update-list { display: flex; flex-direction: column; gap: 8px; }
.update-item { background: rgba(59,130,246,0.04); border: 1px solid rgba(59,130,246,0.12); border-radius: 8px; padding: 12px 14px; }
.update-header { display: flex; align-items: center; gap: 10px; }
.update-cat { font-size: 11px; font-weight: 600; padding: 1px 6px; border-radius: 4px; background: rgba(245,158,11,0.12); color: #f59e0b; }
.update-title { flex: 1; font-size: 13px; color: #e2e4e9; font-weight: 500; }
.update-date { font-size: 11px; color: #5a5d6e; }
.update-summary { font-size: 12px; color: #8b8fa3; margin: 6px 0 0; line-height: 1.5; }
</style>
