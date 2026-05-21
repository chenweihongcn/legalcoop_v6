<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import apiClient from '../api/client'
import BusinessBackButton from '../components/common/BusinessBackButton.vue'
import type { ApiResponse } from '../types/graph'

interface JudgeProfile {
  judgeId: string; name: string; courtId?: string; courtName?: string
  division?: string; title?: string; phone?: string
  tags?: string[]; note?: string; status: string
  stats: { totalRecords: number; caseCount: number; firstContact?: string; lastContact?: string; avgResponseDays?: number }
  typeDistribution: { type: string; count: number }[]
  statusDistribution: { status: string; count: number }[]
  recentRecords: { collabId: string; caseId: string; title: string; type: string; resultStatus: string; occurredAt: string }[]
  styleTags: string[]
}

const route = useRoute()
const router = useRouter()
const judgeId = route.params.judgeId as string
const loading = ref(true)
const profile = ref<JudgeProfile | null>(null)
const error = ref('')
const activeTab = ref<'timeline' | 'notes' | 'scores'>('timeline')
const editing = ref(false)
const saving = ref(false)
const editForm = ref({ note: '', phone: '', division: '', title: '' })
const toast = ref('')

async function loadProfile() {
  loading.value = true; error.value = ''
  try {
    const res = await apiClient.get<ApiResponse<JudgeProfile>>(`/api/tenant/judge-profiles/${judgeId}`)
    profile.value = res.data.data
  } catch (e: any) { error.value = e?.response?.data?.message || '加载失败' }
  finally { loading.value = false }
}

function startEdit() {
  if (!profile.value) return
  editForm.value = { note: profile.value.note || '', phone: profile.value.phone || '', division: profile.value.division || '', title: profile.value.title || '' }
  editing.value = true
}

async function saveEdit() {
  saving.value = true
  try {
    await apiClient.patch(`/api/tenant/judge-directory/${judgeId}`, editForm.value)
    editing.value = false
    await loadProfile()
    showToast('已保存')
  } catch (e: any) { showToast(e?.response?.data?.message || '保存失败') }
  finally { saving.value = false }
}

function showToast(msg: string) { toast.value = msg; setTimeout(() => toast.value = '', 3000) }
function goCase(caseId: string) { router.push(`/app/cases/${caseId}/detail?tab=workbench&workspace=workbench`) }
function goCourt(courtId: string) { router.push({ name: 'court-profile', params: { courtId } }) }

function typeLabel(t: string) {
  const map: Record<string, string> = { COURT_HEARING: '开庭', PHONE_CALL: '电话', IN_PERSON: '当面', DOCUMENT: '文书', EMAIL: '邮件', MEDIATION: '调解', EXECUTION: '执行' }
  return map[t] || t
}
function statusLabel(s: string) {
  const map: Record<string, string> = { COMPLETED: '已完结', PENDING: '待处理', FOLLOW_UP: '需跟进', CANCELLED: '已取消' }
  return map[s] || s
}
function statusColor(s: string) {
  if (s === 'COMPLETED') return '#16a34a'
  if (s === 'PENDING') return '#d97706'
  if (s === 'FOLLOW_UP') return '#ef4444'
  return '#6b7280'
}
function formatDate(v?: string) { return v ? new Date(v).toLocaleDateString() : '-' }

const totalTypeCount = computed(() => (profile.value?.typeDistribution || []).reduce((s, d) => s + Number(d.count), 0) || 1)
const totalStatusCount = computed(() => (profile.value?.statusDistribution || []).reduce((s, d) => s + Number(d.count), 0) || 1)

// ── Star Rating & Custom Tags ──
const userRating = computed(() => {
  const tags = profile.value?.tags || []
  const rTag = tags.find(t => t.startsWith('⭐'))
  return rTag ? parseInt(rTag.replace('⭐', '')) || 0 : 0
})
const customTags = computed(() => (profile.value?.tags || []).filter(t => !t.startsWith('⭐')))
const newTag = ref('')

