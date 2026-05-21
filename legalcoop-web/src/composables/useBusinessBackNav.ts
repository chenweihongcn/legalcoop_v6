import { computed } from 'vue'
import {
  useRoute,
  useRouter,
  type LocationQuery,
  type RouteLocationNormalizedLoaded,
  type RouteLocationRaw,
  type RouteParamsRawGeneric,
  type Router,
} from 'vue-router'
import { buildCaseListLocation, resolveCaseListBackLabel, resolveCaseListState } from '../utils/case-management-lens'

type RouteLike = {
  name?: string | symbol | null
  path: string
  fullPath?: string
  query: LocationQuery
  params: Record<string, unknown>
  meta?: Record<string, unknown>
  hash?: string
}

type BusinessBackTarget = {
  kind: 'route' | 'history'
  label: string
  to: RouteLocationRaw
}

export const BUSINESS_BACK_QUERY_KEYS = {
  to: '__back',
  label: '__backLabel',
  skipCapture: '__backSkipCapture',
} as const

const CAPTURE_ROUTE_NAMES = new Set([
  'case-detail-tabs',
  'case-create',
  'case-edit',
  'CaseInterestCalc',
  'review-detail',
  'playbook-detail',
  'asset-create',
  'asset-edit',
  'asset-detail',
  'subject-profile',
  'judge-profile',
  'court-profile',
])

const HISTORY_UNSAFE_SOURCE_NAMES = new Set([
  'Login',
  'TenantLogin',
  'PlatformLogin',
  'case-create',
  'case-edit',
])

const LEGACY_FROM_TARGETS: Record<string, { label: string; to: RouteLocationRaw }> = {
  'case-list': { label: '返回全部案件', to: buildCaseListLocation('all', 'team') },
  'cases': { label: '返回全部案件', to: buildCaseListLocation('all', 'team') },
  'my-cases': { label: '返回我的案件', to: buildCaseListLocation('all', 'mine') },
  'personal-dashboard': { label: '返回我的工作台', to: { name: 'personal-dashboard' } },
  'dashboard': { label: '返回智能总览', to: { name: 'dashboard' } },
  'archive-list': { label: '返回文档归档库', to: { name: 'archives' } },
  'my-submissions': { label: '返回我的提交', to: { name: 'personal-dashboard', query: { tab: 'submissions' } } },
  'create': { label: '返回我的案件', to: buildCaseListLocation('all', 'mine') },
  'create-wizard': { label: '返回我的案件', to: buildCaseListLocation('all', 'mine') },
  'direct': { label: '返回全部案件', to: buildCaseListLocation('all', 'team') },
}

function firstQueryValue(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] || '').trim()
  return String(value || '').trim()
}

function routeNameOf(route: Pick<RouteLike, 'name'>): string {
  return typeof route.name === 'string' ? route.name : ''
}

function isInternalAppPath(path: string): boolean {
  return path.startsWith('/app/') || path.startsWith('/client/') || path.startsWith('/platform/')
}

function buildReturnLabel(label: string): string {
  const normalized = String(label || '').trim()
  if (!normalized) return '返回上一层'
  return normalized.startsWith('返回') ? normalized : `返回${normalized}`
}

function resolvePersonalDashboardLabel(route: Pick<RouteLike, 'query'>): string {
  const tab = firstQueryValue(route.query.tab)
  if (tab === 'tasks') return '我的待办'
  if (tab === 'submissions') return '我的提交'
  return '我的工作台'
}

function resolveCaseDetailLabel(route: Pick<RouteLike, 'query'>): string {
  const tab = firstQueryValue(route.query.tab) || firstQueryValue(route.query.workspace)
  if (tab === 'workbench' || tab === 'overview') return '案件详情'
  if (tab === 'property') return '财产全景'
  if (tab === 'archive') return '案件归档'
  if (tab === 'graph') return '主体图谱'
  if (tab === 'tasks') return '案件任务'
  if (tab === 'files') return '案件材料'
  if (tab === 'timeline') return '案件时间线'
  if (tab === 'proceedings') return '程序分支'
  if (tab === 'collaboration') return '协作与对接'
  return '案件详情'
}

