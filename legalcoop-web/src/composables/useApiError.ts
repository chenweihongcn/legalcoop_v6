import { ref } from 'vue'

/**
 * 统一 API 错误状态管理 — 团队端/平台端通用
 *
 * 状态枚举:
 *   loading    — 请求进行中
 *   success    — 正常返回数据（可能为空数组）
 *   empty      — 200 + 空结果（合法）
 *   forbidden  — 403 无权限
 *   not_found  — 404 资源不存在
 *   cross_scope_error — 409 视角不匹配
 *   server_error — 500 服务端异常
 *   network_error — 网络不可达
 */
export type PageState =
  | 'loading'
  | 'success'
  | 'empty'
  | 'forbidden'
  | 'not_found'
  | 'cross_scope_error'
  | 'config_error'
  | 'server_error'
  | 'network_error'

export interface ApiErrorInfo {
  status: number | null
  message: string
  detail?: string
}

function localizeBackendMessage(msg?: string): string {
  if (!msg) return ''
  const exactMap: Record<string, string> = {
    'Invalid token': '登录凭证无效，请重新登录',
    'Invalid or expired token': '登录已失效，请重新登录',
    'Invalid refresh token': '刷新凭证无效，请重新登录',
    'Case not found': '案件不存在',
    'Draft not found': '草稿不存在',
    'Draft not found or version conflict': '草稿不存在或版本冲突',
    'Task not found': '任务不存在',
    'Subject not found': '主体不存在',
    'Missing user context': '缺少用户上下文，请重新登录',
    'Missing user': '缺少用户信息，请重新登录',
    'No fields to update': '没有可更新的字段',
    'content is required': '内容不能为空',
    'title is required': '标题不能为空',
    'name required': '名称不能为空',
    'title required': '标题不能为空',
    'status required': '状态不能为空',
    'toStatus required': '目标状态不能为空',
    'anchorId required': '锚点不能为空',
    'Network Error': '网络连接失败，请稍后重试',
    'Unauthorized': '未授权访问，请重新登录',
    'Forbidden': '无权限访问此资源',
    'Not Found': '请求的资源不存在',
    'Internal Server Error': '服务端异常，请稍后重试',
    'No matching workflow template found': '该程序类型暂无对应工作流模板',
    'Template has no nodes': '工作流模板暂无节点配置',
    'Workflow already initialized': '工作流已初始化，请勿重复操作',
  }
  if (exactMap[msg]) return exactMap[msg]

  if (/username and password required/i.test(msg)) return '用户名和密码不能为空'
  if (/refreshToken is required/i.test(msg)) return '刷新凭证不能为空'
  if (/^(.+) is required$/i.test(msg)) {
    const field = msg.replace(/^(.+) is required$/i, '$1')
    return `${field} 为必填项`
  }
  if (/^status must be /i.test(msg)) return '状态值不合法'
  if (/request failed with status code\s*400/i.test(msg)) return '请求参数错误'
  if (/request failed with status code\s*401/i.test(msg)) return '登录已过期，请重新登录'
  if (/request failed with status code\s*403/i.test(msg)) return '无权限访问此资源'
  if (/request failed with status code\s*404/i.test(msg)) return '请求的资源不存在'
  if (/request failed with status code\s*409/i.test(msg)) return '操作冲突，请刷新后重试'
  if (/request failed with status code\s*422/i.test(msg)) return '数据验证失败'
  if (/request failed with status code\s*429/i.test(msg)) return '请求过于频繁，请稍后重试'
  if (/request failed with status code\s*5\d\d/i.test(msg)) return '服务端异常，请稍后重试'
  if (/cannot be edited/i.test(msg)) return '当前状态下不可编辑'
  if (/only DRAFT can be confirmed/i.test(msg)) return '仅草稿状态可确认'
  if (/only CONFIRMED can be revoked/i.test(msg)) return '仅已确认状态可撤销'
  if (/action must be confirm or revoke/i.test(msg)) return '操作类型仅支持确认或撤销'
  if (/failed to load/i.test(msg)) return '加载失败'
  if (/network\s*error/i.test(msg)) return '网络连接失败，请稍后重试'
  if (/timeout/i.test(msg)) return '请求超时，请稍后重试'

  // 兜底：纯英文错误不直接透传给终端用户
  if (!/[\u4e00-\u9fa5]/.test(msg) && /[A-Za-z]/.test(msg)) {
    return '操作失败，请稍后重试'
  }
  return msg
}

