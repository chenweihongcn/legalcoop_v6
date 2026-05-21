<script setup lang="ts">
/**
 * InvestigationBranchPanel — 调查看板（只读总览） (§2.5)
 * 展示项目下所有调查分支（基于线索）的状态看板
 * 每条线索 = 一条调查分支 (§2.5.4)
 * 新增/编辑操作请前往「财产全景 → 线索调查」
 */
import { ref, onMounted, computed } from 'vue'
import { investigationBranchApi, type InvestigationBranch, type InvestigationBranchSummary } from '../../api/cases'
import { extractApiError } from '../../composables/useApiError'
import InvestigationTaskPanel from './InvestigationTaskPanel.vue'

const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{
  (e: 'navigate', tab: string, subView?: string): void
}>()

const loading = ref(false)
const error = ref('')
const branches = ref<InvestigationBranch[]>([])
const summary = ref<InvestigationBranchSummary>({ total: 0, investigating: 0, pendingReview: 0, confirmed: 0, rejected: 0 })

const CLUE_TYPES: Array<{ code: string; label: string; icon: string }> = [
  { code: 'BANK_ACCOUNT', label: '银行账户', icon: '🏦' },
  { code: 'REAL_ESTATE', label: '不动产', icon: '🏠' },
  { code: 'VEHICLE', label: '车辆', icon: '🚗' },
  { code: 'STOCK', label: '股权', icon: '📈' },
  { code: 'INCOME', label: '收入', icon: '💰' },
  { code: 'VALUABLES', label: '贵重财物', icon: '💎' },
  { code: 'DIGITAL_ASSET', label: '网络资产', icon: '🌐' },
  { code: 'DEBT_DUE', label: '到期债权', icon: '📋' },
  { code: 'OTHER', label: '其他', icon: '📁' },
]

const SOURCE_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'LAWYER_FOUND', label: '律师调查' },
  { code: 'PARTY_REPORT', label: '委托人提供' },
  { code: 'COURT_QUERY', label: '法院查控' },
  { code: 'PUBLIC_INFO', label: '公开信息' },
  { code: 'OTHER', label: '其他来源' },
]

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  INVESTIGATING: { label: '调查中', color: '#0369a1', bg: '#e0f2fe' },
  PENDING_REVIEW: { label: '待审核', color: '#b45309', bg: '#fef3c7' },
  CONFIRMED: { label: '已确认为财产', color: '#15803d', bg: '#dcfce7' },
  REJECTED: { label: '已核查不成立', color: '#6b7280', bg: '#f3f4f6' },
}

const activeFilter = ref<string | null>(null)
const expandedBranchId = ref<string | null>(null)

function toggleExpand(branchId: string) {
  expandedBranchId.value = expandedBranchId.value === branchId ? null : branchId
}

const filteredBranches = computed(() => {
  if (!activeFilter.value) return branches.value
  return branches.value.filter(b => b.status === activeFilter.value)
})

function setFilter(status: string | null) {
  activeFilter.value = activeFilter.value === status ? null : status
}

function clueTypeLabel(code: string): string {
  return CLUE_TYPES.find(t => t.code === code)?.label || code
}

function clueTypeIcon(code: string): string {
  return CLUE_TYPES.find(t => t.code === code)?.icon || '📁'
}

function sourceLabel(code: string): string {
  return SOURCE_OPTIONS.find(s => s.code === code)?.label || code
}

function money(v: number | null): string {
  if (v == null) return '—'
  return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const days = Math.floor(diffMs / 86400000)
  if (days === 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 30) return `${days}天前`
  return d.toLocaleDateString('zh-CN')
}

