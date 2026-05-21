<script setup lang="ts">
/**
 * SubjectProfileView — 团队级主体主档管理
 *
 * 五层结构：
 * Layer 1: 顶部头部 + 搜索 + 筛选
 * Layer 2: 首屏统计
 * Layer 3: 主体列表（卡片式）
 * Layer 4: 主体详情侧面板
 * Layer 5: 沉淀/编辑面板
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { subjectApi } from '../api/subjects'
import { useCurrentTeamScope } from '../composables/useCurrentTeamScope'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import {
  SUBJECT_TYPE_LV1_LABELS,
  REPRESENTATIVE_ROLE_LABELS,
  INFO_SOURCE_LABELS,
  type SubjectProfile,
  type SubjectTypeLv1,
  type CaseSubjectRelation,
} from '../types/subjects'

const router = useRouter()
const route = useRoute()
const {
  currentTeam,
  currentTeamId,
  teamLoading,
  teamOptions,
  ensureTeamScopeReady,
  updateCurrentTeam,
} = useCurrentTeamScope()

// ── State ──
const loading = ref(false)
const error = ref('')
const subjects = ref<SubjectProfile[]>([])
const totalCount = ref(0)
const backendStats = ref({
  total: 0,
  persons: 0,
  entities: 0,
  unincorporated: 0,
  multiCase: 0,
})

// ── Filters ──
const searchKeyword = ref('')
const filterType = ref<'all' | SubjectTypeLv1>('all')
const pageNo = ref(1)
type SubjectLens = 'all' | 'client' | 'debtor'
const subjectLens = computed<SubjectLens>(() => {
  const lens = String(route.query.lens || '').trim().toLowerCase()
  if (lens === 'client' || lens === 'debtor') return lens
  return 'all'
})
const pageSize = computed(() => subjectLens.value === 'all' ? 20 : 120)
const teamScopeReady = ref(false)

// ── Detail panel ──
const selectedSubject = ref<SubjectProfile | null>(null)
const detailLoading = ref(false)
const caseRelations = ref<CaseSubjectRelation[]>([])
const showDetailPanel = ref(false)

// ── Stats ──
const stats = computed(() => {
  return backendStats.value
})

const CLIENT_ROLE_CODES = new Set(['CLIENT', 'APPLICANT_EXECUTION'])
const DEBTOR_ROLE_CODES = new Set(['RESPONDENT', 'PERSON_SUBJECT_TO_EXECUTION', 'GUARANTOR', 'SURETY', 'MORTGAGOR', 'PLEDGOR'])

function matchesSubjectLens(subject: SubjectProfile): boolean {
  if (subjectLens.value === 'all') return true
  const roles = Array.isArray(subject.caseRoles) ? subject.caseRoles : []
  if (!roles.length) return false
  if (subjectLens.value === 'client') return roles.some((role) => CLIENT_ROLE_CODES.has(String(role.role || '').toUpperCase()))
  return roles.some((role) => DEBTOR_ROLE_CODES.has(String(role.role || '').toUpperCase()))
}

const displayedSubjects = computed(() => subjects.value.filter(matchesSubjectLens))
const displayedTotalCount = computed(() => subjectLens.value === 'all' ? totalCount.value : displayedSubjects.value.length)
const showServerPagination = computed(() => subjectLens.value === 'all' && totalCount.value > pageSize.value)
const totalPages = computed(() => Math.max(1, Math.ceil(displayedTotalCount.value / pageSize.value)))

const subjectPageTitle = computed(() => {
  if (subjectLens.value === 'client') return '客户管理'
  if (subjectLens.value === 'debtor') return '债务人管理'
  return '主体管理'
})

const subjectPageHint = computed(() => {
  if (subjectLens.value === 'client') {
    return '默认以委托人为客户口径展示，避免与债务人混在同一清单中'
  }
  if (subjectLens.value === 'debtor') {
    return '聚合被执行人、担保人等相对方主体，便于集中核查风险与关联案件'
  }
  return '团队级主体管理 — 身份锚点识别 · 跨案件共享 · 来源可追踪'
})

const subjectFilterSummary = computed(() => {
  const parts: string[] = []
  if (subjectLens.value === 'client') parts.push('视图：客户')
  else if (subjectLens.value === 'debtor') parts.push('视图：债务人')
  if (currentTeam.value?.teamName) parts.push(`团队：${currentTeam.value.teamName}`)
  if (filterType.value !== 'all') parts.push(`类型：${typeLabel(filterType.value)}`)
  if (searchKeyword.value.trim()) parts.push(`检索：${searchKeyword.value.trim()}`)
  return parts.length ? parts.join(' / ') : '当前按全部主体口径展示'
})

const emptyStateTitle = computed(() => {
  if (searchKeyword.value.trim() || filterType.value !== 'all') return '当前筛选条件下未找到主体主档'
  if (subjectLens.value === 'client') return '当前团队下尚未沉淀客户主体'
  if (subjectLens.value === 'debtor') return '当前团队下尚未沉淀债务人主体'
  return '当前团队下尚未建立主体主档'
})

const emptyStateHint = computed(() => {
  if (searchKeyword.value.trim() || filterType.value !== 'all') return '请调整关键词或切回全部主体后重试'
  if (subjectLens.value === 'client') return '委托人进入案件后会自动沉淀到客户视图'
  if (subjectLens.value === 'debtor') return '被执行人、担保人等相对方进入案件后会自动沉淀到债务人视图'
  return '在新建案件或导入案件后，系统会按身份锚点自动沉淀主体主档'
})

const subjectDashboardMetrics = computed(() => [
  {
    key: 'all',
    label: '主体总数',
    value: String(stats.value.total),
    note: filterType.value === 'all' ? '当前显示全部主体口径' : '点击恢复全部主体',
    clickable: true,
    active: filterType.value === 'all',
  },
  {
    key: 'NATURAL_PERSON',
    label: '自然人',
    value: String(stats.value.persons),
    note: '点击仅看自然人主体',
    clickable: true,
    active: filterType.value === 'NATURAL_PERSON',
  },
  {
    key: 'LEGAL_PERSON',
    label: '法人',
    value: String(stats.value.entities),
    note: '点击仅看法人主体',
    clickable: true,
    active: filterType.value === 'LEGAL_PERSON',
  },
  {
    key: 'UNINCORPORATED_ORG',
    label: '非法人组织',
    value: String(stats.value.unincorporated),
    note: '点击仅看非法人组织主体',
    clickable: true,
    active: filterType.value === 'UNINCORPORATED_ORG',
  },
  {
    key: 'multiCase',
    label: '跨案件共享',
    value: String(stats.value.multiCase),
    note: stats.value.multiCase > 0 ? '涉及多个案件的共享主体' : '当前无跨案件共享主体',
    tone: stats.value.multiCase > 0 ? 'success' : undefined,
  },
  {
    key: 'current',
    label: subjectLens.value === 'all' ? '当前结果' : '当前视图',
    value: String(displayedTotalCount.value),
    note: subjectLens.value === 'all' ? `${subjectFilterSummary.value} · 第 ${pageNo.value} 页` : `${subjectFilterSummary.value} · 轻量分视图展示`,
    tone: displayedTotalCount.value > 0 ? 'info' : undefined,
  },
])

const lensOptions: Array<{ value: SubjectLens; label: string }> = [
  { value: 'all', label: '全部主体' },
  { value: 'client', label: '客户管理' },
  { value: 'debtor', label: '债务人管理' },
]

// ── Load ──
async function loadSubjects() {
  loading.value = true
  error.value = ''
  try {
    await ensureTeamScopeReady()
    teamScopeReady.value = true
    const params: Record<string, unknown> = {
      pageNo: pageNo.value,
      pageSize: pageSize.value,
    }
    if (searchKeyword.value.trim()) params.keyword = searchKeyword.value.trim()
    if (filterType.value !== 'all') params.subjectType = filterType.value
    const res = await subjectApi.search(params as any)
    subjects.value = res.items
    totalCount.value = res.total
    backendStats.value = res.stats || {
      total: res.total,
      persons: res.items.filter(s => s.subjectType === 'NATURAL_PERSON').length,
      entities: res.items.filter(s => s.subjectType === 'LEGAL_PERSON').length,
      unincorporated: res.items.filter(s => s.subjectType === 'UNINCORPORATED_ORG').length,
      multiCase: res.items.filter(s => s.caseCount > 1).length,
    }
  } catch (e: any) {
    const body = e?.response?.data || {}
    error.value = body.code === 'MISSING_TEAM_CONTEXT'
      ? '请先选择当前团队后再查看主体主档'
      : body.code === 'SUBJECT_FORBIDDEN'
        ? '当前团队无权查看该主体数据'
        : body.message || e?.message || '加载主体列表失败'
    // Mock fallback for demo
    subjects.value = []
    totalCount.value = 0
    backendStats.value = {
      total: 0,
      persons: 0,
      entities: 0,
      unincorporated: 0,
      multiCase: 0,
    }
  } finally {
    loading.value = false
  }
}

watch([searchKeyword, filterType], () => {
  pageNo.value = 1
  loadSubjects()
})

watch(subjectLens, () => {
  pageNo.value = 1
  loadSubjects()
})

watch(currentTeamId, (nextValue, previousValue) => {
  if (!teamScopeReady.value || nextValue === previousValue) return
  pageNo.value = 1
  loadSubjects()
})

function handleTeamChange(event: Event) {
  updateCurrentTeam((event.target as HTMLSelectElement).value)
}

function handleDashboardMetricClick(key: string) {
  if (key === 'all') {
    if (filterType.value !== 'all') filterType.value = 'all'
    return
  }
  if (key === 'NATURAL_PERSON' || key === 'LEGAL_PERSON' || key === 'UNINCORPORATED_ORG') {
    filterType.value = filterType.value === key ? 'all' : key
  }
}

function resetFilters() {
  if (!searchKeyword.value.trim() && filterType.value === 'all') return
  searchKeyword.value = ''
  filterType.value = 'all'
}

function setSubjectLens(lens: SubjectLens) {
  const query = { ...route.query }
  if (lens === 'all') delete query.lens
  else query.lens = lens
  router.replace({ name: 'subjects', query })
}

async function openDetail(profile: SubjectProfile) {
  router.push({ name: 'subject-profile', params: { subjectId: profile.subjectId } })
}

function closeDetail() {
  showDetailPanel.value = false
  selectedSubject.value = null
  caseRelations.value = []
}

function gotoBattleCenter(caseId: string) {
  router.push(`/app/cases/${caseId}/detail?tab=workbench&workspace=workbench`)
}

function formatDate(v?: string) {
  return v ? new Date(v).toLocaleDateString() : '-'
}

function typeLabel(t: SubjectTypeLv1) {
  return SUBJECT_TYPE_LV1_LABELS[t] || t
}

function typeIcon(t: SubjectTypeLv1) {
  if (t === 'NATURAL_PERSON') return '人'
  if (t === 'UNINCORPORATED_ORG') return '组'
  return '企'
}
function typeColor(t: SubjectTypeLv1) {
  if (t === 'NATURAL_PERSON') return '#6366f1'
  if (t === 'LEGAL_PERSON') return '#0ea5e9'
  return '#8b5cf6'
}
function anchorLevelLabel(v?: string) {
  const map: Record<string, string> = { STRONG: '强锚点', MEDIUM: '中锚点', WEAK: '弱锚点' }
  return map[v || ''] || ''
}
function anchorLevelColor(v?: string) {
  if (v === 'STRONG') return '#16a34a'
  if (v === 'MEDIUM') return '#d97706'
  return '#ef4444'
}
function bizStatusLabel(v?: string) {
  const map: Record<string, string> = { ACTIVE: '存续', REVOKED: '吊销', CANCELLED: '注销', LIQUIDATING: '清算中', UNKNOWN: '未知' }
  return map[v || ''] || ''
}
function riskLabel(v?: string) {
  const map: Record<string, string> = { HIGH: '高风险', MEDIUM: '中风险', LOW: '低风险' }
  return map[v || ''] || ''
}
function riskColor(v?: string) {
  if (v === 'HIGH') return '#ef4444'
  if (v === 'MEDIUM') return '#d97706'
  return '#16a34a'
}
function shortAnchor(s: SubjectProfile) {
  if (s.idNumberMasked) return s.idNumberMasked
  if (s.unifiedSocialCreditCode) return s.unifiedSocialCreditCode
  if (s.anchorId && s.anchorId.length > 20) return s.anchorId.slice(0, 8) + '...'
  return s.anchorId || ''
}

function repRoleLabel(t?: string) {
  return t ? (REPRESENTATIVE_ROLE_LABELS as any)[t] || t : ''
}

function displayCaseRoleLabel(cr: CaseSubjectRelation) {
  return (cr.roleLabel || cr.caseRoleNameOverride || cr.caseRoleCode || cr.roleInCase || (cr as any).roleCode || '').trim() || '-'
}

function displayProcedureRoleText(cr: CaseSubjectRelation) {
  const roleCodes = (Array.isArray(cr.procedureRoles) ? cr.procedureRoles : [])
    .map(item => String(item?.procedureRoleCode || '').trim())
    .filter(Boolean)
  if (roleCodes.length > 0) {
    return Array.from(new Set(roleCodes)).join(' / ')
  }
  return String(cr.procedureRoleCode || '').trim()
}

function prevPage() {
  if (pageNo.value > 1) { pageNo.value--; loadSubjects() }
}
function nextPage() {
  if (pageNo.value * pageSize.value < totalCount.value) { pageNo.value++; loadSubjects() }
}

onMounted(loadSubjects)
</script>

<template>
  <div class="subject-page theme-ops-density theme-workbench-ledger" :class="{ 'panel-open': showDetailPanel }">
    <!-- ═══ 主列表区 ═══ -->
    <div class="subject-main">
      <!-- Layer 1: Head -->
      <header class="head wb-print-surface">
        <div class="head-text">
          <h1>{{ subjectPageTitle }}</h1>
          <p>{{ subjectPageHint }}<span v-if="currentTeam"> · 当前团队：{{ currentTeam.teamName }}</span></p>
        </div>
        <div class="head-actions">
          <label v-if="teamOptions.length" class="team-scope-control">
            <span>当前团队</span>
            <select class="team-select" :value="currentTeamId" :disabled="teamLoading" @change="handleTeamChange">
              <option v-for="team in teamOptions" :key="team.teamId" :value="team.teamId">{{ team.teamName }}</option>
            </select>
          </label>
          <div class="lens-switch" role="tablist" aria-label="主体视图切换">
            <button
              v-for="option in lensOptions"
              :key="option.value"
              type="button"
              :class="['lens-switch__item', { 'is-active': subjectLens === option.value }]"
              @click="setSubjectLens(option.value)"
            >
              {{ option.label }}
            </button>
          </div>
          <input v-model="searchKeyword" class="search-input" placeholder="搜索姓名 / 名称 / 身份证号 / 信用代码" />
          <WorkbenchActionButton v-if="searchKeyword || filterType !== 'all'" variant="text" size="sm" @click="resetFilters">清除筛选</WorkbenchActionButton>
        </div>
      </header>

      <!-- Layer 2: Stats -->
      <WorkbenchDashboardStrip class="subject-dashboard" :metrics="subjectDashboardMetrics" @metric-click="handleDashboardMetricClick" />

      <div v-if="error" class="error-msg">{{ error }}</div>
      <div v-if="loading" class="loading-msg">加载中...</div>

      <!-- Layer 3: Subject List -->
      <section v-if="!loading" class="subject-ledger wb-print-surface">
        <div class="subject-ledger-head">
          <div>
            <h2>{{ subjectPageTitle }}清单</h2>
            <p>{{ subjectLens === 'all' ? '按身份锚点、关联案件与风险标签连续查看团队主体主档。' : '当前按轻量视图拆分展示，减少客户与债务人混查带来的理解负担。' }}</p>
          </div>
          <div class="subject-ledger-meta">
            <span>当前页 {{ displayedSubjects.length }} 条</span>
            <span>共 {{ displayedTotalCount }} 条</span>
          </div>
        </div>

        <div class="subject-list">
          <article v-for="s in displayedSubjects" :key="s.subjectId"
            :class="['subject-card', selectedSubject?.subjectId === s.subjectId ? 'active' : '']"
            @click="openDetail(s)">
            <div class="sc-left">
              <div class="sc-avatar" :style="{ background: typeColor(s.subjectType) }">
                {{ typeIcon(s.subjectType) }}
              </div>
            </div>
            <div class="sc-body">
              <div class="sc-head">
                <strong class="sc-name">{{ s.name }}</strong>
                <div class="sc-badges">
                  <span class="sc-type-badge" :style="{ background: typeColor(s.subjectType) + '14', color: typeColor(s.subjectType) }">{{ typeLabel(s.subjectType) }}</span>
                  <span v-if="anchorLevelLabel(s.identityAnchorLevel)" class="sc-anchor-badge" :style="{ color: anchorLevelColor(s.identityAnchorLevel) }">{{ anchorLevelLabel(s.identityAnchorLevel) }}</span>
                </div>
              </div>
              <div class="sc-row2">
                <span v-if="shortAnchor(s)" class="sc-anchor">锚点：{{ shortAnchor(s) }}</span>
                <span class="sc-case-count">关联案件 {{ s.caseCount }} 件</span>
                <span v-if="s.contactMobile" class="sc-contact">手机 {{ s.contactMobile }}</span>
                <span v-if="s.representativeName" class="sc-rep">{{ repRoleLabel(s.representativeRoleType) || '代表人' }}：{{ s.representativeName }}</span>
              </div>
              <div class="sc-bottom">
                <div v-if="s.caseRoles?.length" class="sc-roles">
                  <span v-for="cr in s.caseRoles.slice(0, 3)" :key="cr.caseId" class="sc-role-pill">{{ cr.roleLabel }}</span>
                  <span v-if="s.caseRoles.length > 3" class="sc-role-more">另有 {{ s.caseRoles.length - 3 }} 项</span>
                </div>
                <div class="sc-status-tags">
                  <span v-if="bizStatusLabel(s.businessStatus)" class="sc-biz-tag">{{ bizStatusLabel(s.businessStatus) }}</span>
                  <span v-if="riskLabel((s as any).riskLevel)" class="sc-risk-tag" :style="{ color: riskColor((s as any).riskLevel), background: riskColor((s as any).riskLevel) + '14' }">{{ riskLabel((s as any).riskLevel) }}</span>
                  <span v-for="tag in (s.tags || []).filter(t => !['MEDIUM','HIGH','LOW','ACTIVE','REVOKED','CANCELLED','LIQUIDATING','STRONG','WEAK'].includes(t)).slice(0, 3)" :key="tag" class="sc-tag">{{ tag }}</span>
                </div>
              </div>
            </div>
          </article>

          <div v-if="!displayedSubjects.length && !loading" class="empty-state">
            <p>{{ emptyStateTitle }}</p>
            <p class="hint">{{ emptyStateHint }}</p>
            <WorkbenchActionButton v-if="searchKeyword || filterType !== 'all'" variant="secondary" size="sm" @click="resetFilters">恢复全部主体</WorkbenchActionButton>
          </div>
        </div>

        <div v-if="showServerPagination" class="pagination">
          <WorkbenchActionButton variant="secondary" size="sm" :disabled="pageNo <= 1" @click="prevPage">上一页</WorkbenchActionButton>
          <span class="pagination-info">第 {{ pageNo }} 页 / 共 {{ totalPages }} 页</span>
          <WorkbenchActionButton variant="secondary" size="sm" :disabled="pageNo * pageSize >= totalCount" @click="nextPage">下一页</WorkbenchActionButton>
        </div>
      </section>
    </div>

    <!-- ═══ 侧面板: 主体详情 ═══ -->
    <aside v-if="showDetailPanel && selectedSubject" class="detail-panel">
      <div class="dp-header">
        <h2>{{ typeIcon(selectedSubject.subjectType) }} {{ selectedSubject.name }}</h2>
        <button class="dp-close" @click="closeDetail">✕</button>
      </div>

      <div v-if="detailLoading" class="loading-msg">加载详情中...</div>
      <template v-else>
        <!-- 身份信息 -->
        <section class="dp-section">
          <h3>身份识别</h3>
          <div class="dp-field"><label>主体类型</label><span>{{ typeLabel(selectedSubject.subjectType) }}</span></div>
          <div class="dp-field"><label>身份锚点</label><span class="mono">{{ selectedSubject.anchorId }}</span></div>
          <div v-if="selectedSubject.identityAnchorLevel" class="dp-field"><label>锚点强度</label><span>{{ selectedSubject.identityAnchorLevel === 'STRONG' ? '🟢 强' : selectedSubject.identityAnchorLevel === 'MEDIUM' ? '🟡 中' : '🔴 弱' }}</span></div>
          <div v-if="selectedSubject.dataConfidenceLevel" class="dp-field"><label>数据置信</label><span>{{ selectedSubject.dataConfidenceLevel }}</span></div>
          <template v-if="selectedSubject.subjectType === 'NATURAL_PERSON'">
            <div v-if="selectedSubject.gender" class="dp-field"><label>性别</label><span>{{ selectedSubject.gender }}</span></div>
            <div v-if="selectedSubject.birthday" class="dp-field"><label>出生日期</label><span>{{ formatDate(selectedSubject.birthday) }}</span></div>
            <div v-if="selectedSubject.nationality" class="dp-field"><label>国籍</label><span>{{ selectedSubject.nationality }}</span></div>
            <div v-if="selectedSubject.domicileAddress" class="dp-field"><label>户籍地址</label><span class="wrap">{{ selectedSubject.domicileAddress }}</span></div>
            <div v-if="selectedSubject.residenceAddress" class="dp-field"><label>经常居所</label><span class="wrap">{{ selectedSubject.residenceAddress }}</span></div>
          </template>
          <template v-else>
            <div v-if="selectedSubject.representativeName" class="dp-field"><label>{{ repRoleLabel(selectedSubject.representativeRoleType) || '代表人' }}</label><span>{{ selectedSubject.representativeName }}</span></div>
            <div v-if="selectedSubject.registeredCapital" class="dp-field"><label>注册资本</label><span>{{ selectedSubject.registeredCapital }}</span></div>
            <div v-if="selectedSubject.establishmentDate" class="dp-field"><label>成立日期</label><span>{{ formatDate(selectedSubject.establishmentDate) }}</span></div>
            <div v-if="selectedSubject.businessStatus" class="dp-field"><label>经营状态</label><span>{{ selectedSubject.businessStatus }}</span></div>
            <div v-if="selectedSubject.registrationAuthority" class="dp-field"><label>登记机关</label><span>{{ selectedSubject.registrationAuthority }}</span></div>
            <div v-if="selectedSubject.businessScope" class="dp-field"><label>经营范围</label><span class="wrap">{{ selectedSubject.businessScope }}</span></div>
          </template>
        </section>

        <!-- 联系方式（主档级扁平字段） -->
        <section v-if="selectedSubject.contactMobile || selectedSubject.contactPhone || selectedSubject.contactEmail || selectedSubject.contactWechat" class="dp-section">
          <h3>联系方式</h3>
          <div v-if="selectedSubject.contactMobile" class="dp-field"><label>📱 手机</label><span>{{ selectedSubject.contactMobile }}</span></div>
          <div v-if="selectedSubject.contactPhone" class="dp-field"><label>📞 电话</label><span>{{ selectedSubject.contactPhone }}</span></div>
          <div v-if="selectedSubject.contactEmail" class="dp-field"><label>📧 邮箱</label><span>{{ selectedSubject.contactEmail }}</span></div>
          <div v-if="selectedSubject.contactWechat" class="dp-field"><label>💬 微信</label><span>{{ selectedSubject.contactWechat }}</span></div>
          <div v-if="selectedSubject.contactAddress" class="dp-field"><label>📍 联系地址</label><span class="wrap">{{ selectedSubject.contactAddress }}</span></div>
        </section>

        <!-- 地址（legacy 扩展 JSON） -->
        <section v-if="selectedSubject.addresses?.length" class="dp-section">
          <h3>地址 ({{ selectedSubject.addresses.length }})</h3>
          <div v-for="a in selectedSubject.addresses" :key="a.value" class="dp-address">
            <span>{{ a.value }}</span>
            <em v-if="a.label">{{ a.label }}</em>
          </div>
        </section>

        <!-- 别名 -->
        <section v-if="selectedSubject.aliases?.length" class="dp-section">
          <h3>历史名称/别名</h3>
          <div class="dp-aliases">
            <span v-for="al in selectedSubject.aliases" :key="al.name" class="dp-alias">
              {{ al.name }} <em>({{ al.aliasType === 'FORMER_NAME' ? '曾用名' : al.aliasType === 'SHORT_NAME' ? '简称' : '别名' }})</em>
            </span>
          </div>
        </section>

        <!-- 标签 -->
        <section v-if="selectedSubject.tags?.length" class="dp-section">
          <h3>标签</h3>
          <div class="dp-tags">
            <span v-for="tag in selectedSubject.tags" :key="tag" class="dp-tag">{{ tag }}</span>
          </div>
        </section>

        <!-- 关联案件 -->
        <section class="dp-section">
          <h3>关联案件 ({{ selectedSubject.caseCount }})</h3>
          <div v-if="caseRelations.length" class="dp-case-list">
            <article v-for="cr in caseRelations" :key="cr.relationId" class="dp-case-card" @click="gotoBattleCenter(cr.caseId)">
              <div class="dp-case-head">
                <strong>{{ (cr as any).caseName || (cr as any).caseNo || cr.caseId }}</strong>
                <span class="dp-case-role">{{ displayCaseRoleLabel(cr) }}</span>
              </div>
              <div class="dp-case-meta">{{ (cr as any).caseNo || '案件编号缺失' }} · 案件ID：{{ cr.caseId }}</div>
              <div v-if="displayProcedureRoleText(cr) || (cr.relationTags && cr.relationTags.length)" class="dp-case-extra">
                <span v-if="displayProcedureRoleText(cr)" class="dp-chip dp-chip-procedure">程序角色：{{ displayProcedureRoleText(cr) }}</span>
                <span v-for="tag in cr.relationTags || []" :key="`${cr.relationId}-${tag}`" class="dp-chip dp-chip-tag">{{ tag }}</span>
              </div>
              <div v-if="cr.importSource" class="dp-case-source">
                带入来源：{{ INFO_SOURCE_LABELS[cr.importSource.sourceType] || cr.importSource.sourceType }}
              </div>
            </article>
          </div>
          <div v-else-if="selectedSubject.caseRoles?.length" class="dp-case-list">
            <article v-for="cr in selectedSubject.caseRoles || []" :key="cr.caseId" class="dp-case-card" @click="gotoBattleCenter(cr.caseId)">
              <div class="dp-case-head">
                <strong>{{ cr.caseName || cr.caseNo }}</strong>
                <span class="dp-case-role">{{ cr.roleLabel }}</span>
              </div>
              <div class="dp-case-meta">{{ cr.caseNo }} · {{ formatDate(cr.addedAt) }}</div>
            </article>
          </div>
          <p v-else class="empty-msg">暂无关联案件数据</p>
        </section>

        <!-- 时间戳 -->
        <section class="dp-section dp-timestamps">
          <span>创建于 {{ formatDate(selectedSubject.createdAt) }}</span>
          <span>更新于 {{ formatDate(selectedSubject.updatedAt) }}</span>
        </section>
      </template>
    </aside>
  </div>
</template>

<style scoped>
/* ─── 全局 ─── */
.subject-page { display: flex; gap: 0; padding: 0; color: var(--wb-text-body, #344054); transition: all .2s; }
.subject-page.panel-open .subject-main { flex: 1 1 0; min-width: 0; }
.subject-main { flex: 1; min-width: 0; }

/* ─── Head ─── */
.head { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; padding: 18px 20px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(249,250,251,.98)); box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.head-text h1 { margin: 0; font-size: 28px; color: var(--wb-text-strong, #101828); letter-spacing: 0.02em; }
.head-text p { margin: 6px 0 0; color: var(--wb-text-muted, #667085); font-size: 14px; }
.head-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.team-scope-control { display: flex; align-items: center; gap: 8px; color: var(--wb-text-muted, #667085); font-size: 13px; }
.team-select { border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; padding: 8px 12px; background: var(--wb-content-surface, #ffffff); min-width: 180px; height: 36px; font-size: 13px; color: var(--wb-text-body, #344054); outline: none; }
.team-select:focus { border-color: rgba(15, 76, 129, 0.4); box-shadow: 0 0 0 2px rgba(15, 76, 129, 0.08); }
.search-input { border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; padding: 8px 14px; background: var(--wb-content-surface, #ffffff); min-width: 300px; font-size: 13px; outline: none; color: var(--wb-text-body, #344054); transition: border-color .15s; }
.search-input:focus { border-color: rgba(15, 76, 129, 0.4); box-shadow: 0 0 0 2px rgba(15, 76, 129, 0.08); }
.search-input::placeholder { color: var(--wb-text-muted, #667085); }
.lens-switch { display: inline-flex; align-items: center; gap: 4px; padding: 4px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 999px; background: var(--wb-content-surface, #ffffff); }
.lens-switch__item { border: none; background: transparent; color: var(--wb-text-muted, #667085); border-radius: 999px; padding: 6px 12px; font-size: 12px; font-weight: 600; cursor: pointer; }
.lens-switch__item.is-active { background: rgba(15, 76, 129, 0.1); color: var(--wb-primary, #0f4c81); }

.subject-dashboard { margin-bottom: 16px; }

.error-msg { color: var(--wb-danger, #de350b); margin-bottom: 12px; padding: 10px 14px; background: var(--wb-danger-soft, rgba(222, 53, 11, 0.1)); border: 1px solid rgba(222, 53, 11, 0.12); border-radius: 8px; }
.loading-msg { color: var(--wb-text-muted, #667085); padding: 20px 0; text-align: center; }

.subject-ledger { border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; background: var(--wb-content-surface, #ffffff); box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); overflow: hidden; }
.subject-ledger-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 16px 18px; border-bottom: 1px solid var(--wb-border, #e4e7ec); background: var(--wb-head-bg, #f2f4f7); }
.subject-ledger-head h2 { margin: 0; font-size: 16px; color: var(--wb-text-strong, #101828); }
.subject-ledger-head p { margin: 6px 0 0; font-size: 13px; color: var(--wb-text-muted, #667085); }
.subject-ledger-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; color: var(--wb-text-muted, #667085); }

/* ─── Subject List ─── */
.subject-list { display: flex; flex-direction: column; gap: 0; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; background: var(--wb-content-surface, #ffffff); overflow: hidden; }
.subject-card { border: none; border-bottom: 1px solid var(--wb-border-soft, rgba(228, 231, 236, 0.72)); padding: 14px 16px; background: transparent; cursor: pointer; transition: background-color .16s ease; display: flex; gap: 14px; align-items: flex-start; }
.subject-card:last-child { border-bottom: none; }
.subject-card:hover { background: var(--wb-row-hover, #f9fafb); }
.subject-card.active { background: rgba(15, 76, 129, 0.06); box-shadow: inset 0 0 0 1px rgba(15, 76, 129, 0.16); }

.sc-left { flex-shrink: 0; }
.sc-avatar { width: 40px; height: 40px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 700; color: white; }
.sc-body { flex: 1; min-width: 0; }

.sc-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.sc-name { font-size: 15px; font-weight: 700; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sc-badges { display: flex; gap: 6px; flex-shrink: 0; align-items: center; }
.sc-type-badge { font-size: 11px; padding: 2px 10px; border-radius: 8px; font-weight: 600; }
.sc-anchor-badge { font-size: 11px; font-weight: 600; }

.sc-row2 { display: flex; gap: 12px; font-size: 12px; color: var(--wb-text-muted, #667085); margin-bottom: 6px; flex-wrap: wrap; }
.sc-anchor { font-family: monospace; letter-spacing: -.3px; }

.sc-bottom { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.sc-roles { display: flex; gap: 4px; flex-wrap: wrap; }
.sc-role-pill { font-size: 11px; padding: 2px 10px; background: var(--wb-primary-soft, rgba(15, 76, 129, 0.08)); color: var(--wb-primary, #0f4c81); border-radius: 10px; font-weight: 600; }
.sc-role-more { font-size: 11px; color: var(--wb-text-muted, #667085); padding: 2px 4px; }
.sc-status-tags { display: flex; gap: 4px; flex-wrap: wrap; }
.sc-biz-tag { font-size: 11px; padding: 2px 8px; background: rgba(22,163,74,.08); color: #16a34a; border-radius: 8px; font-weight: 600; }
.sc-risk-tag { font-size: 11px; padding: 2px 8px; border-radius: 8px; font-weight: 600; }
.sc-tag { font-size: 11px; padding: 2px 8px; background: var(--wb-head-bg, #f2f4f7); border-radius: 8px; color: var(--wb-text-muted, #667085); }

.empty-state { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; padding: 40px 20px; color: var(--wb-empty-title, #344054); }
.empty-state p { margin: 0; }
.empty-state .hint { font-size: 13px; color: var(--wb-empty-description, #667085); }
.empty-msg { color: var(--wb-text-muted, #667085); font-size: 13px; }

.pagination { display: flex; justify-content: flex-end; align-items: center; gap: 12px; padding: 14px 16px; border-top: 1px solid var(--wb-border, #e4e7ec); background: var(--wb-surface, #f9fafb); }
.pagination span { font-size: 13px; color: var(--wb-text-muted, #667085); }

/* ─── Detail Panel ─── */
.detail-panel { width: 420px; flex-shrink: 0; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; background: var(--wb-content-surface, #ffffff); margin-left: 16px; padding: 16px; max-height: calc(100vh - 80px); overflow-y: auto; position: sticky; top: 20px; }

.dp-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.dp-header h2 { margin: 0; font-size: 18px; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dp-close { border: none; background: none; font-size: 18px; cursor: pointer; color: var(--wb-text-muted, #667085); padding: 4px; }
.dp-close:hover { color: var(--wb-text-body, #344054); }

.dp-section { border-bottom: 1px solid var(--wb-border, #e4e7ec); padding-bottom: 12px; margin-bottom: 12px; }
.dp-section:last-child { border-bottom: none; margin-bottom: 0; }
.dp-section h3 { margin: 0 0 8px; font-size: 14px; font-weight: 600; }

.dp-field { display: flex; gap: 8px; font-size: 13px; margin-bottom: 4px; }
.dp-field label { color: var(--wb-text-muted, #667085); min-width: 72px; flex-shrink: 0; }
.dp-field .mono { font-family: monospace; }
.dp-field .wrap { word-break: break-all; }

.dp-contact { margin-bottom: 8px; }
.dp-contact-main { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.dp-contact-main em { font-style: normal; color: var(--wb-text-muted, #667085); font-size: 12px; }
.dp-source { font-size: 11px; color: var(--wb-text-muted, #667085); margin-top: 2px; }
.dp-source-case { color: #2563eb; margin-left: 4px; }
.dp-verified { color: #16a34a; margin-left: 4px; }

.dp-address { margin-bottom: 8px; font-size: 13px; }
.dp-address em { font-style: normal; color: var(--wb-text-muted, #667085); margin-left: 4px; font-size: 12px; }

.dp-aliases { display: flex; flex-wrap: wrap; gap: 6px; }
.dp-alias { font-size: 12px; background: var(--wb-head-bg, #f2f4f7); padding: 3px 8px; border-radius: 8px; }
.dp-alias em { font-style: normal; color: var(--wb-text-muted, #667085); font-size: 11px; }

.dp-tags { display: flex; flex-wrap: wrap; gap: 4px; }
.dp-tag { font-size: 11px; padding: 2px 8px; background: var(--wb-head-bg, #f2f4f7); border-radius: 10px; color: var(--wb-text-muted, #667085); }

.dp-case-list { display: flex; flex-direction: column; gap: 6px; }
.dp-case-card { border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; padding: 8px 10px; cursor: pointer; transition: background .12s; }
.dp-case-card:hover { background: var(--wb-row-hover, #f9fafb); }
.dp-case-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.dp-case-head strong { font-size: 13px; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dp-case-role { font-size: 11px; padding: 2px 6px; background: rgba(37,99,235,.08); color: #2563eb; border-radius: 6px; flex-shrink: 0; }
.dp-case-meta { font-size: 11px; color: var(--wb-text-muted, #667085); margin-top: 2px; }
.dp-case-source { font-size: 11px; color: var(--wb-text-muted, #667085); margin-top: 2px; }
.dp-case-extra { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
.dp-chip { font-size: 11px; padding: 2px 6px; border-radius: 999px; }
.dp-chip-procedure { background: rgba(37,99,235,.10); color: #1d4ed8; }
.dp-chip-tag { background: rgba(15,23,42,.08); color: var(--wb-text-muted, #667085); }

.dp-timestamps { display: flex; gap: 16px; font-size: 11px; color: var(--wb-text-muted, #667085); padding-bottom: 0; }

/* ─── 响应式 ─── */
@media (max-width: 900px) {
  .subject-page { flex-direction: column; }
  .detail-panel { width: 100%; margin-left: 0; margin-top: 16px; position: static; max-height: none; }
  .search-input { min-width: 0; width: 100%; }
  .team-scope-control { width: 100%; justify-content: space-between; }
  .team-select { min-width: 0; flex: 1; }
  .head { flex-direction: column; }
  .subject-ledger-head { flex-direction: column; align-items: flex-start; }
  .sc-bottom { flex-direction: column; align-items: flex-start; }
  .pagination { flex-direction: column; align-items: stretch; }
}
</style>
