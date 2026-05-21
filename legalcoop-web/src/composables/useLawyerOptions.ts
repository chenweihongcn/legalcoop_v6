import { ref } from 'vue'
import { userApi, type UserListItem } from '../api/users'

export function useLawyerOptions() {
  const lawyerOptions = ref<UserListItem[]>([])
  const lawyerOptionsLoading = ref(false)
  const lawyerOptionsError = ref('')

  async function fetchLawyerOptions(force = false) {
    if (lawyerOptionsLoading.value || (!force && lawyerOptions.value.length > 0)) {
      return lawyerOptions.value
    }

    lawyerOptionsLoading.value = true
    lawyerOptionsError.value = ''
    try {
      const response = await userApi.listUsers({ pageSize: 500 })
      const items = response?.items ?? (Array.isArray(response) ? response : [])
      lawyerOptions.value = Array.isArray(items) ? items : []
      return lawyerOptions.value
    } catch (e: any) {
      lawyerOptionsError.value = e?.response?.data?.message || e?.message || '律师列表加载失败'
      return lawyerOptions.value
    } finally {
      lawyerOptionsLoading.value = false
    }
  }

  return {
    lawyerOptions,
    lawyerOptionsLoading,
    lawyerOptionsError,
    fetchLawyerOptions,
  }
}