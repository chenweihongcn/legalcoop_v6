<script setup lang="ts">
/**
 * PlatformRateIndexView — 平台 LPR 数据中枢
 * 单一来源: Tushare shibor_lpr -> platform_app.lpr_rate_effective_history
 */
import { ref, computed, onMounted } from 'vue'
import {
  platformLprApi,
  platformSystemConfigApi,
  type LprIndexCode,
  type LprRateHistoryEntry,
  type LprSyncResult,
} from '../../api/platform'

const loading = ref(false)
const syncing = ref(false)
const rebuilding = ref(false)
const clearing = ref(false)
const entries = ref<LprRateHistoryEntry[]>([])
const activeIndex = ref<LprIndexCode>('LPR_1Y')
const actionResult = ref('')
const actionError = ref('')
const syncMeta = ref<Record<string, string>>({})

const tokenMasked = ref('')
const tokenInput = ref('')
const tokenSaving = ref(false)
const tokenMsg = ref('')

const jobRange = ref({
  startDate: '',
  endDate: '',
})

const INDEX_OPTIONS: Array<{ code: LprIndexCode; label: string; description: string }> = [
  { code: 'LPR_1Y', label: '1年期 LPR', description: '短周期贷款报价利率' },
  { code: 'LPR_5Y', label: '5年期以上 LPR', description: '中长期贷款报价利率' },
]

const SYNC_META_KEYS = [
  'LPR_LAST_SYNC_STATUS',
  'LPR_LAST_SYNC_TRIGGER',
  'LPR_LAST_SYNC_AT',
  'LPR_LAST_SYNC_SUMMARY',
  'LPR_LAST_SYNC_ERROR',
  'LPR_AUTO_SYNC_SCHEDULE',
] as const

const SYNC_STATUS_LABELS: Record<string, string> = {
  SUCCESS: '同步成功',
  FAILED: '同步失败',
  CLEARED: '已清空',
}

const SYNC_TRIGGER_LABELS: Record<string, string> = {
  MANUAL_SYNC: '管理员手动同步',
  MANUAL_REBUILD: '管理员手动重建',
  MANUAL_CLEAR: '管理员手动清空',
  AUTO_SCHEDULE: '每月自动同步',
}

const FIXED_RULES = [
  {
    title: '唯一来源',
    value: 'Tushare shibor_lpr',
    note: '平台侧 LPR 只接受官方外部源，不再保留手工录入、CSV 导入或多接口并存。',
  },
  {
    title: '存储口径',
    value: '年利率小数',
    note: '数据库统一保存 0.0345 这类小数值；页面与报表统一转换为 3.45% 展示。',
  },
  {
    title: '重建策略',
    value: '清空后全量回灌',
    note: '重建会同时清除旧通用表中的 LPR 行，确保系统内部只保留一套 LPR 真值。',
  },
] as const

function displayRate(rateValue?: number | null) {
  return typeof rateValue === 'number' ? `${(rateValue * 100).toFixed(2)}%` : '-'
}

function formatDate(value?: string | null) {
  if (!value) return '-'
  return String(value).slice(0, 10)
}

