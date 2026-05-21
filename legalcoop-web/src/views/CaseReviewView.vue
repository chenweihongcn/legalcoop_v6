<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { caseApi } from '../api/cases'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import { getTemplateByCode } from '../config/caseTypeLabels'
import { extractApiError } from '../composables/useApiError'

interface PendingCase {
  id: string
  caseNo: string
  caseName: string
  caseType: string
  clientName: string
  principalAmount: string
  submittedBy: string
  submittedAt: string
  reviewStatus: string
}

const router = useRouter()
const pending = ref<PendingCase[]>([])
const loading = ref(false)
const error = ref('')
const actionLoading = ref<string | null>(null)

const reviewDashboardMetrics = computed(() => {
  const today = new Date().toISOString().slice(0, 10)
  const totalPrincipal = pending.value.reduce((sum, item) => {
    const amount = Number.parseFloat(item.principalAmount || '0')
    return Number.isFinite(amount) ? sum + amount : sum
  }, 0)
  const todayCount = pending.value.filter((item) => item.submittedAt === today).length
  const highValueCount = pending.value.filter((item) => {
    const amount = Number.parseFloat(item.principalAmount || '0')
    return Number.isFinite(amount) && amount >= 1000000
  }).length
  return [
    {
      key: 'pending',
      label: '待审核',
      value: String(pending.value.length),
      note: pending.value.length ? '当前收案审核队列中的待审案件' : '当前没有待审核收案',
      tone: pending.value.length > 0 ? 'warning' : undefined,
    },
    {
      key: 'today',
      label: '今日提交',
      value: String(todayCount),
      note: '按今日进入审核队列的案件统计',
    },
    {
      key: 'principal',
      label: '待审标的',
      value: totalPrincipal >= 10000 ? `¥${totalPrincipal.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}` : `¥${totalPrincipal.toFixed(2)}`,
      note: '按当前待审核案件累计标的口径统计',
    },
    {
      key: 'highValue',
      label: '高额案件',
      value: String(highValueCount),
      note: '标的超过 100 万的待审核案件',
      tone: highValueCount > 0 ? 'danger' : undefined,
    },
  ]
})

// Reject dialog
const showReject = ref(false)
const rejectTarget = ref<PendingCase | null>(null)
const rejectReason = ref('')

async function fetchPending() {
  loading.value = true
  error.value = ''
  try {
    const data = await caseApi.listCases({ status: 'PENDING_REVIEW' })
    // Filter to only show PENDING_REVIEW cases (not already approved/rejected)
    pending.value = data.items
      .filter((c: any) => c.status === 'PENDING_REVIEW')
      .map((c: any) => ({
        id: c.id,
        caseNo: c.caseNo,
        caseName: c.caseName,
        caseType: c.caseType || 'exec_first',
        clientName: c.clientName || '—',
        principalAmount: c.principalAmount || '0',
        submittedBy: c.owner?.name || '—',
        submittedAt: c.updatedAt?.substring(0, 10) || '—',
        reviewStatus: 'pending',
      }))
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message
  } finally {
    loading.value = false
  }
}

function getTemplateName(code: string) {
  return getTemplateByCode(code)?.name ?? code
}
function getTemplateIcon(code: string) {
  return getTemplateByCode(code)?.icon ?? '📁'
}

function goCaseLedger() {
  router.push('/app/cases')
}

async function approveCase(item: PendingCase) {
  actionLoading.value = item.id
  try {
    await caseApi.updateCase(item.id, { status: 'ACTIVE', stageCode: 'INTAKE' })
    pending.value = pending.value.filter(c => c.id !== item.id)
  } catch (e: unknown) {
    alert('审核失败: ' + ((e as any)?.response?.data?.message || '未知错误'))
  } finally {
    actionLoading.value = null
  }
}

function openReject(item: PendingCase) {
  rejectTarget.value = item
  rejectReason.value = ''
  showReject.value = true
}

async function submitReject() {
  if (!rejectTarget.value || !rejectReason.value.trim()) return
  actionLoading.value = rejectTarget.value.id
  try {
    await caseApi.updateCase(rejectTarget.value.id, {
      status: 'REJECTED',
      rejectReason: rejectReason.value.trim(),
    })
    pending.value = pending.value.filter(c => c.id !== rejectTarget.value!.id)
    showReject.value = false
  } catch (e: unknown) {
    alert('驳回失败: ' + ((e as any)?.response?.data?.message || '未知错误'))
  } finally {
    actionLoading.value = null
  }
}

function goToDetail(id: string) {
  router.push({ name: 'review-detail', params: { caseId: id } })
}

onMounted(fetchPending)
</script>

