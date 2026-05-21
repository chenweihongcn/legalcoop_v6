<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import apiClient from '../api/client'
import '../styles/workbench-ledger.css'
import BusinessBackButton from '../components/common/BusinessBackButton.vue'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import type { ApiResponse } from '../types/graph'

interface CourtProfile {
  courtId: string; name: string; level?: string; province?: string
  city?: string; district?: string; status: string
  stats: { totalRecords: number; caseCount: number; judgeCount: number; firstContact?: string; lastContact?: string }
  judges: { judgeId: string; name: string; title?: string; division?: string; tags?: string[] }[]
}

const LEVEL_MAP: Record<string, string> = {
  SUPREME: '最高人民法院', HIGH: '高级人民法院', INTERMEDIATE: '中级人民法院', BASIC: '基层人民法院', SPECIAL: '专门法院'
}

const route = useRoute()
const router = useRouter()
const courtId = route.params.courtId as string
const loading = ref(true)
const profile = ref<CourtProfile | null>(null)
const error = ref('')

const courtLevelLabel = computed(() => {
  if (!profile.value?.level) return '未标注级别'
  return LEVEL_MAP[profile.value.level] || profile.value.level
})

const courtLocation = computed(() => {
  if (!profile.value) return ''
  return [profile.value.province, profile.value.city, profile.value.district].filter(Boolean).join(' · ')
})

const courtStatusLabel = computed(() => {
  const status = String(profile.value?.status || '').trim().toUpperCase()
  if (status === 'ACTIVE') return '正常'
  if (status === 'INACTIVE') return '停用'
  return status || '未标注'
})

const courtProfileMetrics = computed(() => {
  if (!profile.value) return []
  return [
    {
      key: 'records',
      label: '协作记录',
      value: String(profile.value.stats.totalRecords),
      note: '当前法院画像累计协作记录数',
    },
    {
      key: 'cases',
      label: '关联案件',
      value: String(profile.value.stats.caseCount),
      note: '与该法院相关的案件数量',
    },
    {
      key: 'judges',
      label: '法官数',
      value: String(profile.value.stats.judgeCount),
      note: profile.value.judges.length ? `已收录 ${profile.value.judges.length} 位法官` : '当前未收录法官名册',
      tone: profile.value.judges.length > 0 ? 'success' as const : undefined,
    },
    {
      key: 'firstContact',
      label: '首次联络',
      value: formatDate(profile.value.stats.firstContact),
      note: '首次建立协作记录的日期',
    },
    {
      key: 'lastContact',
      label: '最近联络',
      value: formatDate(profile.value.stats.lastContact),
      note: '最近一次协作记录日期',
    },
  ]
})

async function loadProfile() {
  loading.value = true; error.value = ''
  try {
    const res = await apiClient.get<ApiResponse<CourtProfile>>(`/api/tenant/court-profiles/${courtId}`)
    profile.value = res.data.data
  } catch (e: any) { error.value = e?.response?.data?.message || '加载失败' }
  finally { loading.value = false }
}

function goJudge(judgeId: string) { router.push({ name: 'judge-profile', params: { judgeId } }) }
function formatDate(v?: string) { return v ? new Date(v).toLocaleDateString() : '-' }

onMounted(loadProfile)
</script>