async function setRating(stars: number) {
  if (!profile.value) return
  const existingTags = (profile.value.tags || []).filter(t => !t.startsWith('⭐'))
  const newTags = stars > 0 ? [`⭐${stars}`, ...existingTags] : existingTags
  saving.value = true
  try {
    await apiClient.patch(`/api/tenant/judge-directory/${judgeId}`, { tags: newTags })
    await loadProfile()
    showToast(`评分已更新: ${stars > 0 ? '⭐'.repeat(stars) : '已清除'}`)
  } catch (e: any) { showToast(e?.response?.data?.message || '保存失败') }
  finally { saving.value = false }
}

async function addCustomTag() {
  const tag = newTag.value.trim()
  if (!tag || !profile.value) return
  const existingTags = profile.value.tags || []
  if (existingTags.includes(tag)) return showToast('标签已存在')
  saving.value = true
  try {
    await apiClient.patch(`/api/tenant/judge-directory/${judgeId}`, { tags: [...existingTags, tag] })
    newTag.value = ''
    await loadProfile()
    showToast('标签已添加')
  } catch (e: any) { showToast(e?.response?.data?.message || '保存失败') }
  finally { saving.value = false }
}

async function removeCustomTag(tag: string) {
  if (!profile.value) return
  const newTags = (profile.value.tags || []).filter(t => t !== tag)
  saving.value = true
  try {
    await apiClient.patch(`/api/tenant/judge-directory/${judgeId}`, { tags: newTags })
    await loadProfile()
    showToast('标签已移除')
  } catch (e: any) { showToast(e?.response?.data?.message || '保存失败') }
  finally { saving.value = false }
}

onMounted(loadProfile)
</script>

