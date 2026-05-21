import axios from 'axios'
import { getApiBaseUrl, resolveApiUrl } from './runtime'
import { getStoredCurrentTeamId, setStoredCurrentTeamId } from '../utils/teamScope'

/**
 * 团队端 (tenant-side) API 客户端
 *
 * 仅用于 /api/tenant/* 和 /api/auth/* 接口。
 * 平台端页面必须使用 platformApi（见 platform.ts）。
 */
const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

let currentTeamRecoveryPromise: Promise<string> | null = null

async function recoverCurrentTeamId(token: string): Promise<string> {
  const storedTeamId = getStoredCurrentTeamId()
  if (storedTeamId) return storedTeamId
  if (currentTeamRecoveryPromise) return currentTeamRecoveryPromise
  const payload = decodeJwtPayload(token)
  const userId = String(payload?.user_id || payload?.sub || '').trim()
  if (!userId) return ''

  currentTeamRecoveryPromise = (async () => {
    try {
      const response = await fetch(resolveApiUrl(`/api/tenant/users/${encodeURIComponent(userId)}/profile`), {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      if (!response.ok) return ''
      const data = await response.json().catch(() => ({}))
      const teams = Array.isArray(data?.data?.teams) ? data.data.teams : []
      const nextTeamId = String(teams.find((team: any) => String(team?.status || 'ACTIVE').toUpperCase() === 'ACTIVE')?.teamId || '').trim()
      if (nextTeamId) {
        setStoredCurrentTeamId(nextTeamId)
      }
      return nextTeamId
    } catch {
      return ''
    } finally {
      currentTeamRecoveryPromise = null
    }
  })()

  return currentTeamRecoveryPromise
}

// Attach JWT token from localStorage
apiClient.interceptors.request.use(async (config) => {
  const token = localStorage.getItem('lc_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  let currentTeamId = getStoredCurrentTeamId()
  if (!currentTeamId && token) {
    currentTeamId = await recoverCurrentTeamId(token)
  }
  if (currentTeamId) {
    config.headers['x-current-team-id'] = currentTeamId
  }
  // Per docs/15 §8.5: frontend NEVER sends tenantId
  return config
})

// 401 auto-refresh: try to refresh token before redirecting to login
let isRefreshing = false
let pendingRequests: Array<(token: string) => void> = []

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.')
    if (parts.length < 2) return null
    const b64 = parts[1]!.replace(/-/g, '+').replace(/_/g, '/')
    const binary = atob(b64)
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
}

function isTenantTokenValid(token: string): boolean {
  const payload = decodeJwtPayload(token)
  if (!payload) return false
  return !!(payload.tenant_id && (payload.user_id || payload.sub))
}

apiClient.interceptors.response.use(
  (res) => res,
  async (err) => {
    const originalRequest = err.config
    if (err.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true

      if (!isRefreshing) {
        isRefreshing = true
        const rt = localStorage.getItem('lc_refresh_token')
        if (!rt) { window.location.href = '/login'; return Promise.reject(err) }

        try {
          const res = await axios.post(resolveApiUrl('/api/auth/refresh'), { refreshToken: rt })
          const newToken = res.data.accessToken
          const nextRefreshToken = res.data.refreshToken
          if (!newToken || !isTenantTokenValid(newToken)) {
            throw new Error('Invalid refreshed token payload')
          }
          localStorage.setItem('lc_token', newToken)
          if (nextRefreshToken) {
            localStorage.setItem('lc_refresh_token', nextRefreshToken)
          }
          isRefreshing = false
          pendingRequests.forEach(cb => cb(newToken))
          pendingRequests = []
          originalRequest.headers.Authorization = `Bearer ${newToken}`
          return apiClient(originalRequest)
        } catch {
          isRefreshing = false
          pendingRequests = []
          localStorage.removeItem('lc_token')
          localStorage.removeItem('lc_refresh_token')
          window.location.href = '/login'
          return Promise.reject(err)
        }
      } else {
        // Queue requests while refresh in progress
        return new Promise((resolve) => {
          pendingRequests.push((newToken: string) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`
            resolve(apiClient(originalRequest))
          })
        })
      }
    }
    return Promise.reject(err)
  }
)

export default apiClient