function resolveRouteLabel(route: RouteLike, router: Router): string {
  const name = routeNameOf(route)
  if (name === 'personal-dashboard') return resolvePersonalDashboardLabel(route)
  if (name === 'case-detail-tabs' || name === 'case-detail') return resolveCaseDetailLabel(route)
  if (name === 'cases' || name === 'my-cases') {
    const fallbackMine = name === 'my-cases'
    const state = resolveCaseListState(route.query, !fallbackMine, true)
    return resolveCaseListBackLabel(state.view, fallbackMine ? 'mine' : state.scope)
  }

  const labelMap: Record<string, string> = {
    'archives': '文档归档库',
    'reviews': '收案审核',
    'review-detail': '审核详情',
    'assets': '财产台账',
    'asset-create': '财产录入',
    'asset-edit': '财产编辑',
    'asset-detail': '财产详情',
    'subjects': '主体管理',
    'subject-profile': '主体画像',
    'dashboard': '智能总览',
    'case-create': '新建案件',
    'case-edit': '编辑案件',
    'CaseInterestCalc': '利息计算引擎',
    'playbooks': '办案方法库',
    'playbook-detail': '办案方法详情',
    'judges': '法院与法官',
    'judge-profile': '法官画像',
    'court-profile': '法院画像',
  }

  if (labelMap[name]) return labelMap[name]

  const metaTitle = String(route.meta?.title || '').trim()
  if (metaTitle) return metaTitle

  if (route.path && isInternalAppPath(route.path)) {
    const resolved = router.resolve(route.path)
    const resolvedMetaTitle = String(resolved.meta?.title || '').trim()
    if (resolvedMetaTitle) return resolvedMetaTitle
  }

  return '上一层'
}

function sameRouteRecord(left: RouteLike, right: RouteLike): boolean {
  return routeNameOf(left) !== ''
    && routeNameOf(left) === routeNameOf(right)
    && JSON.stringify(left.params || {}) === JSON.stringify(right.params || {})
}

function normalizeRouteParamValue(value: unknown): string | number | Array<string | number> | undefined {
  if (Array.isArray(value)) {
    const items = value
      .filter((item): item is string | number => typeof item === 'string' || typeof item === 'number')
    return items.length ? items : undefined
  }
  if (typeof value === 'string' || typeof value === 'number') return value
  return undefined
}

function normalizeRouteParams(params: Record<string, unknown>): RouteParamsRawGeneric {
  const normalized: RouteParamsRawGeneric = {}
  for (const [key, value] of Object.entries(params || {})) {
    const nextValue = normalizeRouteParamValue(value)
    if (nextValue !== undefined) normalized[key] = nextValue
  }
  return normalized
}

function buildRouteLocation(
  route: Pick<RouteLike, 'name' | 'path' | 'params' | 'query' | 'hash'>,
): RouteLocationRaw {
  if (routeNameOf(route)) {
    return {
      name: route.name as string,
      params: normalizeRouteParams(route.params),
      query: route.query,
      hash: route.hash,
      replace: true,
    }
  }

  return {
    path: route.path,
    query: route.query,
    hash: route.hash,
    replace: true,
  }
}

function stripBusinessBackCaptureFlag(route: RouteLike): RouteLocationRaw {
  const query = { ...route.query }
  delete query[BUSINESS_BACK_QUERY_KEYS.skipCapture]
  return buildRouteLocation({
    name: route.name,
    path: route.path,
    params: route.params,
    query,
    hash: route.hash,
  })
}

function withBusinessBackCaptureBypass(to: RouteLocationRaw, router: Router): RouteLocationRaw {
  const resolved = router.resolve(to)
  return buildRouteLocation({
    name: resolved.name,
    path: resolved.path,
    params: resolved.params,
    query: {
      ...resolved.query,
      [BUSINESS_BACK_QUERY_KEYS.skipCapture]: '1',
    },
    hash: resolved.hash,
  })
}

function explicitBackTarget(route: RouteLike, router: Router): BusinessBackTarget | null {
  const backTo = firstQueryValue(route.query[BUSINESS_BACK_QUERY_KEYS.to])
  if (!backTo || !isInternalAppPath(backTo)) return null
  const label = firstQueryValue(route.query[BUSINESS_BACK_QUERY_KEYS.label])
  const resolved = router.resolve(backTo)
  return {
    kind: 'route',
    label: buildReturnLabel(label || resolveRouteLabel(resolved as RouteLike, router)),
    to: backTo,
  }
}

function legacyFromTarget(route: RouteLike): BusinessBackTarget | null {
  const from = firstQueryValue(route.query.from)
  const target = LEGACY_FROM_TARGETS[from]
  if (!target) return null
  return {
    kind: 'route',
    label: target.label,
    to: target.to,
  }
}

function historyBackTarget(route: RouteLike, router: Router): BusinessBackTarget | null {
  if (typeof window === 'undefined') return null

  const historyBack = typeof window.history.state?.back === 'string'
    ? String(window.history.state.back || '').trim()
    : ''

  if (!historyBack || !isInternalAppPath(historyBack)) return null
  if (historyBack === String(route.fullPath || route.path || '').trim()) return null

  const resolved = router.resolve(historyBack)
  if (HISTORY_UNSAFE_SOURCE_NAMES.has(routeNameOf(resolved as RouteLike))) return null

  return {
    kind: 'history',
    label: buildReturnLabel(resolveRouteLabel(resolved as RouteLike, router)),
    to: historyBack,
  }
}

