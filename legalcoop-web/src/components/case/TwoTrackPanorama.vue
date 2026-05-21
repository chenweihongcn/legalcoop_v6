<script setup lang="ts">
/**
 * TwoTrackPanorama — §2.5.1 两条轨道并列
 * 程序分支（左）+ 调查分支（右）并排展示
 * 含§3.4 风险预警条
 */
import { ref, onMounted, computed } from 'vue'
import {
  panoramaApi,
  type PanoramaData,
  type PanoramaProceedingItem,
  type PanoramaInvestigationItem,
  type PanoramaWarning,
} from '../../api/cases'
import { extractApiError } from '../../composables/useApiError'

const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{
  (e: 'navigate', tab: string, subView?: string): void
}>()

const loading = ref(false)
const error = ref('')
const data = ref<PanoramaData | null>(null)

const procItems = computed(() => data.value?.proceedings.items || [])
const procSummary = computed(() => data.value?.proceedings.summary || { total: 0, active: 0, completed: 0, avgProgress: 0 })
const invItems = computed(() => data.value?.investigation.items || [])
const invSummary = computed(() => data.value?.investigation.summary || { total: 0, investigating: 0, pendingReview: 0, confirmed: 0, rejected: 0 })
const warnings = computed(() => data.value?.warnings || [])

// ── Status/label helpers ──
const PROC_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  ACTIVE: { label: '进行中', color: '#0369a1', bg: '#e0f2fe' },
  COMPLETED: { label: '已结束', color: '#15803d', bg: '#dcfce7' },
  SUSPENDED: { label: '挂起', color: '#b45309', bg: '#fef3c7' },
  TERMINATED: { label: '终止', color: '#6b7280', bg: '#f3f4f6' },
}
const DEFAULT_PROC_STATUS = { label: '进行中', color: '#0369a1', bg: '#e0f2fe' }

const INV_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  INVESTIGATING: { label: '调查中', color: '#0369a1', bg: '#e0f2fe' },
  PENDING_REVIEW: { label: '待审核', color: '#b45309', bg: '#fef3c7' },
  CONFIRMED: { label: '已确认', color: '#15803d', bg: '#dcfce7' },
  REJECTED: { label: '不成立', color: '#6b7280', bg: '#f3f4f6' },
}
const DEFAULT_INV_STATUS = { label: '调查中', color: '#0369a1', bg: '#e0f2fe' }

const CLUE_ICONS: Record<string, string> = {
  BANK_ACCOUNT: '🏦', REAL_ESTATE: '🏠', VEHICLE: '🚗',
  STOCK: '📈', INCOME: '💰', VALUABLES: '💎',
  DIGITAL_ASSET: '🌐', DEBT_DUE: '📋', OTHER: '📁',
}

function procStatusInfo(status: string): { label: string; color: string; bg: string } {
  return PROC_STATUS[status] ?? DEFAULT_PROC_STATUS
}
function invStatusInfo(status: string): { label: string; color: string; bg: string } {
  return INV_STATUS[status] ?? DEFAULT_INV_STATUS
}

