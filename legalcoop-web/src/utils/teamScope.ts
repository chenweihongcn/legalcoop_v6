export const CURRENT_TEAM_STORAGE_KEY = 'lc_current_team_id'
export const CURRENT_TEAM_CHANGED_EVENT = 'lc-current-team-changed'

function normalizeTeamId(value?: string | null) {
  return String(value || '').trim()
}

export function getStoredCurrentTeamId() {
  if (typeof window === 'undefined') return ''
  return normalizeTeamId(localStorage.getItem(CURRENT_TEAM_STORAGE_KEY))
}

export function setStoredCurrentTeamId(teamId?: string | null) {
  if (typeof window === 'undefined') return
  const normalizedTeamId = normalizeTeamId(teamId)
  if (normalizedTeamId) {
    localStorage.setItem(CURRENT_TEAM_STORAGE_KEY, normalizedTeamId)
  } else {
    localStorage.removeItem(CURRENT_TEAM_STORAGE_KEY)
  }
  window.dispatchEvent(new CustomEvent(CURRENT_TEAM_CHANGED_EVENT, {
    detail: { teamId: normalizedTeamId || null },
  }))
}