<template>
  <div class="judge-profile-page">
    <Transition name="toast"><div v-if="toast" class="toast">{{ toast }}</div></Transition>

    <BusinessBackButton class="btn-back" />

    <div v-if="loading" class="loading-hint">加载中...</div>
    <div v-else-if="error" class="error-hint">{{ error }}</div>

    <template v-else-if="profile">
      <!-- Header Card -->
      <div class="profile-header">
        <div class="ph-left">
          <div class="ph-avatar">{{ profile.name[0] }}</div>
          <div class="ph-info">
            <h1>{{ profile.name }} <span class="ph-title">{{ profile.title || '法官' }}</span></h1>
            <p v-if="profile.courtName">
              <span class="court-link" @click="goCourt(profile.courtId!)">🏛️ {{ profile.courtName }}</span>
              <span v-if="profile.division"> / {{ profile.division }}</span>
            </p>
            <p v-if="profile.phone" class="ph-phone">📞 {{ profile.phone }}</p>
          </div>
        </div>
        <div class="ph-right">
          <div class="style-tags">
            <span v-for="t in profile.styleTags" :key="t" class="style-tag">{{ t }}</span>
            <span v-for="t in (profile.tags || [])" :key="t" class="custom-tag">{{ t }}</span>
          </div>
          <button class="btn btn-sm" @click="startEdit">✏️ 编辑</button>
        </div>
      </div>

      <!-- Stats Bar -->
      <div class="stat-row">
        <div class="stat-box"><div class="sb-num">{{ profile.stats.totalRecords }}</div><div class="sb-label">协作记录</div></div>
        <div class="stat-box"><div class="sb-num">{{ profile.stats.caseCount }}</div><div class="sb-label">关联案件</div></div>
        <div class="stat-box"><div class="sb-num">{{ profile.stats.avgResponseDays ?? '-' }}</div><div class="sb-label">平均响应(天)</div></div>
        <div class="stat-box"><div class="sb-num">{{ formatDate(profile.stats.firstContact) }}</div><div class="sb-label">首次联络</div></div>
        <div class="stat-box"><div class="sb-num">{{ formatDate(profile.stats.lastContact) }}</div><div class="sb-label">最近联络</div></div>
      </div>

      <!-- Distribution Charts (CSS bars) -->
      <div class="dist-row">
        <div class="dist-card">
          <h3>协作类型分布</h3>
          <div v-for="d in profile.typeDistribution" :key="d.type" class="bar-item">
            <span class="bar-label">{{ typeLabel(d.type) }}</span>
            <div class="bar-track"><div class="bar-fill" :style="{ width: (d.count / totalTypeCount * 100) + '%' }"></div></div>
            <span class="bar-count">{{ d.count }}</span>
          </div>
          <div v-if="!profile.typeDistribution.length" class="empty-sm">暂无数据</div>
        </div>
        <div class="dist-card">
          <h3>结果状态分布</h3>
          <div v-for="d in profile.statusDistribution" :key="d.status" class="bar-item">
            <span class="bar-label">{{ statusLabel(d.status) }}</span>
            <div class="bar-track"><div class="bar-fill status-fill" :style="{ width: (d.count / totalStatusCount * 100) + '%', background: statusColor(d.status) }"></div></div>
            <span class="bar-count">{{ d.count }}</span>
          </div>
          <div v-if="!profile.statusDistribution.length" class="empty-sm">暂无数据</div>
        </div>
      </div>

      <!-- Tabs -->
      <div class="tab-bar">
        <button :class="{ active: activeTab === 'timeline' }" @click="activeTab = 'timeline'">📋 协作时间线</button>
        <button :class="{ active: activeTab === 'notes' }" @click="activeTab = 'notes'">📝 偏好备忘</button>
        <button :class="{ active: activeTab === 'scores' }" @click="activeTab = 'scores'">🏷️ 评分标签</button>
      </div>

      <!-- Tab: Timeline -->
      <div v-if="activeTab === 'timeline'" class="tab-content">
        <div v-for="r in profile.recentRecords" :key="r.collabId" class="timeline-item">
          <div class="ti-dot" :style="{ background: statusColor(r.resultStatus) }"></div>
          <div class="ti-body">
            <div class="ti-head">
              <span class="ti-title">{{ r.title || '(无标题)' }}</span>
              <span class="ti-type">{{ typeLabel(r.type) }}</span>
            </div>
            <div class="ti-meta">
              <span :style="{ color: statusColor(r.resultStatus) }">{{ statusLabel(r.resultStatus) }}</span>
              <span>{{ formatDate(r.occurredAt) }}</span>
              <span class="case-link" @click="goCase(r.caseId)">前往案件 →</span>
            </div>
          </div>
        </div>
        <div v-if="!profile.recentRecords.length" class="empty-sm">暂无协作记录</div>
      </div>

      <!-- Tab: Notes -->
      <div v-if="activeTab === 'notes'" class="tab-content">
        <div class="note-card">
          <h4>法官备忘</h4>
          <p>{{ profile.note || '暂无备忘信息，点击右上角编辑按钮添加' }}</p>
        </div>
      </div>

      <!-- Tab: Scores -->
      <div v-if="activeTab === 'scores'" class="tab-content">
        <!-- Star Rating -->
        <div class="rating-section">
          <h3>律师评分</h3>
          <div class="star-row">
            <span v-for="s in 5" :key="s" class="star" :class="{ filled: s <= userRating }" @click="setRating(s === userRating ? 0 : s)">★</span>
            <span class="rating-text" v-if="userRating">{{ userRating }} / 5</span>
            <span class="rating-text" v-else>点击评分</span>
          </div>
        </div>

        <!-- Auto Tags -->
        <div class="tag-section" v-if="profile.styleTags.length">
          <h3>系统自动标签</h3>
          <div class="tag-list">
            <span v-for="t in profile.styleTags" :key="t" class="big-tag auto-tag">{{ t }}</span>
          </div>
        </div>

        <!-- Custom Tags -->
        <div class="tag-section">
          <h3>自定义标签</h3>
          <div class="tag-list">
            <span v-for="t in customTags" :key="t" class="big-tag custom-tag">
              {{ t }}
              <button class="tag-remove" @click="removeCustomTag(t)">✕</button>
            </span>
            <div v-if="!customTags.length" class="empty-inline">暂无自定义标签</div>
          </div>
          <div class="tag-add-row">
            <input v-model.trim="newTag" placeholder="输入新标签..." class="tag-input" @keyup.enter="addCustomTag" />
            <button class="btn btn-sm btn-primary" :disabled="!newTag.trim() || saving" @click="addCustomTag">添加</button>
          </div>
        </div>
      </div>
    </template>

    <!-- Edit Modal -->
    <teleport to="body">
      <div v-if="editing" class="modal-mask" @click.self="editing = false">
        <div class="modal-card">
          <div class="modal-head"><h3>编辑法官信息</h3><button class="icon-btn" @click="editing = false">✕</button></div>
          <div class="form-grid">
            <label><span>职务</span><input v-model.trim="editForm.title" /></label>
            <label><span>庭室</span><input v-model.trim="editForm.division" /></label>
            <label><span>电话</span><input v-model.trim="editForm.phone" /></label>
            <label class="full"><span>备忘</span><textarea v-model.trim="editForm.note" rows="3"></textarea></label>
          </div>
          <div class="modal-actions">
            <button class="btn" @click="editing = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="saveEdit">保存</button>
          </div>
        </div>
      </div>
    </teleport>
  </div>
