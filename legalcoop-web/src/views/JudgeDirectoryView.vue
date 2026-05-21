<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import apiClient from '../api/client'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import type { ApiResponse } from '../types/graph'

interface Judge {
  judgeId: string; name: string; courtId?: string; courtName?: string
  division?: string; title?: string; phone?: string
  tags?: string[]; note?: string; status: string; createdAt?: string
}
interface Court {
  courtId: string; name: string; level?: string; province?: string
  city?: string; district?: string; status: string
}

const router = useRouter()
const loading = ref(false)
const judges = ref<Judge[]>([])
const courts = ref<Court[]>([])
const keyword = ref('')
const filterCourt = ref('')
const showAddJudge = ref(false)
const showAddCourt = ref(false)
const saving = ref(false)
const toast = ref('')

// Form
const judgeForm = ref({ name: '', courtId: '', courtName: '', division: '', title: '', phone: '', note: '' })
const courtForm = ref({ name: '', level: 'BASIC', province: '', city: '', district: '' })

const filteredJudges = computed(() => {
  let list = judges.value
  const kw = keyword.value.toLowerCase()
  if (kw) list = list.filter(j => j.name.toLowerCase().includes(kw) || (j.courtName || '').toLowerCase().includes(kw))
  if (filterCourt.value) list = list.filter(j => j.courtId === filterCourt.value)
  return list
})

const stats = computed(() => ({
  total: judges.value.length,
  active: judges.value.filter(j => j.status === 'ACTIVE').length,
  courts: courts.value.length,
}))

const hasActiveFilters = computed(() => Boolean(keyword.value.trim() || filterCourt.value))

const currentCourtLabel = computed(() => {
  if (!filterCourt.value) return ''
  return courts.value.find((court) => court.courtId === filterCourt.value)?.name || ''
})

const filterSummary = computed(() => {
  const parts: string[] = []
  if (keyword.value.trim()) parts.push(`关键词：${keyword.value.trim()}`)
  if (currentCourtLabel.value) parts.push(`法院：${currentCourtLabel.value}`)
  return parts.length ? parts.join(' · ') : '当前显示完整法院与法官目录'
})

const judgeDirectoryMetrics = computed(() => ([
  {
    key: 'total',
    label: '法官总数',
    value: String(stats.value.total),
    note: hasActiveFilters.value ? `${filterSummary.value}，点击恢复完整目录` : '目录内全部法官档案',
    clickable: hasActiveFilters.value,
    active: !hasActiveFilters.value,
  },
  {
    key: 'active',
    label: '在职',
    value: String(stats.value.active),
    note: '当前目录中状态为在职的法官数量',
    tone: stats.value.active > 0 ? 'success' : undefined,
  },
  {
    key: 'courts',
    label: '法院',
    value: String(stats.value.courts),
    note: '已纳入目录的法院数量',
  },
  {
    key: 'current',
    label: '当前结果',
    value: String(filteredJudges.value.length),
    note: hasActiveFilters.value ? filterSummary.value : '当前筛选结果中的法官数量',
    tone: hasActiveFilters.value ? 'info' : undefined,
  },
]))

async function loadData() {
  loading.value = true
  try {
    const [jRes, cRes] = await Promise.all([
      apiClient.get<ApiResponse<Judge[]>>('/api/tenant/judge-directory'),
      apiClient.get<ApiResponse<Court[]>>('/api/tenant/court-directory'),
    ])
    judges.value = jRes.data.data || []
    courts.value = cRes.data.data || []
  } catch { /* silent */ } finally { loading.value = false }
}

async function addJudge() {
  if (!judgeForm.value.name.trim()) return
  saving.value = true
  try {
    // Auto-fill courtName from selected court
    if (judgeForm.value.courtId) {
      const c = courts.value.find(c => c.courtId === judgeForm.value.courtId)
      if (c) judgeForm.value.courtName = c.name
    }
    await apiClient.post('/api/tenant/judge-directory', judgeForm.value)
    showAddJudge.value = false
    judgeForm.value = { name: '', courtId: '', courtName: '', division: '', title: '', phone: '', note: '' }
    await loadData()
    showToast('法官已添加')
  } catch (e: any) { showToast(e?.response?.data?.message || '添加失败') }
  finally { saving.value = false }
}