function formatDateTime(value?: string | null) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value).replace('T', ' ').slice(0, 16)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hour}:${minute}`
}

function buildSyncMetaMap(rows: Array<{ configKey: string; configValue: string }>) {
  return rows.reduce<Record<string, string>>((acc, row) => {
    acc[row.configKey] = row.configValue || ''
    return acc
  }, {})
}

function resolveActionError(error: any, fallback: string) {
  const backendMessage = String(error?.response?.data?.message || '').trim()
  if (backendMessage) return backendMessage
  const rawMessage = String(error?.message || '').trim()
  if (!rawMessage || /^Request failed with status code/i.test(rawMessage)) {
    return fallback
  }
  return rawMessage
}

function clearFeedback() {
  actionResult.value = ''
  actionError.value = ''
}

function buildJobParams() {
  return {
    ...(jobRange.value.startDate ? { startDate: jobRange.value.startDate } : {}),
    ...(jobRange.value.endDate ? { endDate: jobRange.value.endDate } : {}),
  }
}

function summarizeSyncResult(prefix: string, result: LprSyncResult) {
  return `${prefix}：原始 ${result.rawCount} 行，变动点 ${result.changePoints} 条，1Y ${result.changesByProduct['1Y']} 条，5Y ${result.changesByProduct['5Y']} 条，新增 ${result.inserted} 条，更新 ${result.updated} 条。`
}

const filtered = computed(() =>
  entries.value
    .filter(entry => entry.indexCode === activeIndex.value)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
)

const latestRate = computed(() => filtered.value[0] || null)

const latestByIndex = computed<Record<LprIndexCode, LprRateHistoryEntry | null>>(() => ({
  LPR_1Y: entries.value
    .filter(entry => entry.indexCode === 'LPR_1Y')
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0] || null,
  LPR_5Y: entries.value
    .filter(entry => entry.indexCode === 'LPR_5Y')
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0] || null,
}))

const activeLabel = computed(() => INDEX_OPTIONS.find(option => option.code === activeIndex.value)?.label || activeIndex.value)

const latestHistoryUpdatedAt = computed(() => {
  return entries.value.reduce<string | null>((currentLatest, entry) => {
    const candidate = entry.updatedAt || entry.createdAt || null
    if (!candidate) return currentLatest
    if (!currentLatest) return candidate
    return String(candidate).localeCompare(String(currentLatest)) > 0 ? candidate : currentLatest
  }, null)
})

const latestSyncStatus = computed(() => {
  const rawStatus = String(syncMeta.value.LPR_LAST_SYNC_STATUS || '')
  if (rawStatus) return SYNC_STATUS_LABELS[rawStatus] || rawStatus
  return entries.value.length > 0 ? '历史已加载' : '尚未执行'
})
const latestSyncTrigger = computed(() => {
  const rawTrigger = String(syncMeta.value.LPR_LAST_SYNC_TRIGGER || '')
  if (rawTrigger) return SYNC_TRIGGER_LABELS[rawTrigger] || rawTrigger
  return entries.value.length > 0 ? '来自当前 LPR 历史' : '未记录触发方式'
})
const latestSyncAt = computed(() => formatDateTime(syncMeta.value.LPR_LAST_SYNC_AT || latestHistoryUpdatedAt.value || ''))
const latestSyncSummary = computed(() => {
  if (syncMeta.value.LPR_LAST_SYNC_SUMMARY) return syncMeta.value.LPR_LAST_SYNC_SUMMARY
  if (entries.value.length > 0) {
    return latestSyncAt.value === '-'
      ? '尚无同步摘要，当前 LPR 历史已可读取。'
      : `尚无同步摘要，当前 LPR 历史最近更新于 ${latestSyncAt.value}。`
  }
  return '尚未记录同步摘要。'
})
const latestSyncError = computed(() => syncMeta.value.LPR_LAST_SYNC_ERROR || '')
const autoSyncSchedule = computed(() => syncMeta.value.LPR_AUTO_SYNC_SCHEDULE || 'Asia/Shanghai 每月 15 日 08:05 执行一次')

const statCards = computed(() => [
  {
    label: '当前 1 年期 LPR',
    value: displayRate(latestByIndex.value.LPR_1Y?.rateValue),
    detail: latestByIndex.value.LPR_1Y
      ? `发布时间 ${formatDate(latestByIndex.value.LPR_1Y?.sourceDate)} · 生效 ${formatDate(latestByIndex.value.LPR_1Y?.effectiveDate)}`
      : '暂无 1 年期变动节点',
    cls: 'primary',
  },
  {
    label: '当前 5 年期以上 LPR',
    value: displayRate(latestByIndex.value.LPR_5Y?.rateValue),
    detail: latestByIndex.value.LPR_5Y
      ? `发布时间 ${formatDate(latestByIndex.value.LPR_5Y?.sourceDate)} · 生效 ${formatDate(latestByIndex.value.LPR_5Y?.effectiveDate)}`
      : '暂无 5 年期以上变动节点',
    cls: 'info',
  },
  {
    label: '最近同步结果',
    value: latestSyncStatus.value,
    detail: `${latestSyncTrigger.value} · ${latestSyncAt.value}`,
    cls: syncMeta.value.LPR_LAST_SYNC_STATUS === 'FAILED' ? 'danger' : 'neutral',
  },
  {
    label: '自动同步计划',
    value: '每月 15 日',
    detail: autoSyncSchedule.value,
    cls: 'neutral',
  },
])

async function loadAll() {
  loading.value = true
  try {
    const [history, syncConfigRows] = await Promise.all([
      platformLprApi.list(),
      platformSystemConfigApi.list([...SYNC_META_KEYS]).catch(() => []),
    ])
    entries.value = history
    syncMeta.value = buildSyncMetaMap(syncConfigRows as Array<{ configKey: string; configValue: string }>)
  } catch (error: any) {
    actionError.value = resolveActionError(error, '加载 LPR 历史失败，请检查平台后端日志或数据库连接。')
  } finally {
    loading.value = false
  }
}

async function loadTokenConfig() {
  try {
    const cfg = await platformSystemConfigApi.get('TUSHARE_TOKEN')
    tokenMasked.value = cfg.configValue
  } catch {
    tokenMasked.value = ''
  }
}

async function saveToken() {
  if (!tokenInput.value.trim()) return
  tokenSaving.value = true
  tokenMsg.value = ''
  try {
    await platformSystemConfigApi.set('TUSHARE_TOKEN', tokenInput.value.trim(), 'Tushare API Token')
    tokenMsg.value = 'Token 已保存'
    tokenInput.value = ''
    await loadTokenConfig()
  } catch (error: any) {
    tokenMsg.value = resolveActionError(error, '保存 Token 失败，请稍后重试。')
  } finally {
    tokenSaving.value = false
  }
}

async function handleSync() {
  syncing.value = true
  clearFeedback()
  try {
    const result = await platformLprApi.syncTushare(buildJobParams())
    actionResult.value = summarizeSyncResult('同步完成', result)
    await loadAll()
  } catch (error: any) {
    actionError.value = resolveActionError(error, '同步失败，请检查 Tushare Token、数据库连接和后端日志。')
  } finally {
    syncing.value = false
  }
}

async function handleRebuild() {
  if (!window.confirm('确认执行“清空并重建”吗？该操作会删除现有 LPR 历史并按当前窗口重新回灌。')) return
  rebuilding.value = true
  clearFeedback()
  try {
    const result = await platformLprApi.rebuild(buildJobParams())
    actionResult.value = `${summarizeSyncResult('重建完成', result)} 已清空专表 ${result.cleared.deletedHistory} 条，旧通用 LPR 行 ${result.cleared.deletedLegacy} 条。`
    await loadAll()
  } catch (error: any) {
    actionError.value = resolveActionError(error, '重建失败，请检查后端同步日志后再重试。')
  } finally {
    rebuilding.value = false
  }
}

async function handleClear() {
  if (!window.confirm('确认清空所有 LPR 历史吗？该操作会同时清理旧通用表中的 LPR 行。')) return
  clearing.value = true
  clearFeedback()
  try {
    const result = await platformLprApi.clear()
    actionResult.value = `清空完成：专表删除 ${result.deletedHistory} 条，旧通用 LPR 行删除 ${result.deletedLegacy} 条。`
    entries.value = []
  } catch (error: any) {
    actionError.value = resolveActionError(error, '清空失败，请稍后重试或检查后端日志。')
  } finally {
    clearing.value = false
  }
}

onMounted(() => {
  loadAll()
  loadTokenConfig()
})
</script>

<template>
  <div class="ri-root">
    <header class="ri-header">
      <div class="ri-header-left">
        <h1 class="ri-title">LPR 数据中枢</h1>
        <p class="ri-subtitle">平台侧唯一 LPR 主数据面。同步、清空、重建都直接作用于新专表，不再保留手工补录或 CSV 旁路。</p>
      </div>
      <div class="ri-header-actions">
        <button class="btn-sync" :disabled="syncing || rebuilding || clearing" @click="handleSync">
          {{ syncing ? '同步中…' : '同步 Tushare' }}
        </button>
        <button class="btn-csv" :disabled="syncing || rebuilding || clearing" @click="handleRebuild">
          {{ rebuilding ? '重建中…' : '清空并重建' }}
        </button>
        <button class="btn-del ri-btn-danger" :disabled="syncing || rebuilding || clearing" @click="handleClear">
          {{ clearing ? '清空中…' : '清空历史' }}
        </button>
      </div>
    </header>

    <div class="token-config">
      <div class="token-row">
        <span class="token-label">Tushare Token</span>
        <span v-if="tokenMasked" class="token-masked">{{ tokenMasked }}</span>
        <span v-else class="token-empty">未配置</span>
        <input v-model="tokenInput" type="password" class="token-input" placeholder="输入或更新 Token…" />
        <button class="btn-token-save" :disabled="tokenSaving || !tokenInput.trim()" @click="saveToken">
          {{ tokenSaving ? '保存中…' : '保存 Token' }}
        </button>
        <span v-if="tokenMsg" class="token-msg">{{ tokenMsg }}</span>
      </div>
    </div>

    <div v-if="actionResult" class="sync-banner success">
      {{ actionResult }}
      <button class="btn-dismiss" @click="actionResult = ''">✕</button>
    </div>
    <div v-if="actionError" class="sync-banner error">
      {{ actionError }}
      <button class="btn-dismiss" @click="actionError = ''">✕</button>
    </div>

    <section class="ri-readonly-panel">
      <div class="ri-section-head">
        <h3>同步状态</h3>
        <p>用于核验最近一次手动/自动同步结果，以及当前月度计划是否已生效。</p>
      </div>
      <div class="ri-readonly-grid">
        <article class="ri-readonly-item">
          <span class="ri-readonly-key">最近一次结果</span>
          <strong class="ri-readonly-value">{{ latestSyncStatus }}</strong>
          <p class="ri-readonly-copy">{{ latestSyncSummary }}</p>
        </article>
        <article class="ri-readonly-item">
          <span class="ri-readonly-key">最近一次失败信息</span>
          <strong class="ri-readonly-value">{{ latestSyncError ? '需排查' : '无' }}</strong>
          <p class="ri-readonly-copy">{{ latestSyncError || '最近一次同步未记录失败信息。' }}</p>
        </article>
        <article class="ri-readonly-item">
          <span class="ri-readonly-key">调度计划</span>
          <strong class="ri-readonly-value">每月 15 日执行</strong>
          <p class="ri-readonly-copy">{{ autoSyncSchedule }}</p>
        </article>
      </div>
    </section>

    <section class="ri-governance dynamic">
      <div class="ri-governance-kicker">唯一数据源</div>
      <h2 class="ri-governance-title">LPR 已彻底脱离旧通用利率接口。</h2>
      <p class="ri-governance-copy">当前页面只管理 LPR 新专表。平台计算、只读台账和利息引擎都从同一份有效历史读取，并记录最近一次同步状态与调度计划，避免手动/自动口径混淆。</p>
    </section>

    <div class="ri-add-form">
      <div class="ri-section-head">
        <h3>同步窗口</h3>
        <p>留空表示按全量历史拉取并合并变动点；填写日期时，仅对指定窗口执行同步或重建。</p>
      </div>
      <div class="ri-form-row">
        <div class="ri-form-field">
          <label>开始日期</label>
          <input v-model="jobRange.startDate" type="date" class="ri-input" />
        </div>
        <div class="ri-form-field">
          <label>结束日期</label>
          <input v-model="jobRange.endDate" type="date" class="ri-input" />
        </div>
        <div class="ri-form-field ri-command-meta">
          <label>当前查看</label>
          <div class="ri-inline-note">{{ activeLabel }}</div>
        </div>
      </div>
    </div>

    <div class="ri-tab-sections">
      <section class="ri-tab-section">
        <div class="ri-tab-section-head">
          <span class="ri-tab-section-label">LPR 品种</span>
          <p class="ri-tab-section-copy">按 1Y / 5Y 两条有效历史拆分查看，避免不同品种的变动节点混读。</p>
        </div>
        <nav class="ri-tabs">
          <button
            v-for="option in INDEX_OPTIONS"
            :key="option.code"
            class="ri-tab"
            :class="{ active: activeIndex === option.code }"
            @click="activeIndex = option.code"
          >
            {{ option.label }}
          </button>
        </nav>
      </section>
    </div>

    <div class="ri-stats">
      <div v-for="(card, idx) in statCards" :key="idx" class="ri-stat-card" :class="card.cls">
        <span class="stat-label">{{ card.label }}</span>
        <span class="stat-value">{{ card.value }}</span>
        <span class="stat-detail">{{ card.detail }}</span>
      </div>
    </div>

    <div class="ri-table-wrap">
      <div v-if="loading" class="ri-loading">载入中…</div>
      <div v-else-if="filtered.length === 0" class="ri-empty">暂无 {{ activeLabel }} 历史记录，请先执行同步或检查最近同步日志。</div>
      <table v-else class="ri-table">
        <thead>
          <tr>
            <th>发布时间</th>
            <th>生效日期</th>
            <th>利率</th>
            <th>最近更新</th>
            <th>原始日期</th>
            <th>来源</th>
            <th>ID</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="entry in filtered" :key="entry.id" :class="{ latest: entry.id === latestRate?.id }">
            <td>{{ formatDate(entry.sourceDate) }}</td>
            <td>{{ entry.effectiveDate }}</td>
            <td class="rate-cell">{{ displayRate(entry.rateValue) }}</td>
            <td>{{ formatDateTime(entry.updatedAt || entry.createdAt) }}</td>
            <td>{{ entry.sourceDate }}</td>
            <td>{{ entry.sourceLabel }}</td>
            <td class="id-cell">{{ entry.id }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="ri-fixed-rules">
      <div class="ri-section-head">
        <h3>治理规则</h3>
        <p>平台 LPR 维护面只保留真正需要的平台动作，其余全部退回引擎或历史基准库。</p>
      </div>
      <div class="ri-fixed-grid">
        <article v-for="rule in FIXED_RULES" :key="rule.title" class="ri-fixed-card">
          <span class="ri-fixed-label">{{ rule.title }}</span>
          <strong class="ri-fixed-value">{{ rule.value }}</strong>
          <p class="ri-fixed-note">{{ rule.note }}</p>
        </article>
      </div>
    </div>

    <div class="ri-note">
      <p>规则 1：数据库统一存储年利率小数，页面统一按百分比展示。</p>
      <p>规则 2：重建与清空会连带删除旧通用表中的 LPR 行，系统内部只保留一套 LPR 真值。</p>
      <p>规则 3：自动同步计划固定为每月 15 日执行一次；若服务器在计划时点后恢复，也会在当月补跑一次，避免整月缺失。</p>
    </div>
  </div>
</template>

<style scoped>
:root {
  --ri-surface: #f5f8ff;
  --ri-surface-low: #eaf1ff;
  --ri-surface-lowest: #ffffff;
  --ri-surface-high: #d6e6ff;
  --ri-primary: #0a66ff;
  --ri-primary-strong: #0037d0;
  --ri-primary-container: #39a7ff;
  --ri-primary-gradient: linear-gradient(135deg, #0a66ff 0%, #39a7ff 100%);
  --ri-outline-ghost: rgba(196, 197, 217, 0.15);
  --ri-text: #111c2d;
  --ri-muted: #586579;
  --ri-success-surface: #ecfdf3;
  --ri-success-text: #166534;
  --ri-danger-surface: #fff1f1;
  --ri-danger-text: #991b1b;
  --ri-warning-surface: #fff8e6;
  --ri-warning-text: #92400e;
}

.ri-root {
  max-width: 1120px;
  margin: 0 auto;
  padding: 0;
  color: var(--ri-text);
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.ri-header,
.ri-governance,
.token-config,
.ri-add-form,
.ri-readonly-panel,
.ri-fixed-rules,
.ri-table-wrap,
.ri-note,
.ri-tab-section {
  background: var(--ri-surface-lowest);
  border-radius: 6px;
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
}

.ri-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 22px;
  margin-bottom: 12px;
}

.ri-header-left {
  flex: 1;
}

.ri-title,
.ri-governance-title,
.ri-section-head h3,
.csv-preview-modal h3 {
  margin: 0;
  color: var(--ri-text);
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.1px;
}

.ri-title {
  font-size: 1.55rem;
  font-weight: 800;
}

.ri-subtitle,
.ri-governance-copy,
.ri-tab-section-copy,
.ri-section-head p,
.ri-note p,
.ri-fixed-note,
.ri-header-lock-copy {
  margin: 0;
  color: var(--ri-muted);
  font-size: 0.875rem;
  line-height: 1.6;
}

.ri-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.ri-header-lock {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding: 8px 12px;
  border-radius: 4px;
  background: var(--ri-surface-low);
}

.ri-header-lock-kicker,
.ri-governance-kicker,
.ri-tab-section-label,
.ri-fixed-label,
.ri-readonly-key {
  color: var(--ri-primary-strong);
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.05px;
  text-transform: uppercase;
}

.btn-sync,
.btn-add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 0 16px;
  border: none;
  border-radius: 4px;
  background: var(--ri-primary-gradient);
  color: #fff;
  font-size: 0.8125rem;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.btn-sync:disabled,
.btn-add:disabled,
.btn-token-save:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn-csv,
.btn-cancel,
.btn-token-save,
.btn-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 0 14px;
  border: 1px solid var(--ri-outline-ghost);
  border-radius: 4px;
  background: var(--ri-surface-lowest);
  color: var(--ri-text);
  font-size: 0.8125rem;
  cursor: pointer;
}

.btn-del {
  min-height: 28px;
  padding: 0 10px;
  color: var(--ri-danger-text);
  background: rgba(197, 29, 19, 0.04);
}

.ri-btn-danger {
  min-height: 36px;
  padding: 0 14px;
}

.sync-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  padding: 10px 14px;
  border-radius: 6px;
  font-size: 0.8125rem;
}

.sync-banner.success {
  background: var(--ri-success-surface);
  color: var(--ri-success-text);
}

.sync-banner.error {
  background: var(--ri-danger-surface);
  color: var(--ri-danger-text);
}

.btn-dismiss {
  margin-left: auto;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.token-config,
.ri-governance,
.ri-add-form,
.ri-readonly-panel,
.ri-fixed-rules,
.ri-table-wrap,
.ri-note,
.ri-tab-section {
  padding: 18px 20px;
  margin-bottom: 12px;
}

.token-config {
  background: var(--ri-surface-low);
}

.token-row,
.ri-form-row,
.csv-preview-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.token-label {
  font-weight: 700;
  color: var(--ri-primary-strong);
}

.token-masked {
  padding: 4px 8px;
  border-radius: 4px;
  background: var(--ri-surface-high);
  color: var(--ri-text);
  font-family: 'Manrope', monospace;
}

.token-empty {
  color: var(--ri-danger-text);
  font-size: 0.8125rem;
}

.token-input,
.ri-input {
  min-height: 36px;
  padding: 0 10px;
  border: 1px solid var(--ri-outline-ghost);
  border-radius: 4px;
  background: var(--ri-surface-lowest);
  color: var(--ri-text);
  font-size: 0.875rem;
}

.token-input:focus,
.ri-input:focus {
  outline: none;
  border: 2px solid var(--ri-primary-strong);
}

.token-msg {
  font-size: 0.8125rem;
}

.ri-governance.dynamic {
  background: linear-gradient(180deg, rgba(10, 102, 255, 0.08), rgba(255, 255, 255, 0.96));
}

.ri-governance.historical {
  background: linear-gradient(180deg, rgba(88, 101, 121, 0.12), rgba(255, 255, 255, 0.98));
}

.ri-governance {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ri-governance-title {
  font-size: 1.125rem;
  font-weight: 800;
}

.ri-tab-sections {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.ri-tab-section-head,
.ri-section-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
}

.ri-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ri-tab {
  min-height: 32px;
  padding: 0 12px;
  border: none;
  border-radius: 4px;
  background: var(--ri-surface-low);
  color: var(--ri-muted);
  font-size: 0.8125rem;
  cursor: pointer;
}

.ri-tab.active {
  background: var(--ri-primary-gradient);
  color: #fff;
}

.ri-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.ri-stat-card {
  padding: 14px;
  border-radius: 6px;
  background: var(--ri-surface-lowest);
  text-align: left;
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
}

.stat-label {
  display: block;
  margin-bottom: 6px;
  color: var(--ri-muted);
  font-size: 0.6875rem;
  letter-spacing: 0.05px;
}

.stat-value {
  display: block;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-size: 1.25rem;
  font-weight: 800;
  color: var(--ri-text);
  font-variant-numeric: tabular-nums;
}

.stat-detail {
  display: block;
  margin-top: 8px;
  color: var(--ri-muted);
  font-size: 0.75rem;
  line-height: 1.55;
}

.ri-stat-card.primary .stat-value {
  color: var(--ri-primary-strong);
}

.ri-stat-card.danger .stat-value {
  color: var(--ri-danger-text);
}

.ri-form-row {
  align-items: flex-end;
}

.ri-form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 180px;
}

.ri-command-meta {
  justify-content: flex-end;
}

.ri-inline-note {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 12px;
  border-radius: 4px;
  background: var(--ri-surface-low);
  color: var(--ri-text);
  font-size: 0.875rem;
  font-weight: 600;
}

.ri-form-field label {
  color: var(--ri-muted);
  font-size: 0.75rem;
}

.ri-readonly-grid,
.ri-fixed-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.ri-readonly-item,
.ri-fixed-card {
  padding: 14px;
  border-radius: 4px;
  background: var(--ri-surface-low);
}

.ri-readonly-value,
.ri-fixed-value {
  display: block;
  margin-top: 6px;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-size: 1rem;
  font-weight: 800;
  color: var(--ri-text);
}

.ri-readonly-copy {
  margin: 8px 0 0;
  color: var(--ri-muted);
  font-size: 0.8125rem;
  line-height: 1.6;
}

.ri-table-wrap {
  overflow: hidden;
}

.ri-loading,
.ri-empty {
  padding: 28px 0;
  text-align: center;
  color: var(--ri-muted);
}

.ri-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
}

.ri-table th {
  position: sticky;
  top: 0;
  padding: 10px 12px;
  background: var(--ri-surface-low);
  color: var(--ri-muted);
  text-align: left;
  font-size: 0.75rem;
  letter-spacing: 0.05px;
}

.ri-table td {
  padding: 10px 12px;
  color: var(--ri-text);
  background: transparent;
}

.ri-table tbody tr:nth-child(even) td {
  background: rgba(234, 241, 255, 0.42);
}

.ri-table tr.latest td {
  background: rgba(10, 102, 255, 0.08);
  font-weight: 600;
}

.rate-cell,
.id-cell {
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-variant-numeric: tabular-nums;
}

.rate-cell {
  color: var(--ri-primary-strong);
  font-weight: 700;
}

.id-cell {
  color: var(--ri-muted);
  font-size: 0.75rem;
}

.ri-readonly-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 4px;
  background: var(--ri-surface-low);
  color: var(--ri-muted);
  font-size: 0.75rem;
}

.ri-note {
  background: var(--ri-warning-surface);
  color: var(--ri-warning-text);
}

.ri-note p + p {
  margin-top: 6px;
}

.csv-preview-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(17, 28, 45, 0.2);
  z-index: 1000;
}

.csv-preview-modal {
  width: min(860px, 100%);
  max-height: 80vh;
  overflow: auto;
  padding: 24px;
  border-radius: 6px;
  background: var(--ri-surface-lowest);
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
}

.csv-preview-table-wrap {
  max-height: 400px;
  margin: 16px 0;
  overflow: auto;
}

.csv-table {
  font-size: 0.8125rem;
}

.csv-preview-actions {
  justify-content: flex-end;
}

@media (max-width: 900px) {
  .ri-header {
    flex-direction: column;
  }

  .ri-header-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .ri-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .ri-root {
    padding: 0 8px;
  }

  .ri-stats,
  .ri-tab-sections,
  .ri-readonly-grid,
  .ri-fixed-grid {
    grid-template-columns: 1fr;
  }

  .ri-form-field {
    min-width: 100%;
  }

  .btn-sync,
  .btn-csv,
  .btn-add,
  .btn-cancel,
  .btn-token-save {
    width: 100%;
  }
}
</style>
