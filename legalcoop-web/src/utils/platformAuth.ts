const LEGACY_PLATFORM_ROLE_ALIASES: Record<string, string> = {
  'ROLE-PA': 'platform_admin',
  'ROLE-PS': 'platform_support',
}

export function normalizePlatformRole(rawRole: unknown): string {
  const role = String(rawRole || '').trim()
  if (!role) return ''
  return LEGACY_PLATFORM_ROLE_ALIASES[role] || role
}

export function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  return atob(padded)
}

export function readPlatformTokenPayload(token?: string | null): Record<string, unknown> | null {
  const tokenValue = String(token || '').trim()
  if (!tokenValue) return null
  const parts = tokenValue.split('.')
  if (parts.length < 2) return null
  try {
    const payload = JSON.parse(decodeBase64Url(parts[1] || ''))
    return payload && typeof payload === 'object' ? payload as Record<string, unknown> : null
  } catch {
    return null
  }
}

export function readPlatformRole(): string {
  const cachedRole = normalizePlatformRole(localStorage.getItem('lc_platform_role'))
  if (cachedRole) return cachedRole
  const payload = readPlatformTokenPayload(localStorage.getItem('lc_platform_token'))
  return normalizePlatformRole(payload?.platform_role)
}

export function syncPlatformRoleCache(): string {
  const role = readPlatformRole()
  if (role) {
    localStorage.setItem('lc_platform_role', role)
  }
  return role
}