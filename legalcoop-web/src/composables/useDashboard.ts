/**
 * 案件首页总览 — Composable
 * useDashboard：角色推断 + 数据加载 + 格式化工具
 */
import { ref, computed } from 'vue'
import { useAuthStore } from '../stores'
import type {
  DashboardRole,
  DashboardOverview,
  WorkloadItem,
  HighPriorityItem,
  RiskAlert,
  AlertLevel,
} from '../types/dashboard'
import { dashboardApi } from '../api/dashboard'

const DASHBOARD_CASE_TYPE_LABELS: Record<string, string> = {
  FULL_PROCESS: '全流程代理',
  FULL_PROCESS_CASE: '全流程代理',
  STAGE_PROCESS: '分阶段代理',
  STAGE_PROCESS_CASE: '分阶段代理',
  PHASED_PROCESS: '分阶段代理',
  MATTER_PROCESS: '分事项代理',
  SINGLE_MATTER: '分事项代理',
  SINGLE_MATTER_CASE: '分事项代理',
  ITEM_PROCESS: '分事项代理',
}

function normalizeDashboardCaseTypeLabel(typeCode?: string, fallbackLabel?: string): string {
  const normalizedTypeCode = String(typeCode || '').trim().toUpperCase()
  return DASHBOARD_CASE_TYPE_LABELS[normalizedTypeCode] || fallbackLabel || typeCode || '其他'
}

function normalizeDashboardOverview(payload: DashboardOverview): DashboardOverview {
  return {
    ...payload,
    structure: {
      ...payload.structure,
      caseTypeBreakdown: (payload.structure?.caseTypeBreakdown || []).map((item) => ({
        ...item,
        typeLabel: normalizeDashboardCaseTypeLabel(item.typeCode, item.typeLabel),
      })),
    },
  }
}

export function useDashboard() {
  const auth = useAuthStore()

  // ── 角色推断 ──
  const dashboardRole = computed<DashboardRole>(() => {
    if (auth.isBusinessLead) return 'LEADER'
    if (auth.isLeadLawyer) return 'LEAD_LAWYER'
    if (auth.isLawyer) return 'LAWYER'
    return 'ASSISTANT'
  })

  const isLeaderView = computed(() => dashboardRole.value === 'LEADER')

  // ── 数据 ──
  const overview = ref<DashboardOverview | null>(null)
  const loading = ref(false)
  const error = ref('')

  async function loadOverview() {
    loading.value = true
    error.value = ''
    try {
      overview.value = normalizeDashboardOverview(await dashboardApi.getOverview())
    } catch (e: unknown) {
      error.value = e instanceof Error ? e.message : '加载总览数据失败'
    } finally {
      loading.value = false
    }
  }

  // ── 格式化工具 ──
  function fmtAmount(n: number): string {
    if (n >= 100_000_000) return `¥${(n / 100_000_000).toFixed(2)}亿`
    if (n >= 10_000) return `¥${(n / 10_000).toFixed(1)}万`
    return `¥${n.toLocaleString()}`
  }

  function fmtPercent(n: number): string {
    return `${n.toFixed(1)}%`
  }

  function fmtDays(n: number): string {
    return `${n.toFixed(0)}天`
  }

  function fmtHours(n: number): string {
    if (n >= 24) return `${(n / 24).toFixed(1)}天`
    return `${n.toFixed(1)}h`
  }

  // ── 负载评估色 ──
  function loadLevelColor(level: WorkloadItem['loadLevel']): string {
    const map: Record<string, string> = {
      LIGHT: '#586579', NORMAL: '#0037d0', HEAVY: '#1b4dff', OVERLOAD: '#c51d13',
    }
    return map[level] || '#586579'
  }

  function loadLevelLabel(level: WorkloadItem['loadLevel']): string {
    const map: Record<string, string> = {
      LIGHT: '轻松', NORMAL: '正常', HEAVY: '较重', OVERLOAD: '超载',
    }
    return map[level] || level
  }

  // ── 告警排序（严重优先） ──
  const ALERT_ORDER: Record<AlertLevel, number> = { CRITICAL: 0, WARNING: 1, INFO: 2 }

  function sortAlerts(alerts: RiskAlert[]): RiskAlert[] {
    return [...alerts].sort((a, b) => (ALERT_ORDER[a.level] ?? 9) - (ALERT_ORDER[b.level] ?? 9))
  }

  // ── 高优清单按类型分组 ──
  function groupHighPriority(items: HighPriorityItem[]) {
    const groups: Record<string, HighPriorityItem[]> = {}
    for (const item of items) {
      if (!groups[item.type]) groups[item.type] = []
      groups[item.type]!.push(item)
    }
    return groups
  }

  return {
    dashboardRole,
    isLeaderView,
    overview,
    loading,
    error,
    loadOverview,
    fmtAmount,
    fmtPercent,
    fmtDays,
    fmtHours,
    loadLevelColor,
    loadLevelLabel,
    sortAlerts,
    groupHighPriority,
  }
}
