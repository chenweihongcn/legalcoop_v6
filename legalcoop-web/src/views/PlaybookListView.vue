<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import apiClient from '../api/client'
import { extractApiError } from '../composables/useApiError'
import { useToast } from '../composables/useToast'

const route = useRoute()
const router = useRouter()
const toast = useToast()

const playbooks = ref<any[]>([])
const loading = ref(false)
const error = ref('')
const searchQuery = ref('')
const filterType = ref('')
const filterStatus = ref('')
const actionBusyId = ref('')
const actionBusyType = ref('')

const caseTypeLabels: Record<string, string> = {
  exec_first: '首执',
  exec_intervene: '中途介入',
  exec_resume: '终本恢复',
  exec_settlement: '执行和解',
  exec_add_party: '追加被执行人',
  exec_objection: '执行异议',
  preservation: '财产保全',
  full_agency: '全权代理'
}

const statusMeta: Record<string, { label: string; tone: string }> = {
  EXTRACT_DRAFT: { label: '提炼草稿', tone: 'draft' },
  PENDING_REVIEW: { label: '待审核', tone: 'review' },
  PUBLISHED: { label: '已发布', tone: 'published' },
  DISABLED: { label: '已停用', tone: 'disabled' },
  DISCARDED: { label: '已作废', tone: 'discarded' }
}

const kindMeta: Record<string, string> = {
  TYPE: '类型方法',
  BREAKTHROUGH: '破局方法',
  RECOVERY: '回款方法'
}

const intentHint = computed(() => {
  if (route.query.intent === 'create') {
    return '当前版本先收口“归档提炼生成草稿”。空白新建入口暂不开放，请从案件归档/复盘工作区生成方法草稿。'
  }
  return ''
})

const usedTypes = computed(() => {
  const types = new Set(
    playbooks.value
      .map(item => getCaseTypeCode(item))
      .filter(Boolean)
  )
  return Array.from(types)
})

const filtered = computed(() => {
  const keyword = searchQuery.value.trim().toLowerCase()
  return playbooks.value.filter(item => {
    if (filterStatus.value && item.status !== filterStatus.value) return false
    if (filterType.value && getCaseTypeCode(item) !== filterType.value) return false
    if (!keyword) return true
    const haystacks = [
      item.title,
      item.summary,
      item.description,
      getCaseTypeLabel(getCaseTypeCode(item)),
      getStageCode(item),
      ...(Array.isArray(item.tags) ? item.tags : [])
    ]
      .filter(Boolean)
      .map(value => String(value).toLowerCase())
    return haystacks.some(value => value.includes(keyword))
  })
})

const kpis = computed(() => {
  const rows = playbooks.value
  return [
    { key: '', label: '全部方法', value: rows.length },
    { key: 'EXTRACT_DRAFT', label: '提炼草稿', value: rows.filter(item => item.status === 'EXTRACT_DRAFT').length },
    { key: 'PENDING_REVIEW', label: '待审核', value: rows.filter(item => item.status === 'PENDING_REVIEW').length },
    { key: 'PUBLISHED', label: '已发布', value: rows.filter(item => item.status === 'PUBLISHED').length },
    { key: 'DISABLED', label: '已停用', value: rows.filter(item => item.status === 'DISABLED').length }
  ]
})

function getStatusInfo(status: string) {
  return statusMeta[status] || { label: status || '未知状态', tone: 'unknown' }
}

function getCaseTypeCode(item: any) {
  return String(item?.primaryCaseTypeCode || item?.caseType || '').trim()
}

function getCaseTypeLabel(code: string) {
  return caseTypeLabels[code] || code || '未设类型'
}

function getStageCode(item: any) {
  return String(item?.primaryStageCode || item?.stageCodes?.[0] || '').trim() || '未设阶段'
}

function getKindLabel(item: any) {
  return kindMeta[String(item?.methodKind || '').trim()] || String(item?.methodKind || '办案方法')
}

function getStructureSummary(item: any) {
  return `${Number(item?.stepsCount || 0)}步 / ${Number(item?.cluesCount || 0)}线索 / ${Number(item?.warningsCount || 0)}风险`
}

function formatDate(value: string) {
  if (!value) return '--'
  return value.slice(0, 10)
}