<template>
  <div class="court-profile-page theme-ops-density theme-workbench-ledger">
    <header class="court-header wb-print-surface">
      <div class="header-left">
        <BusinessBackButton />
        <div class="header-copy">
          <h1>{{ profile?.name || '法院画像' }}</h1>
          <p>{{ profile ? '查看该法院的协作记录、关联案件和法官名册' : '查看法院画像、协作记录和法官名册' }}</p>
        </div>
      </div>
      <div v-if="profile" class="header-right">
        <span class="level-badge">{{ courtLevelLabel }}</span>
        <span v-if="courtLocation" class="location-badge">📍 {{ courtLocation }}</span>
        <span class="status-badge">{{ courtStatusLabel }}</span>
        <WorkbenchActionButton variant="secondary" size="sm" :disabled="loading" @click="loadProfile">刷新画像</WorkbenchActionButton>
      </div>
    </header>

    <div v-if="loading" class="loading-hint">加载中...</div>
    <div v-else-if="error" class="error-hint wb-print-surface">{{ error }}</div>

    <template v-else-if="profile">
      <div class="profile-header wb-print-surface">
        <div class="ph-icon">🏛️</div>
        <div class="ph-info">
          <h2>{{ profile.name }}</h2>
          <p>
            <span class="level-badge">{{ courtLevelLabel }}</span>
            <span v-if="courtLocation" class="ph-loc">📍 {{ courtLocation }}</span>
          </p>
        </div>
      </div>

      <WorkbenchDashboardStrip class="court-dashboard" :metrics="courtProfileMetrics" />

      <!-- Judge Roster -->
      <div class="section wb-print-surface">
        <div class="section-head">
          <h2>法官名册 ({{ profile.judges.length }})</h2>
        </div>
        <div class="judge-grid">
          <div v-for="j in profile.judges" :key="j.judgeId" class="judge-card" @click="goJudge(j.judgeId)">
            <div class="jc-avatar">{{ j.name[0] }}</div>
            <div class="jc-body">
              <div class="jc-name">{{ j.name }}</div>
              <div class="jc-meta">
                <span>{{ j.title || '法官' }}</span>
                <span v-if="j.division">· {{ j.division }}</span>
              </div>
              <div class="jc-tags" v-if="j.tags?.length">
                <span v-for="t in j.tags" :key="t" class="tag">{{ t }}</span>
              </div>
            </div>
            <span class="arrow">→</span>
          </div>
        </div>
        <div v-if="!profile.judges.length" class="empty-sm">该法院暂无已记录的法官</div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.court-profile-page {
  --cp-surface: var(--wb-surface, #f9fafb);
  --cp-surface-card: var(--wb-content-surface, #ffffff);
  --cp-surface-high: var(--wb-head-bg, #f2f4f7);
  --cp-border: var(--wb-border, #e4e7ec);
  --cp-text: var(--wb-text-strong, #101828);
  --cp-text-muted: var(--wb-text-muted, #667085);
  --cp-primary: var(--wb-primary, #0f4c81);
  --cp-primary-soft: var(--wb-primary-soft, rgba(15, 76, 129, 0.08));
  --cp-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04));
  font-family: 'PingFang SC', 'Manrope', sans-serif;
  max-width: 960px;
  background: var(--cp-surface);
}

.court-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
  padding: 18px 20px;
  border: 1px solid var(--cp-border);
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(249,250,251,.98));
  box-shadow: var(--cp-shadow);
}

.header-left {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.header-copy h1 {
  font-size: 22px;
  font-weight: 700;
  margin: 0 0 4px;
  color: var(--cp-text);
}

.header-copy p {
  margin: 0;
  font-size: 13px;
  color: var(--cp-text-muted);
}

.header-right {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
}

.loading-hint, .error-hint { text-align: center; padding: 40px; color: var(--cp-text-muted); }
.error-hint { border: 1px solid rgba(197, 29, 19, 0.14); border-radius: 8px; background: #fff1f0; color: #c51d13; }

.profile-header { display: flex; gap: 16px; align-items: center; background: var(--cp-surface-card); border: 1px solid var(--cp-border); border-radius: 8px; padding: 24px; margin-bottom: 16px; box-shadow: var(--cp-shadow); }
.ph-icon { font-size: 44px; }
.ph-info h2 { font-size: 22px; font-weight: 700; margin: 0 0 6px; color: var(--cp-text); }
.ph-info p { margin: 0; font-size: 13px; color: var(--cp-text-muted); display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.level-badge { background: var(--cp-primary-soft); color: var(--cp-primary); padding: 2px 10px; border-radius: 6px; font-size: 12px; font-weight: 600; }
.location-badge,
.status-badge {
  padding: 2px 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--cp-border);
  background: var(--cp-surface-card);
  color: var(--cp-text-muted);
}

.court-dashboard { margin-bottom: 16px; }

.section { background: var(--cp-surface-card); border: 1px solid var(--cp-border); border-radius: 8px; padding: 20px; box-shadow: var(--cp-shadow); }
.section-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.section h2 { font-size: 16px; font-weight: 700; margin: 0 0 16px; }

.judge-grid { display: grid; gap: 10px; }
.judge-card { display: flex; align-items: center; gap: 12px; padding: 14px; border: 1px solid var(--cp-border); border-radius: 8px; cursor: pointer; transition: all .2s; background: var(--cp-surface-card); }
.judge-card:hover { border-color: rgba(15, 76, 129, 0.18); background: var(--cp-primary-soft); }
.jc-avatar { width: 40px; height: 40px; border-radius: 50%; background: var(--wb-primary-gradient, linear-gradient(135deg, #0f4c81 0%, #1b5f99 100%)); display: flex; align-items: center; justify-content: center; color: white; font-size: 16px; font-weight: 700; flex-shrink: 0; }
.jc-body { flex: 1; }
.jc-name { font-weight: 700; font-size: 14px; color: var(--cp-text); }
.jc-meta { font-size: 12px; color: var(--cp-text-muted); margin-top: 2px; }
.jc-tags { display: flex; gap: 4px; margin-top: 4px; }
.tag { font-size: 10px; padding: 1px 6px; border-radius: 8px; background: var(--cp-primary-soft); color: var(--cp-primary); }
.arrow { color: var(--cp-text-muted); font-size: 16px; }

.empty-sm { text-align: center; color: var(--cp-text-muted); padding: 20px; font-size: 13px; }

@media (max-width: 760px) {
  .court-header {
    flex-direction: column;
  }

  .header-left {
    flex-direction: column;
    align-items: flex-start;
  }

  .header-right {
    justify-content: flex-start;
  }

  .profile-header {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
