/**
 * 主链路导航 — Composable
 * useChainNav：来源追踪 + 意图传递 + 智能返回 + 面包屑生成
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { buildCaseListLocation, resolveCaseListState } from '../utils/case-management-lens'
import {
  CHAIN_NODE_META,
  ORIGIN_BACK_ROUTES,
  INTENT_TO_ROLE,
  type ChainNode,
  type ChainOrigin,
  type ChainIntent,
} from '../types/chain'
import type { RolePerspective } from '../types/cases'

export function useChainNav() {
  const route = useRoute()
  const router = useRouter()

  // ── 来源解析 ──
  const origin = computed<ChainOrigin>(() => {
    const from = route.query.from as string | undefined
    if (from && from in ORIGIN_BACK_ROUTES) return from as ChainOrigin
    return 'direct'
  })

  const originLabel = computed(() => ORIGIN_BACK_ROUTES[origin.value].label)

  // ── 意图解析 ──
  const intent = computed<ChainIntent | null>(() => {
    const val = route.query.intent as string | undefined
    if (val && val in INTENT_TO_ROLE) return val as ChainIntent
    return null
  })

  /** 根据意图推导推荐角色视角 */
  const suggestedRole = computed<RolePerspective | null>(() => {
    if (!intent.value) return null
    return (INTENT_TO_ROLE[intent.value] || null) as RolePerspective | null
  })

  // ── 当前节点识别 ──
  const currentNode = computed<ChainNode | null>(() => {
    const name = route.name as string
    if (name === 'dashboard') return 'DASHBOARD'
    if (name === 'my-cases') return 'MY_CASES'
    if (name === 'cases' && resolveCaseListState(route.query, true, true).scope === 'mine') return 'MY_CASES'
    if (name === 'my-tasks') return 'MY_TASKS'
    if (name === 'case-detail' || name === 'case-detail-tabs') return 'BATTLE_CENTER'
    if (name === 'case-create') return 'CREATE'
    return null
  })

  // ── 智能返回 ──
  function goBack() {
    const backRoute = ORIGIN_BACK_ROUTES[origin.value]
    router.push(backRoute.to)
  }

  // ── 链路跳转（携带 from 参数） ──
  function goToCase(caseId: string, options?: { from?: ChainOrigin; intent?: ChainIntent; workspace?: string }) {
    const query: Record<string, string> = {}
    const fromVal = options?.from || resolveCurrentOriginTag()
    if (fromVal) query.from = fromVal
    query.workspace = options?.workspace || 'overview'
    query.tab = query.workspace === 'archive' ? 'archive' : 'overview'
    if (options?.intent) query.intent = options.intent
    router.push({ name: 'case-detail-tabs', params: { caseId }, query })
  }

  function goToMyCases() {
    router.push(buildCaseListLocation('all', 'mine'))
  }

  function goToMyTasks() {
    router.push({ name: 'personal-dashboard', query: { tab: 'tasks' } })
  }

  function goToDashboard() {
    router.push({ name: 'dashboard' })
  }

  function goToCreate() {
    router.push({ name: 'case-create' })
  }

  /** 当前页面作为来源标签 */
  function resolveCurrentOriginTag(): ChainOrigin {
    const name = route.name as string
    if (name === 'my-cases') return 'my-cases'
    if (name === 'cases' && resolveCaseListState(route.query, true, true).scope === 'mine') return 'my-cases'
    if (name === 'my-tasks') return 'my-tasks'
    if (name === 'dashboard') return 'dashboard'
    if (name === 'case-create') return 'create'
    if (name === 'cases') return 'cases'
    return 'direct'
  }

  // ── 面包屑 ──
  const breadcrumbs = computed(() => {
    const crumbs: Array<{ label: string; icon: string; path?: string; active: boolean }> = []
    const cur = currentNode.value

    // 总览始终在最前
    crumbs.push({
      label: CHAIN_NODE_META.DASHBOARD.label,
      icon: CHAIN_NODE_META.DASHBOARD.icon,
      path: CHAIN_NODE_META.DASHBOARD.path,
      active: cur === 'DASHBOARD',
    })

    // 根据来源决定中间节点
    if (cur === 'BATTLE_CENTER') {
      // 从哪来显示哪个中间节点
      if (origin.value === 'my-tasks') {
        crumbs.push({
          label: CHAIN_NODE_META.MY_TASKS.label,
          icon: CHAIN_NODE_META.MY_TASKS.icon,
          path: CHAIN_NODE_META.MY_TASKS.path,
          active: false,
        })
      } else {
        crumbs.push({
          label: CHAIN_NODE_META.MY_CASES.label,
          icon: CHAIN_NODE_META.MY_CASES.icon,
          path: CHAIN_NODE_META.MY_CASES.path,
          active: false,
        })
      }
      crumbs.push({
        label: CHAIN_NODE_META.BATTLE_CENTER.label,
        icon: CHAIN_NODE_META.BATTLE_CENTER.icon,
        active: true,
      })
    } else if (cur === 'MY_CASES') {
      crumbs.push({
        label: CHAIN_NODE_META.MY_CASES.label,
        icon: CHAIN_NODE_META.MY_CASES.icon,
        active: true,
      })
    } else if (cur === 'MY_TASKS') {
      crumbs.push({
        label: CHAIN_NODE_META.MY_TASKS.label,
        icon: CHAIN_NODE_META.MY_TASKS.icon,
        active: true,
      })
    } else if (cur === 'CREATE') {
      crumbs.push({
        label: CHAIN_NODE_META.CREATE.label,
        icon: CHAIN_NODE_META.CREATE.icon,
        active: true,
      })
    }

    return crumbs
  })

  return {
    origin,
    originLabel,
    intent,
    suggestedRole,
    currentNode,
    breadcrumbs,
    goBack,
    goToCase,
    goToMyCases,
    goToMyTasks,
    goToDashboard,
    goToCreate,
    resolveCurrentOriginTag,
  }
}