</template>

<style scoped>
.judge-profile-page { font-family: 'Inter', 'PingFang SC', sans-serif; max-width: 960px; }
.btn-back { background: none; border: none; color: var(--color-primary); font-size: 13px; cursor: pointer; padding: 4px 0; margin-bottom: 12px; }
.btn-back:hover { text-decoration: underline; }

.loading-hint, .error-hint { text-align: center; padding: 40px; color: var(--color-text-secondary); }

/* Header */
.profile-header { display: flex; justify-content: space-between; align-items: flex-start; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 14px; padding: 24px; margin-bottom: 16px; }
.ph-left { display: flex; gap: 16px; align-items: center; }
.ph-avatar { width: 56px; height: 56px; border-radius: 50%; background: linear-gradient(135deg, #6366f1, #818cf8); display: flex; align-items: center; justify-content: center; color: white; font-size: 22px; font-weight: 700; flex-shrink: 0; }
.ph-info h1 { font-size: 20px; font-weight: 700; margin: 0 0 4px; }
.ph-title { font-size: 13px; font-weight: 400; color: var(--color-text-secondary); background: var(--color-bg); padding: 2px 8px; border-radius: 4px; margin-left: 8px; }
.ph-info p { font-size: 13px; color: var(--color-text-secondary); margin: 2px 0; }
.court-link { cursor: pointer; color: var(--color-primary); }
.court-link:hover { text-decoration: underline; }
.ph-right { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
.style-tags { display: flex; flex-wrap: wrap; gap: 4px; justify-content: flex-end; }
.style-tag { font-size: 12px; padding: 3px 10px; border-radius: 12px; background: rgba(99,102,241,0.1); color: var(--color-primary); font-weight: 600; }
.custom-tag { font-size: 12px; padding: 3px 10px; border-radius: 12px; background: var(--color-bg); color: var(--color-text-secondary); }

.btn { background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border); border-radius: 8px; padding: 8px 16px; font-size: 13px; cursor: pointer; }
.btn:hover { border-color: var(--color-primary); }
.btn-sm { padding: 4px 12px; font-size: 12px; }
.btn-primary { background: linear-gradient(135deg, #6366f1, #818cf8); color: white; border: none; font-weight: 600; }
.btn-primary:disabled { opacity: 0.5; }

/* Stats */
.stat-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-bottom: 16px; }
.stat-box { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 14px; text-align: center; }
.sb-num { font-size: 20px; font-weight: 800; }
.sb-label { font-size: 11px; color: var(--color-text-secondary); margin-top: 2px; }

/* Distribution */
.dist-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
.dist-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 16px; }
.dist-card h3 { font-size: 14px; font-weight: 700; margin: 0 0 12px; }
.bar-item { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.bar-label { font-size: 12px; width: 60px; text-align: right; flex-shrink: 0; }
.bar-track { flex: 1; height: 8px; background: var(--color-bg); border-radius: 4px; overflow: hidden; }
.bar-fill { height: 100%; background: linear-gradient(90deg, #6366f1, #818cf8); border-radius: 4px; transition: width .3s; min-width: 4px; }
.bar-count { font-size: 12px; width: 30px; font-weight: 600; }

/* Tabs */
.tab-bar { display: flex; gap: 0; border-bottom: 2px solid var(--color-border); margin-bottom: 16px; }
.tab-bar button { background: none; border: none; padding: 10px 20px; font-size: 13px; font-weight: 600; cursor: pointer; color: var(--color-text-secondary); border-bottom: 2px solid transparent; margin-bottom: -2px; }
.tab-bar button.active { color: var(--color-primary); border-bottom-color: var(--color-primary); }
.tab-content { min-height: 200px; }

/* Timeline */
.timeline-item { display: flex; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--color-border); }
.ti-dot { width: 10px; height: 10px; border-radius: 50%; margin-top: 6px; flex-shrink: 0; }
.ti-body { flex: 1; }
.ti-head { display: flex; justify-content: space-between; align-items: center; }
.ti-title { font-weight: 600; font-size: 14px; }
.ti-type { font-size: 11px; background: var(--color-bg); padding: 2px 8px; border-radius: 4px; }
.ti-meta { font-size: 12px; color: var(--color-text-secondary); display: flex; gap: 12px; margin-top: 4px; }
.case-link { color: var(--color-primary); cursor: pointer; }
.case-link:hover { text-decoration: underline; }

/* Notes */
.note-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 20px; }
.note-card h4 { margin: 0 0 8px; font-size: 14px; font-weight: 700; }
.note-card p { font-size: 13px; color: var(--color-text-secondary); white-space: pre-wrap; }

/* Scores */
.score-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
.score-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 16px; text-align: center; }
.score-emoji { font-size: 28px; display: block; margin-bottom: 6px; }
.score-text { font-size: 13px; font-weight: 600; }

.empty-sm { text-align: center; color: var(--color-text-secondary); padding: 20px; font-size: 13px; }

/* Rating */
.rating-section, .tag-section { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 16px; margin-bottom: 12px; }
.rating-section h3, .tag-section h3 { font-size: 14px; font-weight: 700; margin: 0 0 12px; }
.star-row { display: flex; align-items: center; gap: 4px; }
.star { font-size: 32px; cursor: pointer; color: var(--color-border); transition: color .15s; }
.star:hover, .star.filled { color: #f59e0b; }
.rating-text { font-size: 13px; color: var(--color-text-secondary); margin-left: 12px; }
.tag-list { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.big-tag { font-size: 13px; padding: 5px 14px; border-radius: 12px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; }
.auto-tag { background: rgba(99,102,241,0.1); color: var(--color-primary); }
.custom-tag { background: var(--color-bg); color: var(--color-text); }
.tag-remove { background: none; border: none; font-size: 12px; cursor: pointer; color: var(--color-text-secondary); padding: 0; line-height: 1; }
.tag-remove:hover { color: #ef4444; }
.empty-inline { font-size: 12px; color: var(--color-text-secondary); }
.tag-add-row { display: flex; gap: 8px; }
.tag-input { flex: 1; background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border); border-radius: 6px; padding: 6px 10px; font-size: 13px; outline: none; }
.tag-input:focus { border-color: var(--color-primary); }

/* Modal */
.modal-mask { position: fixed; inset: 0; background: rgba(0,0,0,0.4); z-index: 1000; display: flex; align-items: center; justify-content: center; }
.modal-card { background: var(--color-surface); border-radius: 14px; padding: 24px; width: 460px; max-width: 95vw; box-shadow: 0 8px 32px rgba(0,0,0,0.2); }
.modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.modal-head h3 { margin: 0; font-size: 17px; }
.icon-btn { background: none; border: none; font-size: 18px; cursor: pointer; color: var(--color-text-secondary); }
.form-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
.form-grid label { display: flex; flex-direction: column; gap: 4px; }
.form-grid label.full { grid-column: 1 / -1; }
.form-grid label span { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); }
.form-grid input, .form-grid textarea { background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border); border-radius: 6px; padding: 8px 10px; font-size: 13px; outline: none; }
.form-grid input:focus, .form-grid textarea:focus { border-color: var(--color-primary); }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

.toast { position: fixed; top: 24px; left: 50%; transform: translateX(-50%); background: #1e293b; color: white; padding: 10px 24px; border-radius: 8px; font-size: 13px; z-index: 9999; }
.toast-enter-active, .toast-leave-active { transition: all .3s; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateX(-50%) translateY(-12px); }
</style>
