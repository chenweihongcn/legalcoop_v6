<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { caseApi } from '../api/cases'
import { useAuthStore } from '../stores'
import { extractApiError } from '../composables/useApiError'
import { getTemplateByCode } from '../config/caseTypeLabels'

interface Submission {
  id: string
  caseNo: string
  caseName: string
  caseType: string
  clientName: string
  principalAmount: string
  status: string
  rejectReason: string | null
  updatedAt: string
}

const router = useRouter()
const auth = useAuthStore()
const submissions = ref<Submission[]>([])
const loading = ref(false)
const error = ref('')
const activeTab = ref<'all' | 'pending' | 'approved' | 'rejected'>('all')

async function fetchSubmissions() {
  loading.value = true
  error.value = ''
  try {
    const data = await caseApi.listCases({})
    submissions.value = (data.items || [])
      .filter((c: any) => c.owner?.id === auth.userId || c.owner?.name === auth.userId)
      .map((c: any) => ({
        id: c.id,
        caseNo: c.caseNo,
        caseName: c.caseName,
        caseType: c.caseType || 'exec_first',
        clientName: c.clientName || '—',
        principalAmount: c.principalAmount || '0',
        status: c.status,
        rejectReason: c.rejectReason || null,
        updatedAt: c.updatedAt?.substring(0, 16) || '—',
      }))
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message
  } finally {
    loading.value = false
  }
}

const filteredSubmissions = computed(() => {
  if (activeTab.value === 'all') return submissions.value
  const statusMap: Record<string, string[]> = {
    pending: ['PENDING_REVIEW'],
    approved: ['ACTIVE'],
    rejected: ['REJECTED'],
  }
  return submissions.value.filter(s => statusMap[activeTab.value]?.includes(s.status))
})

function getStatusLabel(status: string) {
  const map: Record<string, string> = {
    PENDING_REVIEW: '🟡 待审核',
    ACTIVE: '✅ 已通过',
    REJECTED: '❌ 已驳回',
  }
  return map[status] || status
}
function getStatusClass(status: string) {
  const map: Record<string, string> = {
    PENDING_REVIEW: 'status-pending',
    ACTIVE: 'status-approved',
    REJECTED: 'status-rejected',
  }
  return map[status] || ''
}
function getTemplateName(code: string) {
  return getTemplateByCode(code)?.name ?? code
}
function getTemplateIcon(code: string) {
  return getTemplateByCode(code)?.icon ?? '📁'
}

function editRejected(id: string) {
  router.push({ name: 'case-create', query: { editId: id } })
}

const tabs = [
  { key: 'all', label: '全部' },
  { key: 'pending', label: '🟡 待审核' },
  { key: 'approved', label: '✅ 已通过' },
  { key: 'rejected', label: '❌ 已驳回' },
] as const

onMounted(fetchSubmissions)
</script>

<template>
  <div class="submissions-page">
    <header class="page-header">
      <div>
        <h1>我的提交</h1>
        <p class="page-desc">查看您提交的案件状态和审核结果</p>
      </div>
      <router-link to="/app/cases/create" class="btn-new">+ 新建案件</router-link>
    </header>

    <!-- Tabs -->
    <div class="tabs">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        :class="['tab', { active: activeTab === tab.key }]"
        @click="activeTab = tab.key"
      >
        {{ tab.label }}
        <span v-if="tab.key !== 'all'" class="tab-count">
          {{ submissions.filter(s =>
            tab.key === 'pending' ? s.status === 'PENDING_REVIEW' :
            tab.key === 'approved' ? s.status === 'ACTIVE' :
            s.status === 'REJECTED'
          ).length }}
        </span>
      </button>
    </div>

    <div v-if="loading" class="loading-msg">加载中...</div>
    <div v-else-if="error" class="error-msg">{{ error }}</div>
    <div v-else-if="filteredSubmissions.length === 0" class="empty-state">
      <p v-if="activeTab === 'all'">📤 暂无提交记录</p>
      <p v-else>暂无{{ tabs.find(t => t.key === activeTab)?.label }}的案件</p>
    </div>

    <div v-else class="submission-list">
      <div v-for="item in filteredSubmissions" :key="item.id" class="submission-card" :class="getStatusClass(item.status)">
        <div class="card-top">
          <span class="type-badge">{{ getTemplateIcon(item.caseType) }} {{ getTemplateName(item.caseType) }}</span>
          <span class="case-no">{{ item.caseNo }}</span>
          <span :class="['status-badge', getStatusClass(item.status)]">{{ getStatusLabel(item.status) }}</span>
        </div>
        <h3 class="case-name">{{ item.caseName }}</h3>
        <div class="card-meta">
          <span>委托人：{{ item.clientName }}</span>
          <span>标的：¥{{ item.principalAmount }}</span>
          <span>更新时间：{{ item.updatedAt }}</span>
        </div>

        <!-- Rejection reason -->
        <div v-if="item.status === 'REJECTED' && item.rejectReason" class="reject-banner">
          <div class="reject-label">❌ 驳回原因</div>
          <div class="reject-reason">{{ item.rejectReason }}</div>
        </div>

        <div class="card-actions">
          <button
            v-if="item.status === 'REJECTED'"
            class="btn-edit"
            @click="editRejected(item.id)"
          >
            📝 修改并重新提交
          </button>
          <button
            v-if="item.status === 'ACTIVE'"
            class="btn-view"
            @click="router.push({ name: 'case-detail-tabs', params: { caseId: item.id }, query: { tab: 'overview', workspace: 'overview', from: 'my-submissions' } })"
          >
            查看案件
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.submissions-page { padding: 0; font-family: 'Inter', 'PingFang SC', sans-serif; color: var(--color-text); }
.page-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 20px; }
.page-header h1 { font-size: 22px; font-weight: 700; margin: 0 0 4px; }
.page-desc { font-size: 13px; color: var(--color-text-secondary); margin: 0; }
.btn-new {
  padding: 8px 18px; border-radius: 8px; background: var(--color-primary);
  color: white; font-size: 13px; font-weight: 600; text-decoration: none;
  transition: opacity 0.15s;
}
.btn-new:hover { opacity: 0.9; }