/** 从 axios 错误对象中提取结构化错误信息 */
export function extractApiError(e: unknown): ApiErrorInfo {
  const axiosErr = e as { response?: { status?: number; data?: { message?: string; code?: string } }; message?: string }
  const status = axiosErr?.response?.status ?? null
  const serverMsg = localizeBackendMessage(axiosErr?.response?.data?.message)
  const fallback = localizeBackendMessage(axiosErr?.message) || '未知错误'

  const serverCode = axiosErr?.response?.data?.code

  // CONFIG_ERROR = DB schema mismatch, surface actionable message
  if (status === 500 && serverCode === 'CONFIG_ERROR') {
    return {
      status,
      message: serverMsg || '系统升级未完成（数据库结构缺失），请联系管理员执行迁移',
      detail: serverCode,
    }
  }

  const messageMap: Record<number, string> = {
    400: serverMsg || '请求参数错误',
    401: '登录已过期，请重新登录',
    403: serverMsg || '无权限访问此资源',
    404: serverMsg || '请求的资源不存在',
    409: serverMsg || '操作视角不匹配，请确认当前身份',
    422: serverMsg || '数据验证失败',
    429: '请求过于频繁，请稍后重试',
    500: serverMsg || '服务端异常，请稍后重试',
    502: '服务暂时不可用',
    503: '服务维护中，请稍后重试',
  }

  return {
    status,
    message: status && messageMap[status] ? messageMap[status] : serverMsg || fallback,
    detail: axiosErr?.response?.data?.code,
  }
}

/** 根据 HTTP 状态码推断页面状态 */
export function resolvePageState(e: unknown): PageState {
  const { status, detail } = extractApiError(e)
  if (status === null) return 'network_error'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not_found'
  if (status === 409) return 'cross_scope_error'
  if (detail === 'CONFIG_ERROR') return 'config_error'
  if (status >= 500) return 'server_error'
  return 'server_error'
}

/** 获取面向用户的中文提示 */
export function getStateMessage(state: PageState, scope: 'tenant' | 'platform' = 'tenant'): string {
  const messages: Record<PageState, string> = {
    loading: '加载中…',
    success: '',
    empty: scope === 'tenant'
      ? '当前机构下暂无数据'
      : '暂无数据',
    forbidden: scope === 'tenant'
      ? '你无权访问该机构外的数据'
      : '无权限访问此数据',
    not_found: scope === 'tenant'
      ? '请求的资源在本机构下不存在'
      : '请求的资源不存在',
    cross_scope_error: '接口视角不匹配，请检查当前登录身份',
    config_error: '系统升级未完成（数据库结构缺失），请联系管理员执行迁移',
    server_error: '服务端异常，请稍后重试或联系管理员',
    network_error: '网络连接失败，请检查网络后重试',
  }
  return messages[state]
}

/**
 * Composable: 统一加载状态管理
 *
 * 用法:
 * ```ts
 * const { state, error, loading, wrap } = useApiState()
 * await wrap(async () => {
 *   const data = await caseApi.listCases()
 *   if (data.items.length === 0) return 'empty'
 * })
 * ```
 */
export function useApiState(scope: 'tenant' | 'platform' = 'tenant') {
  const state = ref<PageState>('loading')
  const error = ref<ApiErrorInfo | null>(null)
  const loading = ref(false)

  async function wrap<T>(fn: () => Promise<T | 'empty' | void>): Promise<T | undefined> {
    loading.value = true
    state.value = 'loading'
    error.value = null
    try {
      const result = await fn()
      if (result === 'empty') {
        state.value = 'empty'
        return undefined
      }
      state.value = 'success'
      return result as T
    } catch (e: unknown) {
      state.value = resolvePageState(e)
      error.value = extractApiError(e)
      return undefined
    } finally {
      loading.value = false
    }
  }

  function stateMessage(): string {
    return getStateMessage(state.value, scope)
  }

  return { state, error, loading, wrap, stateMessage }
}