function fallbackTarget(route: RouteLike): BusinessBackTarget {
  const name = routeNameOf(route)
  const caseId = String(route.params.caseId || '').trim()

  if (name === 'CaseInterestCalc') {
    if (caseId) {
      return {
        kind: 'route',
        label: '返回案件详情',
        to: {
          name: 'case-detail-tabs',
          params: { caseId },
          query: { tab: 'workbench', workspace: 'workbench' },
        },
      }
    }
    return { kind: 'route', label: '返回我的工作台', to: { name: 'personal-dashboard' } }
  }

  if (name === 'asset-create' || name === 'asset-edit' || name === 'asset-detail') {
    return { kind: 'route', label: '返回财产台账', to: { name: 'assets' } }
  }

  if (name === 'subject-profile') {
    return { kind: 'route', label: '返回主体管理', to: { name: 'subjects' } }
  }

  if (name === 'judge-profile' || name === 'court-profile') {
    return { kind: 'route', label: '返回法院与法官', to: { name: 'judges' } }
  }

  if (name === 'review-detail') {
    return { kind: 'route', label: '返回收案审核', to: { name: 'reviews' } }
  }

  if (name === 'playbook-detail') {
    return { kind: 'route', label: '返回办案方法库', to: { name: 'playbooks' } }
  }

  if (name === 'case-create') {
    return { kind: 'route', label: '返回我的案件', to: buildCaseListLocation('all', 'mine') }
  }

  if (name === 'case-edit') {
    if (caseId) {
      return {
        kind: 'route',
        label: '返回案件详情',
        to: { name: 'case-detail-tabs', params: { caseId }, query: { tab: 'workbench', workspace: 'workbench' } },
      }
    }
    return { kind: 'route', label: '返回全部案件', to: buildCaseListLocation('all', 'team') }
  }

  return { kind: 'route', label: '返回全部案件', to: buildCaseListLocation('all', 'team') }
}

export function resolveBusinessBackTarget(route: RouteLocationNormalizedLoaded, router: Router): BusinessBackTarget {
  return explicitBackTarget(route as RouteLike, router)
    || legacyFromTarget(route as RouteLike)
    || historyBackTarget(route as RouteLike, router)
    || fallbackTarget(route as RouteLike)
}

export function shouldCaptureBusinessBack(route: Pick<RouteLike, 'name'>): boolean {
  return CAPTURE_ROUTE_NAMES.has(routeNameOf(route))
}

export function injectBusinessBackQuery(
  to: RouteLocationNormalizedLoaded,
  from: RouteLocationNormalizedLoaded,
  router: Router,
): RouteLocationRaw | null {
  if (!shouldCaptureBusinessBack(to as RouteLike)) return null
  if (firstQueryValue(to.query[BUSINESS_BACK_QUERY_KEYS.skipCapture])) return null
  if (firstQueryValue(to.query[BUSINESS_BACK_QUERY_KEYS.to])) return null
  if (!routeNameOf(from as RouteLike)) return null
  if (!isInternalAppPath(String(from.fullPath || '').trim())) return null
  if (sameRouteRecord(to as RouteLike, from as RouteLike)) return null

  const toName = routeNameOf(to as RouteLike)
  const fromName = routeNameOf(from as RouteLike)
  if (toName === 'case-detail-tabs' && (fromName === 'case-create' || fromName === 'case-edit')) {
    return null
  }

  const query = {
    ...to.query,
    [BUSINESS_BACK_QUERY_KEYS.to]: from.fullPath,
    [BUSINESS_BACK_QUERY_KEYS.label]: buildReturnLabel(resolveRouteLabel(from as RouteLike, router)),
  }

  return buildRouteLocation({
    name: to.name,
    path: to.path,
    params: to.params,
    query,
    hash: to.hash,
  })
}

export function useBusinessBackNav() {
  const route = useRoute()
  const router = useRouter()

  const backTarget = computed(() => resolveBusinessBackTarget(route, router))
  const backLabel = computed(() => backTarget.value.label)

  async function goBack() {
    if (backTarget.value.kind === 'history') {
      await router.back()
      return
    }
    await router.replace(withBusinessBackCaptureBypass(backTarget.value.to, router))

    const currentRoute = router.currentRoute.value
    if (firstQueryValue(currentRoute.query[BUSINESS_BACK_QUERY_KEYS.skipCapture])) {
      await router.replace(stripBusinessBackCaptureFlag(currentRoute as RouteLike))
    }
  }

  return {
    backTarget,
    backLabel,
    goBack,
  }
}