async function fetchList() {
  loading.value = true
  error.value = ''
  try {
    const data = await investigationBranchApi.list(props.caseId)
    branches.value = data.branches
    summary.value = data.summary
  } catch (e: any) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

function navigateToProperty() {
  emit('navigate', 'property')
}

function navigateToClueDetail(clueId: string) {
  emit('navigate', 'property', 'clue:' + clueId)
}

onMounted(fetchList)
</script>

<template>
  <div class="inv-panel">
    <!-- Header -->
    <div class="inv-panel__header">
      <h3 class="inv-panel__title">📊 调查看板</h3>
      <span class="inv-panel__count">{{ summary.total }} 条线索</span>
      <button class="inv-panel__property-link" @click="navigateToProperty">
        🔍 前往线索调查（完整操作）→
      </button>
    </div>

    <!-- Guide Banner -->
    <div class="inv-panel__guide-banner">
      ℹ️ 此页面为<strong>只读总览</strong>，展示所有调查分支的状态和任务进度。
      如需新增、编辑或核验线索，请前往
      <a href="#" @click.prevent="navigateToProperty">「财产全景 → 线索调查」</a>
    </div>

    <!-- KPI Summary Bar -->
    <div v-if="summary.total > 0" class="inv-kpi">
      <button class="inv-kpi__item" :class="{ 'inv-kpi__item--active': activeFilter === 'INVESTIGATING' }" @click="setFilter('INVESTIGATING')">
        <span class="inv-kpi__num inv-kpi__num--blue">{{ summary.investigating }}</span>
        <span class="inv-kpi__label">调查中</span>
      </button>
      <button class="inv-kpi__item" :class="{ 'inv-kpi__item--active': activeFilter === 'PENDING_REVIEW' }" @click="setFilter('PENDING_REVIEW')">
        <span class="inv-kpi__num inv-kpi__num--amber">{{ summary.pendingReview }}</span>
        <span class="inv-kpi__label">待审核</span>
      </button>
      <button class="inv-kpi__item" :class="{ 'inv-kpi__item--active': activeFilter === 'CONFIRMED' }" @click="setFilter('CONFIRMED')">
        <span class="inv-kpi__num inv-kpi__num--green">{{ summary.confirmed }}</span>
        <span class="inv-kpi__label">已确认</span>
      </button>
      <button class="inv-kpi__item" :class="{ 'inv-kpi__item--active': activeFilter === 'REJECTED' }" @click="setFilter('REJECTED')">
        <span class="inv-kpi__num inv-kpi__num--gray">{{ summary.rejected }}</span>
        <span class="inv-kpi__label">不成立</span>
      </button>
      <button v-if="activeFilter" class="inv-kpi__clear" @click="activeFilter = null">
        显示全部
      </button>
    </div>

    <!-- Loading / Error -->
    <div v-if="loading" class="inv-panel__loading">加载中…</div>
    <div v-else-if="error" class="inv-panel__error">{{ error }}</div>

    <!-- Branch cards -->
    <div v-else class="inv-panel__list">
      <div
        v-for="branch in filteredBranches" :key="branch.id"
        class="inv-card"
        :class="[`inv-card--${branch.status.toLowerCase()}`, { 'inv-card--expanded': expandedBranchId === branch.id }]"
        @click="toggleExpand(branch.id)"
      >
        <div class="inv-card__top">
          <span class="inv-card__type-icon">{{ clueTypeIcon(branch.clueType) }}</span>
          <span class="inv-card__type">{{ clueTypeLabel(branch.clueType) }}</span>
          <span
            class="inv-card__status"
            :style="{ color: STATUS_CONFIG[branch.status]?.color, background: STATUS_CONFIG[branch.status]?.bg }"
          >
            {{ STATUS_CONFIG[branch.status]?.label || branch.status }}
          </span>
        </div>

        <div class="inv-card__title">{{ branch.title || '未命名线索' }}</div>

        <div v-if="branch.summary" class="inv-card__summary">{{ branch.summary }}</div>

        <div class="inv-card__meta">
          <span v-if="branch.subjectName" class="inv-card__subject" title="关联主体">
            👤 {{ branch.subjectName }}
          </span>
          <span v-if="branch.amount != null" class="inv-card__amount">
            ¥{{ money(branch.amount) }}
          </span>
          <span class="inv-card__source">{{ sourceLabel(branch.source) }}</span>
        </div>

        <div class="inv-card__stats">
          <span class="inv-card__stat" title="证据数量">
            📎 {{ branch.evidenceCount }}
          </span>
          <span class="inv-card__stat" title="关联财产">
            ◆ {{ branch.linkedAssetCount }}
          </span>
          <span v-if="branch.clueNo" class="inv-card__clue-no">{{ branch.clueNo }}</span>
          <span class="inv-card__date">{{ timeAgo(branch.createdAt) }}</span>
        </div>

        <div v-if="branch.status === 'CONFIRMED' && branch.linkedAssetCount > 0" class="inv-card__confirmed-banner">
          ✓ 已升级为财产（{{ branch.linkedAssetCount }} 项）
        </div>

        <!-- 跳转到线索调查详情 -->
        <button class="inv-card__go-detail" @click.stop="navigateToClueDetail(branch.id)">
          查看详情 / 操作 →
        </button>

        <!-- §10.2.3 调查分支任务 -->
        <div v-if="expandedBranchId === branch.id" class="inv-card__tasks" @click.stop>
          <InvestigationTaskPanel
            :caseId="caseId"
            :branchId="branch.id"
            :branchTitle="branch.title || '未命名线索'"
            @task-changed="fetchList"
          />
        </div>
      </div>

      <div v-if="!filteredBranches.length && !loading" class="inv-panel__empty">
        <template v-if="activeFilter">
          当前筛选无结果
        </template>
        <template v-else>
          暂无调查分支，前往 <a href="#" @click.prevent="navigateToProperty">「线索调查」</a> 新增线索
        </template>
      </div>
    </div>

    <!-- Create form overlay -->
  </div>
</template>

<style scoped>
.inv-panel { margin-bottom: 24px; }

/* Header */
.inv-panel__header { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.inv-panel__title { font-size: 1rem; font-weight: 600; color: #1e293b; margin: 0; }
.inv-panel__count { font-size: 0.8125rem; color: #64748b; }
.inv-panel__property-link {
  margin-left: auto;
  background: #f0fdf4; border: 1px solid #86efac; border-radius: 4px;
  padding: 4px 12px; font-size: 0.75rem; color: #15803d; cursor: pointer;
  font-weight: 500;
}
.inv-panel__property-link:hover { background: #dcfce7; }

/* Guide Banner */
.inv-panel__guide-banner {
  padding: 10px 16px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-radius: 8px;
  font-size: 0.8125rem;
  color: #1e40af;
  margin-bottom: 14px;
  line-height: 1.6;
}
.inv-panel__guide-banner a {
  color: #0369a1;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}
.inv-panel__guide-banner a:hover { color: #0e7490; }

/* KPI bar */
.inv-kpi {
  display: flex; gap: 8px; margin-bottom: 14px;
  padding: 10px 14px; background: #f8fafc; border-radius: 8px;
  border: 1px solid #e2e8f0; align-items: center;
}
.inv-kpi__item {
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  padding: 6px 16px; border-radius: 6px; cursor: pointer;
  background: transparent; border: 1px solid transparent; transition: all 0.15s;
}
.inv-kpi__item:hover { background: #fff; border-color: #e2e8f0; }
.inv-kpi__item--active { background: #fff; border-color: #93c5fd; box-shadow: 0 1px 4px rgba(0,55,208,0.08); }
.inv-kpi__num { font-size: 1.25rem; font-weight: 700; line-height: 1; }
.inv-kpi__num--blue { color: #0369a1; }
.inv-kpi__num--amber { color: #b45309; }
.inv-kpi__num--green { color: #15803d; }
.inv-kpi__num--gray { color: #6b7280; }
.inv-kpi__label { font-size: 0.6875rem; color: #64748b; }
.inv-kpi__clear {
  margin-left: auto; font-size: 0.75rem; color: #0369a1;
  background: none; border: none; cursor: pointer; text-decoration: underline;
}

/* Loading / Error / Empty */
.inv-panel__loading, .inv-panel__error, .inv-panel__empty {
  text-align: center; padding: 24px; color: #64748b; font-size: 0.875rem;
}
.inv-panel__error { color: #dc2626; }

/* Card grid */
.inv-panel__list { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }

/* Card */
.inv-card {
  background: #fff; border-radius: 8px; padding: 14px 16px;
  border: 1px solid #e2e8f0; transition: box-shadow 0.15s;
}
.inv-card:hover { box-shadow: 0 2px 12px rgba(14,116,144,0.08); cursor: pointer; }
.inv-card--expanded { grid-column: 1 / -1; box-shadow: 0 2px 12px rgba(14,116,144,0.1); border-color: #67e8f9; }
.inv-card--investigating { border-left: 3px solid #0ea5e9; }
.inv-card--pending_review { border-left: 3px solid #f59e0b; }
.inv-card--confirmed { border-left: 3px solid #22c55e; }
.inv-card--rejected { border-left: 3px solid #9ca3af; opacity: 0.75; }

.inv-card__top { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.inv-card__type-icon { font-size: 1rem; }
.inv-card__type { font-size: 0.75rem; color: #64748b; font-weight: 500; }
.inv-card__status {
  margin-left: auto; font-size: 0.6875rem; font-weight: 500;
  padding: 2px 8px; border-radius: 10px;
}

.inv-card__title { font-size: 0.9375rem; font-weight: 600; color: #1e293b; margin-bottom: 4px; }
.inv-card__summary {
  font-size: 0.8125rem; color: #64748b; margin-bottom: 6px;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}

.inv-card__meta { display: flex; gap: 10px; font-size: 0.8125rem; color: #475569; margin-bottom: 6px; flex-wrap: wrap; }
.inv-card__subject { font-weight: 500; }
.inv-card__amount { color: #0e7490; font-weight: 600; }
.inv-card__source { color: #94a3b8; font-size: 0.75rem; }

.inv-card__stats {
  display: flex; gap: 12px; font-size: 0.75rem; color: #94a3b8;
  padding-top: 6px; border-top: 1px dashed #e2e8f0; align-items: center;
}
.inv-card__stat { display: flex; align-items: center; gap: 3px; }
.inv-card__clue-no { font-family: 'Inter', monospace; font-size: 0.6875rem; }
.inv-card__date { margin-left: auto; }

.inv-card__confirmed-banner {
  margin-top: 8px; padding: 6px 10px; background: #f0fdf4;
  border: 1px solid #86efac; border-radius: 6px;
  font-size: 0.75rem; color: #15803d; font-weight: 500; text-align: center;
}
.inv-card__tasks { margin-top: 10px; border-top: 1px dashed #e2e8f0; padding-top: 8px; }

/* Go-detail button */
.inv-card__go-detail {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 6px;
  background: #f0f9ff;
  border: 1px dashed #7dd3fc;
  border-radius: 4px;
  font-size: 0.75rem;
  color: #0369a1;
  cursor: pointer;
  text-align: center;
  font-weight: 500;
}
.inv-card__go-detail:hover { background: #e0f2fe; border-color: #38bdf8; }
</style>