async function addCourt() {
  if (!courtForm.value.name.trim()) return
  saving.value = true
  try {
    await apiClient.post('/api/tenant/court-directory', courtForm.value)
    showAddCourt.value = false
    courtForm.value = { name: '', level: 'BASIC', province: '', city: '', district: '' }
    await loadData()
    showToast('法院已添加')
  } catch (e: any) { showToast(e?.response?.data?.message || '添加失败') }
  finally { saving.value = false }
}

function showToast(msg: string) { toast.value = msg; setTimeout(() => toast.value = '', 3000) }

function goProfile(j: Judge) { router.push({ name: 'judge-profile', params: { judgeId: j.judgeId } }) }
function goCourtProfile(courtId: string) { router.push({ name: 'court-profile', params: { courtId } }) }

function resetFilters() {
  keyword.value = ''
  filterCourt.value = ''
}

function handleMetricClick(key: string) {
  if (key === 'total' && hasActiveFilters.value) {
    resetFilters()
  }
}

onMounted(loadData)
</script>

<template>
  <div class="judge-dir-page theme-ops-density theme-workbench-ledger">
    <!-- Toast -->
    <Transition name="toast"><div v-if="toast" class="toast">{{ toast }}</div></Transition>

    <!-- Header -->
    <header class="page-head wb-print-surface">
      <div>
        <h1>法院与法官</h1>
        <p>团队协作法官目录 — 画像标签 · 偏好记录 · 评分体系</p>
      </div>
      <div class="head-actions">
        <WorkbenchActionButton variant="secondary" size="sm" @click="showAddCourt = true">新增法院</WorkbenchActionButton>
        <WorkbenchActionButton size="sm" @click="showAddJudge = true">新增法官</WorkbenchActionButton>
      </div>
    </header>

    <WorkbenchDashboardStrip
      class="judge-dashboard"
      :metrics="judgeDirectoryMetrics"
      @metric-click="handleMetricClick"
    />

    <!-- Filters -->
    <div class="filter-bar wb-print-surface">
      <input v-model="keyword" class="search-input" placeholder="搜索法官姓名 / 法院名称" />
      <select v-model="filterCourt" class="filter-select">
        <option value="">全部法院</option>
        <option v-for="c in courts" :key="c.courtId" :value="c.courtId">{{ c.name }}</option>
      </select>
      <div class="filter-actions">
        <WorkbenchActionButton v-if="hasActiveFilters" variant="ghost" size="sm" @click="resetFilters">清空筛选</WorkbenchActionButton>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-hint">加载中...</div>

    <!-- Judge Cards -->
    <div v-else class="judge-grid">
      <div v-for="j in filteredJudges" :key="j.judgeId" class="judge-card wb-print-surface" @click="goProfile(j)">
        <div class="jc-head">
          <span class="jc-name">{{ j.name }}</span>
          <span class="jc-title">{{ j.title || '法官' }}</span>
        </div>
        <div class="jc-court" v-if="j.courtName">
          <span class="court-link" @click.stop="goCourtProfile(j.courtId!)">🏛️ {{ j.courtName }}</span>
          <span v-if="j.division" class="jc-division">/ {{ j.division }}</span>
        </div>
        <div class="jc-tags" v-if="j.tags?.length">
          <span v-for="t in j.tags" :key="t" class="tag">{{ t }}</span>
        </div>
        <div class="jc-meta">
          <span v-if="j.phone">📞 {{ j.phone }}</span>
          <span class="jc-status" :class="j.status.toLowerCase()">{{ j.status === 'ACTIVE' ? '在职' : j.status === 'RETIRED' ? '退休' : '未知' }}</span>
        </div>
      </div>
      <div v-if="!filteredJudges.length && !loading" class="empty-hint">暂无法官记录，点击右上角添加</div>
    </div>

    <!-- Add Judge Modal -->
    <teleport to="body">
      <div v-if="showAddJudge" class="modal-mask" @click.self="showAddJudge = false">
        <div class="modal-card wb-print-surface">
          <div class="modal-head"><h3>新增法官</h3><button class="icon-btn" @click="showAddJudge = false">✕</button></div>
          <div class="form-grid">
            <label><span>姓名 *</span><input v-model.trim="judgeForm.name" placeholder="法官姓名" /></label>
            <label><span>所属法院</span>
              <select v-model="judgeForm.courtId">
                <option value="">请选择</option>
                <option v-for="c in courts" :key="c.courtId" :value="c.courtId">{{ c.name }}</option>
              </select>
            </label>
            <label><span>庭室</span><input v-model.trim="judgeForm.division" placeholder="如：执行局" /></label>
            <label><span>职务</span><input v-model.trim="judgeForm.title" placeholder="如：审判员、执行法官" /></label>
            <label><span>联系电话</span><input v-model.trim="judgeForm.phone" placeholder="手机或座机" /></label>
            <label class="full"><span>备注</span><textarea v-model.trim="judgeForm.note" rows="2" placeholder="其他信息"></textarea></label>
          </div>
          <div class="modal-actions">
            <WorkbenchActionButton variant="secondary" @click="showAddJudge = false">取消</WorkbenchActionButton>
            <WorkbenchActionButton :disabled="saving" @click="addJudge">保存</WorkbenchActionButton>
          </div>
        </div>
      </div>
    </teleport>

    <!-- Add Court Modal -->
    <teleport to="body">
      <div v-if="showAddCourt" class="modal-mask" @click.self="showAddCourt = false">
        <div class="modal-card wb-print-surface">
          <div class="modal-head"><h3>新增法院</h3><button class="icon-btn" @click="showAddCourt = false">✕</button></div>
          <div class="form-grid">
            <label><span>法院名称 *</span><input v-model.trim="courtForm.name" placeholder="如：杭州市中级人民法院" /></label>
            <label><span>级别</span>
              <select v-model="courtForm.level">
                <option value="SUPREME">最高人民法院</option>
                <option value="HIGH">高级人民法院</option>
                <option value="INTERMEDIATE">中级人民法院</option>
                <option value="BASIC">基层人民法院</option>
                <option value="SPECIAL">专门法院</option>
              </select>
            </label>
            <label><span>省份</span><input v-model.trim="courtForm.province" placeholder="如：浙江" /></label>
            <label><span>城市</span><input v-model.trim="courtForm.city" placeholder="如：杭州" /></label>
          </div>
          <div class="modal-actions">
            <WorkbenchActionButton variant="secondary" @click="showAddCourt = false">取消</WorkbenchActionButton>
            <WorkbenchActionButton :disabled="saving" @click="addCourt">保存</WorkbenchActionButton>
          </div>
        </div>
      </div>
    </teleport>
  </div>