function openDetail(id: string) {
  router.push(`/app/playbooks/${id}`)
}

function openEdit(id: string) {
  router.push(`/app/playbooks/${id}/edit`)
}

function openReview(id: string) {
  router.push(`/app/playbooks/${id}/review`)
}

function resetFilters() {
  searchQuery.value = ''
  filterType.value = ''
  filterStatus.value = ''
}

function isBusy(id: string, actionType: string) {
  return actionBusyId.value === id && actionBusyType.value === actionType
}

async function fetchPlaybooks() {
  loading.value = true
  error.value = ''
  try {
    const res = await apiClient.get('/api/tenant/playbooks')
    const data = res.data?.data
    playbooks.value = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
  } catch (e: unknown) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

async function submitReview(id: string) {
  if (!confirm('确认将该草稿提交审核？')) return
  actionBusyId.value = id
  actionBusyType.value = 'submit'
  error.value = ''
  try {
    await apiClient.post(`/api/tenant/playbooks/${id}/submit-review`, { submitNote: '列表页快捷提交审核' })
    toast.success('已提交审核')
    await fetchPlaybooks()
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message
    toast.error(info.message)
  } finally {
    actionBusyId.value = ''
    actionBusyType.value = ''
  }
}

async function copyDraft(id: string) {
  actionBusyId.value = id
  actionBusyType.value = 'copy'
  error.value = ''
  try {
    const res = await apiClient.post(`/api/tenant/playbooks/${id}/copy-draft`)
    const nextId = res.data?.data?.id || res.data?.id
    toast.success('已复制为新草稿')
    await fetchPlaybooks()
    if (nextId) openEdit(nextId)
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message
    toast.error(info.message)
  } finally {
    actionBusyId.value = ''
    actionBusyType.value = ''
  }
}

onMounted(fetchPlaybooks)
</script>

<template>
  <div class="method-page">
    <header class="command-header">
      <div class="header-copy">
        <p class="eyebrow">办案方法库</p>
        <h1>办案方法资产</h1>
        <p class="subtitle">独立方法主实体已接入五态流转。当前页面承接扫描、筛选和最小状态动作。</p>
      </div>
      <div class="header-actions">
        <button class="ops-btn-secondary action-btn" type="button" @click="resetFilters">重置筛选</button>
        <button class="ops-btn-primary action-btn" type="button" @click="fetchPlaybooks">刷新列表</button>
      </div>
    </header>

    <div v-if="intentHint" class="intent-banner">{{ intentHint }}</div>

    <section class="kpi-strip">
      <button
        v-for="item in kpis"
        :key="item.label"
        type="button"
        class="kpi-card"
        :class="{ 'kpi-card--active': filterStatus === item.key }"
        @click="filterStatus = item.key"
      >
        <span class="kpi-label">{{ item.label }}</span>
        <strong class="kpi-value">{{ item.value }}</strong>
      </button>
    </section>

    <section class="filter-shell">
      <div class="filter-row">
        <label class="search-box">
          <span class="field-label">关键词</span>
          <input v-model="searchQuery" class="ops-input search-input" type="search" placeholder="搜索标题、摘要、标签、阶段" />
        </label>

        <label class="filter-field">
          <span class="field-label">状态</span>
          <select v-model="filterStatus" class="ops-input select-input">
            <option value="">全部状态</option>
            <option v-for="(meta, key) in statusMeta" :key="key" :value="key">{{ meta.label }}</option>
          </select>
        </label>

        <label class="filter-field">
          <span class="field-label">案件类型</span>
          <select v-model="filterType" class="ops-input select-input">
            <option value="">全部类型</option>
            <option v-for="type in usedTypes" :key="type" :value="type">{{ getCaseTypeLabel(type) }}</option>
          </select>
        </label>

        <div class="filter-actions">
          <button class="ops-btn-secondary action-btn" type="button" @click="resetFilters">清空</button>
        </div>
      </div>
    </section>

    <div v-if="error" class="error-banner">{{ error }}</div>
    <div v-if="loading" class="loading-state">正在读取办案方法资产...</div>

    <section v-else-if="!filtered.length" class="empty-stage">
      <p class="empty-eyebrow">暂无可显示的方法</p>
      <h2>当前筛选条件下没有命中记录</h2>
      <p class="empty-copy">优先从案件归档/复盘工作区提炼草稿，再在这里完成审核与发布流转。</p>
    </section>

    <section v-else class="table-shell">
      <table class="method-table">
        <thead>
          <tr>
            <th>方法资产</th>
            <th>类型 / 阶段</th>
            <th>状态</th>
            <th>结构完整度</th>
            <th>效果表现</th>
            <th>更新时间</th>
            <th>动作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in filtered" :key="item.id" class="ops-table-row--dense">
            <td data-label="方法资产">
              <div class="title-cell">
                <button class="title-link" type="button" @click="openDetail(item.id)">{{ item.title }}</button>
                <p class="row-summary">{{ item.summary || item.description || '暂无摘要' }}</p>
                <div class="tag-row" v-if="item.tags?.length">
                  <span v-for="tag in item.tags.slice(0, 3)" :key="tag" class="ops-tag tag-chip">{{ tag }}</span>
                </div>
              </div>
            </td>
            <td data-label="类型 / 阶段">
              <div class="meta-stack">
                <span class="meta-primary">{{ getKindLabel(item) }}</span>
                <span class="meta-secondary">{{ getCaseTypeLabel(getCaseTypeCode(item)) }} / {{ getStageCode(item) }}</span>
              </div>
            </td>
            <td data-label="状态">
              <span class="status-chip" :class="`status-chip--${getStatusInfo(item.status).tone}`">{{ getStatusInfo(item.status).label }}</span>
            </td>
            <td data-label="结构完整度">
              <div class="meta-stack">
                <span class="meta-primary">{{ getStructureSummary(item) }}</span>
                <span class="meta-secondary">{{ Number(item.collabCount || 0) }} 协作 / {{ Number(item.usageCount || 0) }} 采纳</span>
              </div>
            </td>
            <td data-label="效果表现">
              <div class="metric-stack">
                <span>{{ Number(item.avgRecoveryRate || 0) > 0 ? `${item.avgRecoveryRate}% 回收率` : '未沉淀回收率' }}</span>
                <span>{{ Number(item.avgDurationDays || 0) > 0 ? `${item.avgDurationDays} 天` : '未沉淀周期' }}</span>
              </div>
            </td>
            <td data-label="更新时间">
              <div class="meta-stack">
                <span class="meta-primary">{{ formatDate(item.updatedAt || item.createdAt) }}</span>
                <span class="meta-secondary">{{ item.updatedBy || item.createdBy || '系统' }}</span>
              </div>
            </td>
            <td data-label="动作">
              <div class="row-actions">
                <button class="ops-btn-secondary mini-btn" type="button" @click="openDetail(item.id)">查看</button>
                <button v-if="item.status === 'EXTRACT_DRAFT'" class="ops-btn-secondary mini-btn" type="button" @click="openEdit(item.id)">编辑</button>
                <button v-if="item.status === 'PENDING_REVIEW'" class="ops-btn-secondary mini-btn" type="button" @click="openReview(item.id)">审核</button>
                <button
                  v-if="item.status === 'EXTRACT_DRAFT'"
                  class="ops-btn-primary mini-btn"
                  type="button"
                  :disabled="isBusy(item.id, 'submit')"
                  @click="submitReview(item.id)"
                >
                  {{ isBusy(item.id, 'submit') ? '提交中...' : '提交审核' }}
                </button>
                <button
                  v-if="['PUBLISHED', 'DISABLED', 'DISCARDED'].includes(item.status)"
                  class="ops-btn-secondary mini-btn"
                  type="button"
                  :disabled="isBusy(item.id, 'copy')"
                  @click="copyDraft(item.id)"
                >
                  {{ isBusy(item.id, 'copy') ? '复制中...' : '复制草稿' }}
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<style scoped>
.method-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--text-primary, #111c2d);
}