/* Tabs */
.tabs { display: flex; gap: 4px; margin-bottom: 20px; border-bottom: 1px solid var(--color-border); padding-bottom: 0; }
.tab {
  padding: 8px 16px; border: none; background: transparent; color: var(--color-text-secondary);
  font-size: 13px; cursor: pointer; border-bottom: 2px solid transparent; transition: all 0.15s;
  display: flex; align-items: center; gap: 6px;
}
.tab:hover { color: var(--color-text); }
.tab.active { color: var(--color-primary); border-bottom-color: var(--color-primary); font-weight: 600; }
.tab-count {
  padding: 1px 6px; border-radius: 8px; font-size: 11px;
  background: var(--color-layer); font-weight: 600;
}

/* Cards */
.loading-msg { color: var(--color-text-secondary); font-size: 13px; padding: 20px; }
.error-msg { color: #ef4444; font-size: 13px; padding: 20px; }
.empty-state { text-align: center; padding: 60px; color: var(--color-text-secondary); font-size: 14px; }

.submission-list { display: flex; flex-direction: column; gap: 12px; }
.submission-card {
  padding: 18px 20px; background: var(--color-surface);
  border: 1px solid var(--color-border); border-radius: 12px;
  transition: border-color 0.2s; box-shadow: 0 1px 3px rgba(0,0,0,0.04);
}
.submission-card:hover { border-color: rgba(79,70,229,0.2); }
.submission-card.status-rejected { border-left: 3px solid #ef4444; }
.submission-card.status-approved { border-left: 3px solid #22c55e; }
.submission-card.status-pending { border-left: 3px solid #f59e0b; }

.card-top { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.type-badge {
  padding: 2px 10px; border-radius: 6px;
  background: var(--color-primary-light); color: var(--color-primary);
  font-size: 12px; font-weight: 600;
}
.case-no { font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--color-text-secondary); }
.status-badge {
  margin-left: auto; padding: 2px 10px; border-radius: 6px; font-size: 11px; font-weight: 600;
}
.status-badge.status-pending { background: rgba(245,158,11,0.1); color: #d97706; }
.status-badge.status-approved { background: rgba(34,197,94,0.1); color: #16a34a; }
.status-badge.status-rejected { background: rgba(239,68,68,0.1); color: #ef4444; }

.case-name { font-size: 16px; font-weight: 600; margin: 0 0 8px; }
.card-meta { display: flex; gap: 16px; font-size: 12px; color: var(--color-text-secondary); margin-bottom: 8px; flex-wrap: wrap; }

/* Rejection banner */
.reject-banner {
  margin: 10px 0; padding: 12px 14px; border-radius: 8px;
  background: rgba(239,68,68,0.06); border: 1px solid rgba(239,68,68,0.15);
}
.reject-label { font-size: 12px; font-weight: 600; color: #ef4444; margin-bottom: 4px; }
.reject-reason { font-size: 13px; color: var(--color-text); line-height: 1.5; }

/* Actions */
.card-actions { display: flex; gap: 8px; margin-top: 8px; }
.btn-edit {
  padding: 6px 14px; border: 1px solid rgba(245,158,11,0.3);
  border-radius: 6px; background: rgba(245,158,11,0.06);
  color: #d97706; font-size: 12px; font-weight: 600; cursor: pointer;
}
.btn-edit:hover { background: rgba(245,158,11,0.12); }
.btn-view {
  padding: 6px 14px; border: 1px solid var(--color-border);
  border-radius: 6px; background: transparent;
  color: var(--color-text-secondary); font-size: 12px; cursor: pointer;
}
.btn-view:hover { color: var(--color-primary); border-color: rgba(79,70,229,0.3); }
</style>
