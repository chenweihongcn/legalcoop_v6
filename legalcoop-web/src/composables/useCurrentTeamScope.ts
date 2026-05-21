import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { userApi, type TenantUserProfileV2Data } from '../api/users'
import { useAuthStore } from '../stores/auth'
import {
  CURRENT_TEAM_CHANGED_EVENT,
  getStoredCurrentTeamId,
  setStoredCurrentTeamId,
} from '../utils/teamScope'

type TeamOption = TenantUserProfileV2Data['teams'][number]

export function useCurrentTeamScope() {
  const auth = useAuthStore()
  const teamOptions = ref<TeamOption[]>([])
  const currentTeamId = ref(getStoredCurrentTeamId())
  const teamLoading = ref(false)
  let loadPromise: Promise<void> | null = null

  async function ensureTeamScopeReady(force = false) {
    const userId = String(auth.userId || '').trim()
    if (!userId) {
      teamOptions.value = []
      currentTeamId.value = ''
      return
    }
    if (!force && loadPromise) return loadPromise
    if (!force && teamOptions.value.length > 0) return
    loadPromise = (async () => {
      teamLoading.value = true
      try {
        const profile = await userApi.getUserProfileV2(userId)
        const nextTeams = Array.isArray(profile?.teams)
          ? profile.teams.filter(team => String(team?.status || 'ACTIVE').toUpperCase() === 'ACTIVE')
          : []
        teamOptions.value = nextTeams
        const storedTeamId = getStoredCurrentTeamId()
        const fallbackTeamId = nextTeams.some(team => team.teamId === storedTeamId)
          ? storedTeamId
          : String(nextTeams[0]?.teamId || '').trim()
        currentTeamId.value = fallbackTeamId
        if (fallbackTeamId !== storedTeamId) {
          setStoredCurrentTeamId(fallbackTeamId)
        }
      } finally {
        teamLoading.value = false
        loadPromise = null
      }
    })()
    return loadPromise
  }

  function updateCurrentTeam(teamId: string) {
    const normalizedTeamId = String(teamId || '').trim()
    currentTeamId.value = normalizedTeamId
    setStoredCurrentTeamId(normalizedTeamId)
  }

  function syncCurrentTeamFromStorage() {
    currentTeamId.value = getStoredCurrentTeamId()
  }

  onMounted(() => {
    if (typeof window !== 'undefined') {
      window.addEventListener(CURRENT_TEAM_CHANGED_EVENT, syncCurrentTeamFromStorage)
    }
  })

  onBeforeUnmount(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(CURRENT_TEAM_CHANGED_EVENT, syncCurrentTeamFromStorage)
    }
  })

  return {
    currentTeamId,
    currentTeam: computed(() => teamOptions.value.find(team => team.teamId === currentTeamId.value) || null),
    teamOptions,
    teamLoading,
    hasMultipleTeams: computed(() => teamOptions.value.length > 1),
    ensureTeamScopeReady,
    updateCurrentTeam,
  }
}