.command-header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}

.header-copy {
  max-width: 760px;
}

.eyebrow,
.field-label,
.kpi-label,
.meta-secondary,
.row-summary,
.empty-eyebrow,
.error-banner {
  font-size: 11px;
  letter-spacing: 0.05px;
}

.eyebrow,
.empty-eyebrow {
  margin: 0 0 6px;
  color: var(--text-secondary, #4f6382);
  font-weight: 700;
}

.command-header h1 {
  margin: 0;
  font-size: 28px;
  line-height: 1.1;
}

.subtitle {
  margin: 8px 0 0;
  max-width: 720px;
  color: var(--text-secondary, #4f6382);
  font-size: 14px;
  line-height: 1.6;
}

.header-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.action-btn {
  min-width: 96px;
  padding: 0 14px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.intent-banner,
.error-banner {
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--surface-container-low, #eaf1ff);
  color: var(--text-primary, #111c2d);
}

.error-banner {
  background: rgba(197, 29, 19, 0.08);
  color: #9f2219;
}

.kpi-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.kpi-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border: 0;
  border-radius: 6px;
  background: var(--surface-container-lowest, #ffffff);
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.kpi-card--active {
  background: var(--surface-container-high, #d6e6ff);
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
}

.kpi-value {
  font-size: 28px;
  line-height: 1;
  font-weight: 800;
}

.filter-shell,
.table-shell,
.empty-stage,
.loading-state {
  background: var(--surface-container-lowest, #ffffff);
  border-radius: 6px;
}

.filter-shell {
  padding: 12px;
}

.filter-row {
  display: grid;
  grid-template-columns: minmax(260px, 1.6fr) minmax(140px, 0.8fr) minmax(160px, 0.8fr) auto;
  gap: 12px;
  align-items: end;
}

.search-box,
.filter-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.search-input,
.select-input {
  width: 100%;
  padding: 0 12px;
  font-size: 13px;
}

.filter-actions {
  display: flex;
  justify-content: flex-end;
}

.loading-state,
.empty-stage {
  padding: 40px 24px;
}

.loading-state {
  color: var(--text-secondary, #4f6382);
  font-size: 14px;
}

.empty-stage h2 {
  margin: 0 0 8px;
  font-size: 20px;
}

.empty-copy {
  margin: 0;
  color: var(--text-secondary, #4f6382);
  font-size: 14px;
  line-height: 1.6;
}

.table-shell {
  overflow: hidden;
}

.method-table {
  width: 100%;
  border-collapse: collapse;
}

.method-table thead th {
  padding: 10px 12px;
  text-align: left;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary, #4f6382);
  background: var(--surface-container-low, #eaf1ff);
}

.method-table tbody td {
  padding: 12px;
  vertical-align: top;
  font-size: 14px;
  line-height: 1.5;
  border-top: 1px solid rgba(196, 197, 217, 0.15);
}

.method-table tbody tr:hover {
  background: rgba(214, 230, 255, 0.35);
}

.title-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 240px;
}

.title-link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--text-primary, #111c2d);
  font-size: 14px;
  line-height: 1.5;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
}

.title-link:hover {
  color: var(--primary, #0a66ff);
}

.row-summary {
  margin: 0;
  color: var(--text-secondary, #4f6382);
  line-height: 1.6;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag-chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(10, 102, 255, 0.08);
  color: var(--primary, #0a66ff);
}

.meta-stack,
.metric-stack,
.row-actions {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.meta-primary {
  font-size: 13px;
  font-weight: 600;
}

.metric-stack {
  color: var(--text-secondary, #4f6382);
  font-size: 13px;
}

.status-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05px;
}

.status-chip--draft {
  background: rgba(245, 158, 11, 0.12);
  color: #9a6700;
}

.status-chip--review {
  background: rgba(10, 102, 255, 0.12);
  color: #0a66ff;
}

.status-chip--published {
  background: rgba(21, 128, 61, 0.12);
  color: #15803d;
}

.status-chip--disabled,
.status-chip--discarded,
.status-chip--unknown {
  background: rgba(79, 99, 130, 0.12);
  color: #4f6382;
}

.mini-btn {
  min-height: 32px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

@media (max-width: 1180px) {
  .kpi-strip {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .filter-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .command-header {
    flex-direction: column;
  }

  .header-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .table-shell {
    overflow-x: auto;
  }

  .method-table {
    min-width: 960px;
  }
}

@media (max-width: 640px) {
  .kpi-strip,
  .filter-row {
    grid-template-columns: 1fr;
  }

  .method-page {
    gap: 12px;
  }

  .command-header h1 {
    font-size: 24px;
  }
}
</style>