function money(v: number | null): string {
  if (v == null) return '—'
  return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function shortDate(d: string | null): string {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
}

async function fetchData() {
  loading.value = true
  error.value = ''
  try {
    data.value = await panoramaApi.get(props.caseId)
  } catch (e: any) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)
</script>

<template>
  <section class="ttp">
    <!-- §3.4 Risk Warnings -->
    <div v-if="warnings.length" class="ttp-warnings">
      <div
        v-for="(w, i) in warnings" :key="i"
        class="ttp-warn"
        :class="`ttp-warn--${w.level}`"
      >
        <span class="ttp-warn__icon">{{ w.level === 'red' ? '⚠' : '⚡' }}</span>
        <span class="ttp-warn__msg">{{ w.message }}</span>
      </div>
    </div>

    <div v-if="loading" class="ttp-loading">加载全景视图…</div>
    <div v-else-if="error" class="ttp-error">{{ error }}</div>

    <div v-else class="ttp-tracks">
      <!-- ═══ Track 1: Proceedings (Left) ═══ -->
      <div class="ttp-track">
        <div class="ttp-track__head">
          <h4 class="ttp-track__title">⊞ 程序分支</h4>
          <span class="ttp-track__count">{{ procSummary.total }} 个程序</span>
          <button class="ttp-track__link" @click="emit('navigate', 'proceedings')">查看全部 →</button>
        </div>
        <div class="ttp-track__kpi">
          <span class="ttp-kpi"><strong>{{ procSummary.active }}</strong> 活跃</span>
          <span class="ttp-kpi"><strong>{{ procSummary.completed }}</strong> 已结</span>
          <span class="ttp-kpi">平均进度 <strong>{{ procSummary.avgProgress }}%</strong></span>
        </div>
        <div class="ttp-track__list">
          <div
            v-for="p in procItems" :key="p.id"
            class="ttp-proc-card"
            :class="{ 'ttp-proc-card--primary': p.isPrimary, 'ttp-proc-card--closed': p.closedAt }"
            @click="emit('navigate', 'proceedings')"
          >
            <div class="ttp-proc-card__top">
              <span v-if="p.isPrimary" class="ttp-proc-card__badge">主</span>
              <span class="ttp-proc-card__cat">{{ p.categoryL1 || '程序' }}</span>
              <span
                class="ttp-proc-card__status"
                :style="{ color: procStatusInfo(p.status).color, background: procStatusInfo(p.status).bg }"
              >{{ procStatusInfo(p.status).label }}</span>
            </div>
            <div class="ttp-proc-card__title">{{ p.title || p.proceedingNo || '未命名程序' }}</div>
            <div class="ttp-proc-card__meta">
              <span v-if="p.filingCourt">🏛 {{ p.filingCourt }}</span>
              <span v-if="p.principalAmount != null">¥{{ money(p.principalAmount) }}</span>
            </div>
            <div class="ttp-proc-card__progress" v-if="p.progress != null">
              <div class="ttp-progress-bar">
                <div class="ttp-progress-bar__fill" :style="{ width: `${p.progress}%` }"></div>
              </div>
              <span class="ttp-proc-card__pct">{{ p.progress }}%</span>
              <span v-if="p.currentNode" class="ttp-proc-card__node">○ {{ p.currentNode }}</span>
            </div>
            <div class="ttp-proc-card__dates">
              <span v-if="p.filedAt">立案 {{ shortDate(p.filedAt) }}</span>
              <span v-if="p.closedAt">结束 {{ shortDate(p.closedAt) }}</span>
            </div>
          </div>
          <div v-if="!procItems.length" class="ttp-track__empty">暂无程序分支</div>
        </div>
      </div>

      <!-- ═══ Track 2: Investigation (Right) ═══ -->
      <div class="ttp-track">
        <div class="ttp-track__head">
          <h4 class="ttp-track__title">◇ 调查分支</h4>
          <span class="ttp-track__count">{{ invSummary.total }} 条线索</span>
          <button class="ttp-track__link" @click="emit('navigate', 'investigation')">查看全部 →</button>
        </div>
        <div class="ttp-track__kpi">
          <span class="ttp-kpi ttp-kpi--blue"><strong>{{ invSummary.investigating }}</strong> 调查中</span>
          <span class="ttp-kpi ttp-kpi--amber"><strong>{{ invSummary.pendingReview }}</strong> 待审</span>
          <span class="ttp-kpi ttp-kpi--green"><strong>{{ invSummary.confirmed }}</strong> 已确认</span>
        </div>
        <div class="ttp-track__list">
          <div
            v-for="b in invItems" :key="b.id"
            class="ttp-inv-card"
            :class="[`ttp-inv-card--${b.status.toLowerCase()}`]"
            @click="emit('navigate', 'investigation')"
          >
            <div class="ttp-inv-card__top">
              <span class="ttp-inv-card__icon">{{ CLUE_ICONS[b.clueType] || '📁' }}</span>
              <span class="ttp-inv-card__title">{{ b.title || '未命名线索' }}</span>
              <span
                class="ttp-inv-card__status"
                :style="{ color: invStatusInfo(b.status).color, background: invStatusInfo(b.status).bg }"
              >{{ invStatusInfo(b.status).label }}</span>
            </div>
            <div class="ttp-inv-card__meta">
              <span v-if="b.subjectName">👤 {{ b.subjectName }}</span>
              <span v-if="b.amount != null">¥{{ money(b.amount) }}</span>
              <span class="ttp-inv-card__stats">📎{{ b.evidenceCount }} ◆{{ b.linkedAssetCount }}</span>
            </div>
            <div v-if="b.summary" class="ttp-inv-card__summary">{{ b.summary }}</div>
          </div>
          <div v-if="!invItems.length" class="ttp-track__empty">暂无调查分支</div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* ═══ Two-Track Panorama ═══ */
.ttp { margin-bottom: 4px; }

/* Risk warnings */
.ttp-warnings { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
.ttp-warn {
  display: flex; align-items: center; gap: 8px;
  padding: 8px 14px; border-radius: 6px; font-size: 0.8125rem;
}
.ttp-warn--red { background: #fef2f2; border: 1px solid #fca5a5; color: #991b1b; }
.ttp-warn--yellow { background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; }
.ttp-warn__icon { font-size: 1rem; }
.ttp-warn__msg { flex: 1; }

/* Loading/error */
.ttp-loading, .ttp-error {
  text-align: center; padding: 24px; color: #64748b; font-size: 0.875rem;
}
.ttp-error { color: #dc2626; }

/* Two-track grid */
.ttp-tracks {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
@media (max-width: 900px) {
  .ttp-tracks { grid-template-columns: 1fr; }
}

/* Track column */
.ttp-track {
  background: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0;
  padding: 14px 16px;
}
.ttp-track__head {
  display: flex; align-items: center; gap: 10px; margin-bottom: 10px;
}
.ttp-track__title { font-size: 0.9375rem; font-weight: 700; color: #1e293b; margin: 0; }
.ttp-track__count { font-size: 0.75rem; color: #64748b; }
.ttp-track__link {
  margin-left: auto; background: none; border: none; cursor: pointer;
  font-size: 0.75rem; color: #0369a1; font-weight: 500;
}
.ttp-track__link:hover { text-decoration: underline; }

.ttp-track__kpi {
  display: flex; gap: 12px; margin-bottom: 12px; font-size: 0.75rem; color: #475569;
}
.ttp-kpi strong { font-weight: 700; }
.ttp-kpi--blue strong { color: #0369a1; }
.ttp-kpi--amber strong { color: #b45309; }
.ttp-kpi--green strong { color: #15803d; }

.ttp-track__list { display: flex; flex-direction: column; gap: 8px; }
.ttp-track__empty {
  text-align: center; padding: 20px; color: #94a3b8; font-size: 0.8125rem;
}

/* ── Proceeding card ── */
.ttp-proc-card {
  background: #fff; border-radius: 8px; padding: 10px 14px;
  border: 1px solid #e2e8f0; cursor: pointer; transition: box-shadow 0.15s;
}
.ttp-proc-card:hover { box-shadow: 0 2px 10px rgba(0,55,208,0.06); }
.ttp-proc-card--primary { border-left: 3px solid #0e7490; }
.ttp-proc-card--closed { opacity: 0.7; }

.ttp-proc-card__top { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
.ttp-proc-card__badge {
  font-size: 0.625rem; font-weight: 700; color: #fff;
  background: #0e7490; padding: 1px 5px; border-radius: 3px;
}
.ttp-proc-card__cat { font-size: 0.75rem; color: #64748b; font-weight: 500; }
.ttp-proc-card__status {
  margin-left: auto; font-size: 0.6875rem; font-weight: 500;
  padding: 1px 7px; border-radius: 8px;
}

.ttp-proc-card__title { font-size: 0.875rem; font-weight: 600; color: #1e293b; margin-bottom: 4px; }

.ttp-proc-card__meta {
  display: flex; gap: 10px; font-size: 0.75rem; color: #475569; margin-bottom: 6px; flex-wrap: wrap;
}

.ttp-proc-card__progress {
  display: flex; align-items: center; gap: 8px; margin-bottom: 4px;
}
.ttp-progress-bar {
  flex: 1; height: 5px; background: #e2e8f0; border-radius: 3px; overflow: hidden;
}
.ttp-progress-bar__fill {
  height: 100%;
  background: linear-gradient(90deg, #0e7490, #22d3ee);
  border-radius: 3px;
  transition: width 0.3s;
}
.ttp-proc-card__pct { font-size: 0.6875rem; font-weight: 700; color: #0e7490; min-width: 30px; }
.ttp-proc-card__node { font-size: 0.6875rem; color: #64748b; }

.ttp-proc-card__dates { display: flex; gap: 10px; font-size: 0.6875rem; color: #94a3b8; }

/* ── Investigation card ── */
.ttp-inv-card {
  background: #fff; border-radius: 8px; padding: 10px 14px;
  border: 1px solid #e2e8f0; cursor: pointer; transition: box-shadow 0.15s;
}
.ttp-inv-card:hover { box-shadow: 0 2px 10px rgba(14,116,144,0.06); }
.ttp-inv-card--investigating { border-left: 3px solid #0ea5e9; }
.ttp-inv-card--pending_review { border-left: 3px solid #f59e0b; }
.ttp-inv-card--confirmed { border-left: 3px solid #22c55e; }
.ttp-inv-card--rejected { border-left: 3px solid #9ca3af; opacity: 0.7; }

.ttp-inv-card__top { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
.ttp-inv-card__icon { font-size: 0.875rem; }
.ttp-inv-card__title { font-size: 0.875rem; font-weight: 600; color: #1e293b; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ttp-inv-card__status {
  font-size: 0.6875rem; font-weight: 500;
  padding: 1px 7px; border-radius: 8px; white-space: nowrap;
}

.ttp-inv-card__meta {
  display: flex; gap: 10px; font-size: 0.75rem; color: #475569; margin-bottom: 4px; flex-wrap: wrap;
}
.ttp-inv-card__stats { color: #94a3b8; font-size: 0.6875rem; }

.ttp-inv-card__summary {
  font-size: 0.75rem; color: #94a3b8;
  display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden;
}
</style>
