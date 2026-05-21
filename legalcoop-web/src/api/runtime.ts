const LOCAL_DEV_HOSTS = new Set(['127.0.0.1', 'localhost'])
const viteEnv = import.meta.env || {}
const DEFAULT_LOCAL_API_PORT = String(viteEnv.VITE_LOCAL_API_PORT || '3000').trim() || '3000'

function trimTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, '')
}

export function getApiBaseUrl(): string {
  const explicitBase = trimTrailingSlashes(String(viteEnv.VITE_API_BASE_URL || '').trim())
  if (explicitBase) return explicitBase
  if (typeof window === 'undefined') return ''

  const { protocol, hostname, port } = window.location
  if (!LOCAL_DEV_HOSTS.has(hostname)) return ''
  if (!port || port === DEFAULT_LOCAL_API_PORT) return ''
  return `${protocol}//${hostname}:${DEFAULT_LOCAL_API_PORT}`
}

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const baseUrl = getApiBaseUrl()
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath
}

export function rewriteApiRequestUrl(inputUrl: string): string {
  if (!inputUrl) return inputUrl
  if (inputUrl.startsWith('/api/')) {
    return resolveApiUrl(inputUrl)
  }
  if (typeof window === 'undefined') return inputUrl

  try {
    const candidate = new URL(inputUrl, window.location.origin)
    if (candidate.origin !== window.location.origin || !candidate.pathname.startsWith('/api/')) {
      return inputUrl
    }

    const baseUrl = getApiBaseUrl()
    if (!baseUrl) return inputUrl
    return `${baseUrl}${candidate.pathname}${candidate.search}${candidate.hash}`
  } catch {
    return inputUrl
  }
}