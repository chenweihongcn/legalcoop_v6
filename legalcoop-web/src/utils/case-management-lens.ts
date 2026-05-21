import type { LocationQuery, RouteLocationRaw } from 'vue-router'

export type CaseLensView = 'all' | 'trial' | 'arbitration' | 'nonlitigation' | 'execution' | 'terminated' | 'archived'
export type CaseScope = 'mine' | 'team' | 'tenant'

type CaseLensOption = {
  key: CaseLensView
  label: string
  shortLabel: string
  icon: string
  tone: CaseLensView
}

export const CASE_LENS_VIEW_OPTIONS: CaseLensOption[] = [
  { key: 'all', label: '全部案件', shortLabel: '全部', icon: '📋', tone: 'all' },
  { key: 'trial', label: '审判案件', shortLabel: '审判', icon: '⚖️', tone: 'trial' },
  { key: 'arbitration', label: '仲裁案件', shortLabel: '仲裁', icon: '🧾', tone: 'arbitration' },
  { key: 'nonlitigation', label: '非诉案件', shortLabel: '非诉', icon: '🤝', tone: 'nonlitigation' },
  { key: 'execution', label: '执行案件', shortLabel: '执行', icon: '🏛️', tone: 'execution' },
  { key: 'terminated', label: '终本案件', shortLabel: '终本', icon: '⏸️', tone: 'terminated' },
  { key: 'archived', label: '归档案件', shortLabel: '归档', icon: '🗂️', tone: 'archived' },
]

const CASE_LENS_VIEW_SET = new Set<CaseLensView>(CASE_LENS_VIEW_OPTIONS.map((item) => item.key))
const CASE_SCOPE_LABELS: Record<CaseScope, string> = {
  mine: '我的案件',
  team: '团队案件',
  tenant: '所有案件',
}

function firstQueryValue(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] || '').trim()
  return String(value || '').trim()
}

export function normalizeCaseLensView(value: unknown): CaseLensView {
  const normalized = String(value || '').trim().toLowerCase()
  if (!normalized) return 'all'
  if (normalized === 'non_litigation') return 'nonlitigation'
  if (normalized === 'non-litigation') return 'nonlitigation'
  if (CASE_LENS_VIEW_SET.has(normalized as CaseLensView)) return normalized as CaseLensView
  return 'all'
}

export function resolveDefaultCaseScope(isBusinessLead: boolean, canViewAllBusinessCases = false): CaseScope {
  if (isBusinessLead) return 'team'
  if (canViewAllBusinessCases) return 'tenant'
  return 'mine'
}

export function normalizeCaseScope(value: unknown, isBusinessLead: boolean, canViewAllBusinessCases = false): CaseScope {
  const normalized = String(value || '').trim().toLowerCase()
  if (normalized === 'tenant' && canViewAllBusinessCases) return 'tenant'
  if (normalized === 'team' && isBusinessLead) return 'team'
  if (normalized === 'mine') return 'mine'
  return resolveDefaultCaseScope(isBusinessLead, canViewAllBusinessCases)
}

export function resolveCaseListState(query: LocationQuery, isBusinessLead: boolean, canViewAllBusinessCases = false): { view: CaseLensView; scope: CaseScope } {
  return {
    view: normalizeCaseLensView(firstQueryValue(query.view)),
    scope: normalizeCaseScope(firstQueryValue(query.scope), isBusinessLead, canViewAllBusinessCases),
  }
}

export function resolveCaseListStateFromPath(path: string, isBusinessLead: boolean, canViewAllBusinessCases = false): { view: CaseLensView; scope: CaseScope } {
  const queryIndex = String(path || '').indexOf('?')
  const search = queryIndex >= 0 ? path.slice(queryIndex + 1) : ''
  const params = new URLSearchParams(search)
  return {
    view: normalizeCaseLensView(params.get('view')),
    scope: normalizeCaseScope(params.get('scope'), isBusinessLead, canViewAllBusinessCases),
  }
}

export function buildCaseListLocation(view: CaseLensView, scope: CaseScope): RouteLocationRaw {
  return {
    name: 'cases',
    query: {
      view,
      scope,
    },
  }
}

export function resolveCaseLensNavLabel(view: CaseLensView): string {
  return resolveCaseLensViewMeta(view).label
}

export function resolveCaseLensViewMeta(view: CaseLensView): CaseLensOption {
  return CASE_LENS_VIEW_OPTIONS.find((item) => item.key === view) ?? CASE_LENS_VIEW_OPTIONS[0]!
}

export function resolveCaseScopeLabel(scope: CaseScope): string {
  return CASE_SCOPE_LABELS[scope] || '案件管理'
}

export function resolveCaseListTitle(_view: CaseLensView, scope: CaseScope): string {
  return resolveCaseScopeLabel(scope)
}

export function resolveCaseListBackLabel(_view: CaseLensView, scope: CaseScope): string {
  return resolveCaseScopeLabel(scope)
}

export function resolveCaseListSubtitle(view: CaseLensView, scope: CaseScope): string {
  const scopeText = scope === 'mine' ? '我参与的案件范围' : scope === 'team' ? '当前团队案件范围' : '租户全部案件范围'
  if (view === 'all') return `统一按收案时间倒序查看${scopeText}，列表字段保持案件管理主档口径一致。`
  if (view === 'execution') return `当前按执行案件透镜查看${scopeText}，包含首次执行、终本续管、恢复执行等执行程序状态。`
  if (view === 'terminated') return `当前按终本管理透镜查看${scopeText}，作为执行案件的状态视图聚焦终本续管与恢复执行线索。`
  if (view === 'archived') return `当前按归档透镜查看${scopeText}，平台归档不等于法院程序终结。`
  return `当前按${resolveCaseLensNavLabel(view)}透镜查看${scopeText}，逐步收敛到统一案件主档 + 程序分支口径。`
}