</template>

<style scoped>
.judge-dir-page {
  --jd-surface: var(--wb-surface, #f9fafb);
  --jd-surface-card: var(--wb-content-surface, #ffffff);
  --jd-surface-high: var(--wb-head-bg, #f2f4f7);
  --jd-border: var(--wb-border, #e4e7ec);
  --jd-text: var(--wb-text-strong, #101828);
  --jd-text-muted: var(--wb-text-muted, #667085);
  --jd-primary: var(--wb-primary, #0f4c81);
  --jd-primary-soft: var(--wb-primary-soft, rgba(15, 76, 129, 0.08));
  --jd-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04));
  font-family: 'PingFang SC', 'Manrope', sans-serif;
  background: var(--jd-surface);
}
.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
  padding: 18px 20px;
  border: 1px solid var(--jd-border);
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(249,250,251,.98));
  box-shadow: var(--jd-shadow);
}
.page-head h1 { font-size: 22px; font-weight: 700; margin: 0 0 4px; }
.page-head p { font-size: 13px; color: var(--jd-text-muted); margin: 0; }
.head-actions { display: flex; gap: 8px; }

.judge-dashboard { margin-bottom: 16px; }

.filter-bar { display: flex; gap: 10px; margin-bottom: 16px; padding: 14px; border: 1px solid var(--jd-border); border-radius: 8px; background: var(--jd-surface-card); box-shadow: var(--jd-shadow); }
.search-input { flex: 1; background: var(--jd-surface-card); color: var(--jd-text); border: 1px solid var(--jd-border); border-radius: 8px; padding: 8px 12px; font-size: 13px; outline: none; }
.search-input:focus { border-color: var(--jd-primary); }
.filter-select { background: var(--jd-surface-card); color: var(--jd-text); border: 1px solid var(--jd-border); border-radius: 8px; padding: 8px 12px; font-size: 13px; min-width: 180px; }
.filter-actions { margin-left: auto; display: flex; align-items: center; }

.loading-hint, .empty-hint { text-align: center; padding: 40px; color: var(--jd-text-muted); font-size: 14px; }

.judge-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px; }
.judge-card { background: var(--jd-surface-card); border: 1px solid var(--jd-border); border-radius: 8px; padding: 16px; cursor: pointer; transition: all .2s; box-shadow: var(--jd-shadow); }
.judge-card:hover { border-color: rgba(15, 76, 129, 0.18); box-shadow: 0 2px 12px rgba(15, 76, 129, 0.08); transform: translateY(-1px); }
.jc-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.jc-name { font-size: 16px; font-weight: 700; }
.jc-title { font-size: 12px; color: var(--jd-text-muted); background: var(--jd-surface-high); padding: 2px 8px; border-radius: 4px; }
.jc-court { font-size: 13px; color: var(--jd-text-muted); margin-bottom: 6px; }
.court-link { cursor: pointer; color: var(--jd-primary); }
.court-link:hover { text-decoration: underline; }
.jc-division { font-size: 12px; }
.jc-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
.tag { font-size: 11px; padding: 2px 8px; border-radius: 10px; background: var(--jd-primary-soft); color: var(--jd-primary); }
.jc-meta { display: flex; justify-content: space-between; font-size: 12px; color: var(--jd-text-muted); }
.jc-status { padding: 1px 8px; border-radius: 4px; font-size: 11px; }
.jc-status.active { background: rgba(34,197,94,0.1); color: #16a34a; }
.jc-status.retired { background: rgba(245,158,11,0.1); color: #d97706; }

/* Modal */
.modal-mask { position: fixed; inset: 0; background: rgba(0,0,0,0.4); z-index: 1000; display: flex; align-items: center; justify-content: center; }
.modal-card { background: var(--jd-surface-card); border: 1px solid var(--jd-border); border-radius: 14px; padding: 24px; width: 520px; max-width: 95vw; max-height: 90vh; overflow-y: auto; box-shadow: 0 8px 32px rgba(0,0,0,0.2); }
.modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.modal-head h3 { margin: 0; font-size: 17px; font-weight: 700; }
.icon-btn { background: none; border: none; font-size: 18px; cursor: pointer; color: var(--jd-text-muted); }
.form-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
.form-grid label { display: flex; flex-direction: column; gap: 4px; }
.form-grid label.full { grid-column: 1 / -1; }
.form-grid label span { font-size: 12px; font-weight: 600; color: var(--jd-text-muted); }
.form-grid input, .form-grid select, .form-grid textarea { background: var(--jd-surface-card); color: var(--jd-text); border: 1px solid var(--jd-border); border-radius: 6px; padding: 8px 10px; font-size: 13px; outline: none; }
.form-grid input:focus, .form-grid select:focus, .form-grid textarea:focus { border-color: var(--jd-primary); }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

.toast { position: fixed; top: 24px; left: 50%; transform: translateX(-50%); background: #1e293b; color: white; padding: 10px 24px; border-radius: 8px; font-size: 13px; z-index: 9999; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
.toast-enter-active, .toast-leave-active { transition: all .3s; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateX(-50%) translateY(-12px); }

@media (max-width: 720px) {
  .page-head { flex-direction: column; gap: 10px; }
  .filter-bar { flex-direction: column; }
  .filter-actions { margin-left: 0; }
  .head-actions { width: 100%; flex-wrap: wrap; }
  .form-grid { grid-template-columns: 1fr; }
}
</style>