<template>
  <div class="review-page theme-ops-density theme-workbench-ledger">
    <header class="page-header wb-print-surface">
      <div>
        <h1>收案审核</h1>
        <p class="page-desc">审核待确认的收案登记，通过后转为正式案件</p>
      </div>
      <div class="header-actions">
        <span class="pending-count" v-if="pending.length">{{ pending.length }} 件待审</span>
        <WorkbenchActionButton variant="secondary" size="sm" @click="fetchPending">刷新队列</WorkbenchActionButton>
        <WorkbenchActionButton variant="secondary" size="sm" @click="goCaseLedger">案件总监</WorkbenchActionButton>
      </div>
    </header>

    <WorkbenchDashboardStrip class="review-dashboard" :metrics="reviewDashboardMetrics" />

    <div v-if="loading" class="loading-msg">加载中...</div>
    <div v-else-if="error" class="error-msg">{{ error }}</div>

    <div v-else-if="pending.length === 0" class="empty-state">
      <p>🎉 暂无待审核的收案</p>
    </div>

    <div v-else class="review-list">
      <div v-for="item in pending" :key="item.id" class="review-card wb-print-surface">
        <div class="card-top">
          <span class="type-badge">{{ getTemplateIcon(item.caseType) }} {{ getTemplateName(item.caseType) }}</span>
          <span class="case-no">{{ item.caseNo }}</span>
        </div>
        <h3 class="case-name" @click="goToDetail(item.id)">{{ item.caseName }}</h3>
        <div class="card-meta">
          <span>委托人：{{ item.clientName }}</span>
          <span>标的：¥{{ item.principalAmount }}</span>
          <span>提交人：{{ item.submittedBy }}</span>
          <span>提交时间：{{ item.submittedAt }}</span>
        </div>
        <div class="card-actions">
          <WorkbenchActionButton variant="secondary" size="sm" @click="goToDetail(item.id)">查看详情</WorkbenchActionButton>
          <WorkbenchActionButton
            :disabled="actionLoading === item.id"
            @click="approveCase(item)"
          >
            通过
          </WorkbenchActionButton>
          <WorkbenchActionButton
            variant="danger"
            size="sm"
            :disabled="actionLoading === item.id"
            @click="openReject(item)"
          >
            驳回
          </WorkbenchActionButton>
        </div>
      </div>
    </div>

    <!-- Reject dialog -->
    <div v-if="showReject" class="dlg-overlay" @click.self="showReject = false">
      <div class="dlg-box wb-print-surface">
        <h2>驳回收案 — {{ rejectTarget?.caseName }}</h2>
        <label class="dlg-label">驳回原因 *</label>
        <textarea v-model="rejectReason" class="dlg-input" rows="3" placeholder="请填写驳回原因..."></textarea>
        <div class="dlg-btns">
          <WorkbenchActionButton variant="secondary" @click="showReject = false">取消</WorkbenchActionButton>
          <WorkbenchActionButton variant="danger" :disabled="!rejectReason.trim()" @click="submitReject">确认驳回</WorkbenchActionButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.review-page {
  --rv-surface: var(--wb-surface, #f9fafb);
  --rv-surface-card: var(--wb-content-surface, #ffffff);
  --rv-surface-high: var(--wb-head-bg, #f2f4f7);
  --rv-border: var(--wb-border, #e4e7ec);
  --rv-text: var(--wb-text-strong, #101828);
  --rv-text-muted: var(--wb-text-muted, #667085);
  --rv-primary: var(--wb-primary, #0f4c81);
  --rv-primary-soft: var(--wb-primary-soft, rgba(15, 76, 129, 0.08));
  --rv-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04));
  padding: 0;
  font-family: 'PingFang SC', 'Manrope', sans-serif;
  color: var(--rv-text);
  background: var(--rv-surface);
}
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 16px;
  padding: 18px 20px;
  border: 1px solid var(--rv-border);
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(249,250,251,.98));
  box-shadow: var(--rv-shadow);
}
.header-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.page-header h1 {
  font-size: 22px; font-weight: 700; margin: 0 0 4px;
  color: var(--rv-text);
}
.page-desc { font-size: 13px; color: var(--rv-text-muted); margin: 0; }
.pending-count {
  padding: 4px 12px; border-radius: 999px;
  background: rgba(245,158,11,0.1); color: #d97706;
  font-size: 13px; font-weight: 600; border: 1px solid rgba(245,158,11,0.22);
}
.review-dashboard { margin-bottom: 16px; }
.loading-msg { color: var(--rv-text-muted); font-size: 13px; }
.error-msg { color: #ef4444; font-size: 13px; }
.empty-state { text-align: center; padding: 60px; color: var(--rv-text-muted); font-size: 14px; }

.review-list { display: flex; flex-direction: column; gap: 12px; }
.review-card {
  padding: 18px 20px;
  background: var(--rv-surface-card);
  border: 1px solid var(--rv-border);
  border-radius: 8px;
  transition: border-color 0.2s;
  box-shadow: var(--rv-shadow);
}
.review-card:hover { border-color: rgba(15, 76, 129, 0.18); }
.card-top { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.type-badge {
  padding: 2px 10px; border-radius: 6px;
  background: var(--rv-primary-soft); color: var(--rv-primary);
  font-size: 12px; font-weight: 600;
}
.case-no { font-family: 'Manrope', monospace; font-size: 12px; color: var(--rv-text-muted); }
.case-name { font-size: 16px; font-weight: 600; margin: 0 0 8px; cursor: pointer; }
.case-name:hover { color: var(--rv-primary); }
.card-meta { display: flex; gap: 16px; font-size: 12px; color: var(--rv-text-muted); margin-bottom: 12px; flex-wrap: wrap; }
.card-actions { display: flex; gap: 8px; }

/* Dialog */
.dlg-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center; z-index: 1000; }
.dlg-box { width: 420px; padding: 28px; background: var(--rv-surface-card); border: 1px solid var(--rv-border); border-radius: 12px; box-shadow: 0 20px 60px rgba(0,0,0,0.12); }
.dlg-box h2 { font-size: 16px; font-weight: 600; margin-bottom: 16px; color: var(--rv-text); }
.dlg-label { display: block; font-size: 11px; color: var(--rv-text-muted); margin: 10px 0 4px; font-weight: 600; }
.dlg-input { width: 100%; padding: 8px 10px; border: 1px solid var(--rv-border); border-radius: 6px; background: var(--rv-surface-card); color: var(--rv-text); font-size: 13px; box-sizing: border-box; font-family: inherit; resize: vertical; }
.dlg-input:focus { outline: none; border-color: var(--rv-primary); }
.dlg-btns { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

@media (max-width: 720px) {
  .page-header { flex-direction: column; gap: 10px; }
  .header-actions { width: 100%; }
  .card-actions { flex-wrap: wrap; }
}
</style>
