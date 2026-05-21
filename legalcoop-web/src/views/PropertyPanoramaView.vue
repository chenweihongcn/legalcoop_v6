<script setup lang="ts">
/**
 * PropertyPanoramaView — 财产全景：线索调查 + 财产台账统一容器
 * 合并原 CaseDetailView 中独立的 clues 和 assets 两个 tab。
 * 顶部统一 KPI 条，底部双子 tab 切换。
 */
import { computed, provide, ref, watch } from 'vue'
import { assetApi } from '../api/assets'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import WorkbenchStickyHeader from '../components/case/workbench/WorkbenchStickyHeader.vue'
import { formatShortMoney } from '../components/case/workbench/workbenchShared'
import ClueTabView from './ClueTabView.vue'
import AssetLedgerTabView from './AssetLedgerTabView.vue'
import apiClient from '../api/client'
import '../styles/workbench-ledger.css'

const props = defineProps<{ caseId: string; focusClueId?: string }>()
const emit = defineEmits<{
  (e: 'navigate', tab: string): void
}>()

// ── Sub-tab ──
const subTab = ref<'investigation' | 'ledger'>('investigation')

// ── Unified KPI ──
interface PanoramaKpi {
  clueCount: number
  clueTotal: number
  confirmedAmount: number
  assetCount: number
  frozenCount: number
  disposedCount: number
  recoveredAmount: number
}
const kpi = ref<PanoramaKpi>({
  clueCount: 0, clueTotal: 0, confirmedAmount: 0,
  assetCount: 0, frozenCount: 0, disposedCount: 0, recoveredAmount: 0,
})
const kpiLoading = ref(false)

async function refreshKpi() {
  kpiLoading.value = true
  try {
    const [clueRes, assetRes] = await Promise.all([
      apiClient.get(`/api/tenant/cases/${props.caseId}/clues`),
      assetApi.listCaseLedger(props.caseId, {}),
    ])
    const clues: any[] = clueRes.data?.data || []
    kpi.value.clueCount = clues.length
    let total = 0, confirmed = 0, recovered = 0
    for (const c of clues) {
      const amt = Number(c.amount) || 0
      total += amt
      const s = String(c.status || c.verificationStatus || '').toUpperCase()
      if (['CONFIRMED', 'VERIFIED', 'FROZEN', 'SEIZED', 'DISPOSED', 'RECOVERED'].includes(s)) confirmed += amt
      if (s === 'RECOVERED') recovered += amt
    }
    kpi.value.clueTotal = total
    kpi.value.confirmedAmount = confirmed
    kpi.value.recoveredAmount = recovered

    const assets = assetRes.items || []
    kpi.value.assetCount = assets.length
    kpi.value.frozenCount = assets.filter((a: any) => a.execStatus === 'FROZEN').length
    kpi.value.disposedCount = assets.filter((a: any) => ['DISPOSED', 'AUCTION'].includes(a.execStatus)).length
  } catch (e) {
    console.warn('[PropertyPanorama] KPI fetch failed', e)
  } finally {
    kpiLoading.value = false
  }
}

// ── Cross-component communication ──
// Clue → Ledger: after clue confirmed, switch to ledger and highlight
const pendingHighlightClueId = ref<string | null>(null)

function handleClueConfirmedSync(payload: { synced: boolean; assetId?: string; clueId?: string }) {
  if (!payload.synced) return
  // Auto-refresh KPI
  refreshKpi()
}

function switchToLedger(sourceClueId?: string) {
  if (sourceClueId) pendingHighlightClueId.value = sourceClueId
  subTab.value = 'ledger'
}

function switchToInvestigation(clueId?: string) {
  subTab.value = 'investigation'
  // The ClueTabView can pick up from here
  if (clueId) pendingFocusClueId.value = clueId
}
const pendingFocusClueId = ref<string | null>(null)

// Provide to children
provide('panoramaSwitchToLedger', switchToLedger)
provide('panoramaSwitchToInvestigation', switchToInvestigation)
provide('panoramaOnClueSync', handleClueConfirmedSync)
provide('panoramaRefreshKpi', refreshKpi)
provide('panoramaPendingFocusClueId', pendingFocusClueId)
provide('panoramaPendingHighlightClueId', pendingHighlightClueId)

function handleChildNavigate(tab: string) {
  // If the child wants to navigate to 'clues' or 'assets', handle internally
  if (tab === 'clues' || tab === 'investigation') {
    subTab.value = 'investigation'
    return
  }
  if (tab === 'assets' || tab === 'ledger') {
    subTab.value = 'ledger'
    return
  }
  // Otherwise propagate up to CaseDetailView
  emit('navigate', tab)
}

function fmtAmount(val: number): string {
  if (!val) return '¥0'
  if (val >= 1e8) return '¥' + (val / 1e8).toFixed(1) + '亿'
  if (val >= 1e4) return '¥' + (val / 1e4).toFixed(1) + '万'
  return '¥' + val.toLocaleString('zh-CN', { maximumFractionDigits: 0 })
}

const activeTabLabel = computed(() => subTab.value === 'investigation' ? '线索调查' : '财产台账')

const headerBadges = computed(() => {
  const badges: Array<{ label: string; tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'gray' }> = [
    { label: `当前模块：${activeTabLabel.value}`, tone: 'primary' },
    { label: `${kpi.value.clueCount} 条线索`, tone: kpi.value.clueCount > 0 ? 'info' : 'gray' },
    { label: `${kpi.value.assetCount} 条台账`, tone: kpi.value.assetCount > 0 ? 'success' : 'gray' },
  ]
  if (kpiLoading.value) badges.push({ label: '指标更新中', tone: 'warning' })
  return badges
})

function percentText(numerator: number, denominator: number, fallback: string): string {
  if (!denominator) return fallback
  return `${Math.round((numerator / denominator) * 100)}%`
}

const dashboardMetrics = computed(() => [
  {
    key: 'clue-count',
    label: '线索总数',
    value: `${kpi.value.clueCount} 条`,
    note: kpiLoading.value ? '正在汇总线索指标' : `线索估值 ${fmtAmount(kpi.value.clueTotal)}`,
    tone: kpi.value.clueCount > 0 ? 'info' as const : 'gray' as const,
  },
  {
    key: 'confirmed-amount',
    label: '已确认金额',
    value: formatShortMoney(kpi.value.confirmedAmount, '¥ 0.00'),
    note: `确认率 ${percentText(kpi.value.confirmedAmount, kpi.value.clueTotal, '未形成')}`,
    tone: kpi.value.confirmedAmount > 0 ? 'primary' as const : 'gray' as const,
  },
  {
    key: 'ledger-count',
    label: '财产台账',
    value: `${kpi.value.assetCount} 条`,
    note: kpi.value.assetCount > 0 ? `${kpi.value.frozenCount} 条已查控 / 冻结` : '尚未沉淀财产台账',
    tone: kpi.value.assetCount > 0 ? 'success' as const : 'gray' as const,
  },
  {
    key: 'frozen-count',
    label: '已冻结',
    value: `${kpi.value.frozenCount} 条`,
    note: kpi.value.frozenCount > 0 ? '已进入查控环节' : '暂未形成冻结措施',
    tone: kpi.value.frozenCount > 0 ? 'warning' as const : 'gray' as const,
  },
  {
    key: 'disposed-count',
    label: '已处置',
    value: `${kpi.value.disposedCount} 条`,
    note: kpi.value.disposedCount > 0 ? '已进入变价 / 处置阶段' : '暂未形成处置记录',
    tone: kpi.value.disposedCount > 0 ? 'warning' as const : 'gray' as const,
  },
  {
    key: 'recovered-amount',
    label: '已回收金额',
    value: formatShortMoney(kpi.value.recoveredAmount, '¥ 0.00'),
    note: `回收率 ${percentText(kpi.value.recoveredAmount, kpi.value.confirmedAmount, '未形成')}`,
    tone: kpi.value.recoveredAmount > 0 ? 'success' as const : 'gray' as const,
  },
])

watch(() => props.caseId, refreshKpi, { immediate: true })

// 从调查看板跳转过来时，自动切到线索调查子tab
watch(() => props.focusClueId, (val) => {
  if (val) {
    subTab.value = 'investigation'
    pendingFocusClueId.value = val
  }
}, { immediate: true })
</script>

<template>
  <section class="property-panorama theme-ops-density theme-workbench-ledger">
    <WorkbenchStickyHeader
      kicker="财产全景台账"
      title="财产全景"
      subtitle="线索调查与财产台账统一视图，按发现、确认、查控、处置顺序连续查阅。"
      :badges="headerBadges"
    >
      <template #actions>
        <WorkbenchActionButton
          label="返回案件详情"
          variant="ghost"
          @click="emit('navigate', 'workbench')"
        />
      </template>
    </WorkbenchStickyHeader>

    <WorkbenchDashboardStrip :metrics="dashboardMetrics" />

    <div class="panorama-switcher wb-print-surface">
      <div class="panorama-switcher__copy">
        <p class="panorama-switcher__title">财产业务模块</p>
        <p class="panorama-switcher__description">在线索调查与财产台账之间切换，少跳转连续查看。</p>
      </div>
      <div class="panorama-switcher__actions wb-no-print">
        <WorkbenchActionButton
          :label="`线索调查${kpi.clueCount ? ` · ${kpi.clueCount}` : ''}`"
          :variant="subTab === 'investigation' ? 'primary' : 'ghost'"
          @click="subTab = 'investigation'"
        />
        <WorkbenchActionButton
          :label="`财产台账${kpi.assetCount ? ` · ${kpi.assetCount}` : ''}`"
          :variant="subTab === 'ledger' ? 'primary' : 'ghost'"
          @click="subTab = 'ledger'"
        />
      </div>
    </div>

    <div class="panorama-content">
      <ClueTabView
        v-if="subTab === 'investigation'"
        :caseId="caseId"
        @navigate="handleChildNavigate"
      />
      <AssetLedgerTabView
        v-if="subTab === 'ledger'"
        :caseId="props.caseId"
        @navigate="handleChildNavigate"
      />
    </div>
  </section>
</template>

<style scoped>
.property-panorama {
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
  min-height: 0;
  background: var(--wb-surface, #f9fafb);
}

.panorama-switcher {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border-radius: 8px;
  background: var(--wb-content-surface, #ffffff);
  box-shadow: var(--wb-shadow, 0 0 24px rgba(17, 28, 45, 0.04));
}

.panorama-switcher__copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.panorama-switcher__title,
.panorama-switcher__description {
  margin: 0;
}

.panorama-switcher__title {
  font-size: 13px;
  font-weight: 700;
  color: var(--wb-text-strong, #101828);
}

.panorama-switcher__description {
  font-size: 12px;
  line-height: 1.5;
  color: var(--wb-text-muted, #667085);
}

.panorama-switcher__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* ── Content ── */
.panorama-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

/* ── Responsive ── */
@media (max-width: 900px) {
  .panorama-switcher {
    flex-direction: column;
    align-items: flex-start;
  }

  .panorama-switcher__actions {
    width: 100%;
  }

  .panorama-switcher__actions :deep(.wb-action-btn) {
    width: 100%;
  }
}
</style>
