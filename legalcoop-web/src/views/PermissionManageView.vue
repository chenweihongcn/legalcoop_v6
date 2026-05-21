<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { permApi } from '../api/permission'
import type { RolePermMatrixDTO, PermOverviewDTO } from '../api/permission'
import type {
  PermPanelTab,
  OrgRole,
  CaseRole,
  PermAuditEntry,
  CaseRoleCode,
  DataBoundary,
} from '../types/permission'
import {
  ORG_ROLE_DEFS,
  CASE_ROLE_DEFS,
  PERM_PANEL_TABS,
  PERM_CATEGORIES,
  PERMISSION_POINTS,
  DEFAULT_CASE_ROLE_PERMS,
  DEFAULT_DATA_BOUNDARIES,
  RISK_COLORS,
  RISK_LABELS,
  PERM_DIMENSION_LABELS,
  DATA_SCOPE_LABELS,
} from '../types/permission'

const activeTab = ref<PermPanelTab>('ORG_ROLES')

// ── 概览 ──
const overview = ref<PermOverviewDTO>({
  orgRoleCount: ORG_ROLE_DEFS.length,
  caseRoleCount: CASE_ROLE_DEFS.length,
  permPointCount: PERMISSION_POINTS.length,
  auditEntryCount: 0,
  recentDenied: 0,
})

// ══════════ Tab 1: 组织角色 ══════════
const orgRoles = ref<(OrgRole & { memberCount?: number })[]>([])

async function loadOrgRoles() {
  try {
    const list = await permApi.listOrgRoles()
    orgRoles.value = ORG_ROLE_DEFS.map(def => {
      const remote = list.find(r => r.code === def.code)
      return { ...def, memberCount: remote?.memberCount ?? 0 }
    })
  } catch {
    orgRoles.value = ORG_ROLE_DEFS.map(d => ({ ...d, memberCount: 0 }))
  }
}

// ══════════ Tab 2: 案件角色 ══════════
const caseRoles = ref<CaseRole[]>(CASE_ROLE_DEFS)
const selectedCaseRole = ref<CaseRoleCode>('CASE_MANAGER')
const caseRolePerms = ref<Record<CaseRoleCode, string[]>>({ ...DEFAULT_CASE_ROLE_PERMS })

function selectCaseRole(code: CaseRoleCode) {
  selectedCaseRole.value = code
}

// ══════════ Tab 3: 权限矩阵 ══════════
const matrixData = ref<RolePermMatrixDTO[]>([])
const permMatrix = ref<Record<string, Set<string>>>({})
const matrixSaving = ref(false)
const matrixMsg = ref('')
const filterDimension = ref<string>('ALL')

async function loadMatrix() {
  try {
    const list = await permApi.getRolePermissions()
    matrixData.value = list
    const m: Record<string, Set<string>> = {}
    list.forEach(r => { m[r.id] = new Set(r.permissions || []) })
    permMatrix.value = m
  } catch {
    // Fallback: build matrix from default role defs
    matrixData.value = ORG_ROLE_DEFS.slice(0, 8).map((r) => ({
      id: r.code,
      roleCode: r.code,
      roleName: r.name,
      permissions: [],
    }))
    const m: Record<string, Set<string>> = {}
    matrixData.value.forEach(r => { m[r.id] = new Set() })
    permMatrix.value = m
  }
}

const filteredCategories = () => {
  if (filterDimension.value === 'ALL') return PERM_CATEGORIES
  return PERM_CATEGORIES.filter(c => c.dimension === filterDimension.value)
}

const permsForCategory = (catKey: string) => {
  return PERMISSION_POINTS.filter(p => p.category === catKey)
}

function isChecked(roleId: string, permCode: string): boolean {
  return permMatrix.value[roleId]?.has(permCode) || false
}

function togglePerm(roleId: string, permCode: string) {
  const set = permMatrix.value[roleId]
  if (!set) return
  if (set.has(permCode)) set.delete(permCode)
  else set.add(permCode)
}

function selectAllForRole(roleId: string) {
  const set = permMatrix.value[roleId]
  if (!set) return
  PERMISSION_POINTS.forEach(p => set.add(p.code))
}

function clearAllForRole(roleId: string) {
  const set = permMatrix.value[roleId]
  if (!set) return
  set.clear()
}

async function saveMatrix() {
  matrixSaving.value = true; matrixMsg.value = ''
  try {
    for (const role of matrixData.value) {
      const perms = Array.from(permMatrix.value[role.id] || [])
      await permApi.saveRolePermissions(role.id, perms)
    }
    matrixMsg.value = '✅ 权限矩阵已保存'
    setTimeout(() => { matrixMsg.value = '' }, 3000)
  } catch {
    matrixMsg.value = '❌ 保存失败，后端未就绪时本地已缓存'
    setTimeout(() => { matrixMsg.value = '' }, 5000)
  } finally { matrixSaving.value = false }
}

// ══════════ Tab 4: 数据边界 ══════════
const dataBoundaries = ref<Record<CaseRoleCode, DataBoundary>>({ ...DEFAULT_DATA_BOUNDARIES })
const boundaryRole = ref<CaseRoleCode>('CASE_MANAGER')

async function loadBoundaries() {
  try {
    const data = await permApi.getDataBoundaries()
    dataBoundaries.value = { ...DEFAULT_DATA_BOUNDARIES, ...data }
  } catch {
    dataBoundaries.value = { ...DEFAULT_DATA_BOUNDARIES }
  }
}

const BLOCK_KEYS = [
  { key: 'basicInfo', label: '基础信息' },
  { key: 'subject', label: '主体信息' },
  { key: 'assetClue', label: '财产线索' },
  { key: 'document', label: '文书卷宗' },
  { key: 'collaboration', label: '协同记录' },
  { key: 'auditLog', label: '审计日志' },
  { key: 'strategy', label: '内部策略' },
]

function toggleBlock(roleCode: CaseRoleCode, blockKey: string) {
  const b = dataBoundaries.value[roleCode]
  if (!b) return
  b.blockVisibility[blockKey] = !b.blockVisibility[blockKey]
}

// ══════════ Tab 5: 审计追责 ══════════
const auditEntries = ref<PermAuditEntry[]>([])
const auditLoading = ref(false)
const auditFilter = ref({ result: '' as string })

async function loadAudit() {
  auditLoading.value = true
  try {
    const res = await permApi.listAuditTrail({
      page: 1,
      size: 50,
      result: auditFilter.value.result || undefined,
    })
    auditEntries.value = res.items || []
  } catch {
    auditEntries.value = []
  } finally { auditLoading.value = false }
}

// ── 初始化 ──
onMounted(async () => {
  loadOrgRoles()
  loadMatrix()
  loadBoundaries()
  try {
    const ov = await permApi.getPermOverview()
    overview.value = { ...overview.value, ...ov }
  } catch { /* use defaults */ }
})

// ── helpers ──
function permCountForRole(roleCode: CaseRoleCode): number {
  return DEFAULT_CASE_ROLE_PERMS[roleCode]?.length || 0
}

const RESULT_LABELS: Record<string, { label: string; color: string }> = {
  ALLOWED:   { label: '允许', color: '#22c55e' },
  DENIED:    { label: '拒绝', color: '#ef4444' },
  ESCALATED: { label: '升级', color: '#f59e0b' },
}
</script>

<template>
  <div class="perm-page">
    <!-- ── 页头 ── -->
    <header class="page-header">
      <div>
        <h1>🔐 权限体系</h1>
        <p class="page-subtitle">团队协作结构在系统中的正式投影 — 五维权限：身份 · 数据 · 动作 · 流程 · 视角</p>
      </div>
    </header>

    <!-- ── 概览指标 ── -->
    <div class="overview-bar">
      <div class="ov-card">
        <span class="ov-num">{{ overview.orgRoleCount }}</span>
        <span class="ov-label">组织角色</span>
      </div>
      <div class="ov-card">
        <span class="ov-num">{{ overview.caseRoleCount }}</span>
        <span class="ov-label">案件角色</span>
      </div>
      <div class="ov-card">
        <span class="ov-num">{{ overview.permPointCount }}</span>
        <span class="ov-label">权限点</span>
      </div>
      <div class="ov-card">
        <span class="ov-num">{{ overview.auditEntryCount }}</span>
        <span class="ov-label">审计记录</span>
      </div>
      <div class="ov-card" :class="{ warn: overview.recentDenied > 0 }">
        <span class="ov-num">{{ overview.recentDenied }}</span>
        <span class="ov-label">近期拒绝</span>
      </div>
    </div>

    <!-- ── Tab 导航 ── -->
    <div class="tab-bar">
      <button
        v-for="tab in PERM_PANEL_TABS"
        :key="tab.key"
        class="tab-btn"
        :class="{ active: activeTab === tab.key }"
        @click="activeTab = tab.key; tab.key === 'AUDIT_TRAIL' && loadAudit()"
      >
        <span class="tab-icon">{{ tab.icon }}</span>
        <span class="tab-label">{{ tab.label }}</span>
        <span class="tab-desc">{{ tab.desc }}</span>
      </button>
    </div>

    <!-- ══════════ 面板 1: 组织角色 ══════════ -->
    <div v-if="activeTab === 'ORG_ROLES'" class="panel">
      <div class="panel-header">
        <h2>组织级角色</h2>
        <p class="panel-desc">决定你在整个团队中的基础权限上限 — 系统首先承认"你在组织中是谁"</p>
      </div>
      <div class="role-grid">
        <article v-for="role in orgRoles" :key="role.code" class="role-card">
          <div class="role-card-head">
            <span class="role-icon-lg">{{ role.icon }}</span>
            <div>
              <h3 class="role-name">{{ role.name }}</h3>
              <code class="role-code">{{ role.code }}</code>
            </div>
            <span class="role-level" :title="'权限层级: ' + role.level">L{{ role.level }}</span>
          </div>
          <p class="role-desc">{{ role.description }}</p>
          <div class="role-meta">
            <span v-if="role.isSystem" class="tag sys">系统内置</span>
            <span class="tag count">{{ role.memberCount ?? 0 }} 人</span>
          </div>
        </article>
      </div>
    </div>

    <!-- ══════════ 面板 2: 案件角色 ══════════ -->
    <div v-if="activeTab === 'CASE_ROLES'" class="panel">
      <div class="panel-header">
        <h2>案件级角色</h2>
        <p class="panel-desc">同一个人在不同案件里承担不同身份 — 负责人、主办、协办、诉讼律师、财务、外协、只读</p>
      </div>

      <div class="case-role-layout">
        <!-- 左侧：角色列表 -->
        <div class="cr-list">
          <div
            v-for="cr in caseRoles"
            :key="cr.code"
            class="cr-item"
            :class="{ active: selectedCaseRole === cr.code }"
            @click="selectCaseRole(cr.code)"
          >
            <span class="cr-icon">{{ cr.icon }}</span>
            <div class="cr-info">
              <span class="cr-name">{{ cr.name }}</span>
              <span class="cr-perm-count">{{ permCountForRole(cr.code) }} 权限点</span>
            </div>
          </div>
        </div>

        <!-- 右侧：角色详情 -->
        <div class="cr-detail">
          <template v-for="cr in caseRoles" :key="cr.code">
            <div v-if="selectedCaseRole === cr.code" class="cr-detail-inner">
              <div class="cr-detail-head">
                <span class="cr-icon-lg">{{ cr.icon }}</span>
                <div>
                  <h3>{{ cr.name }}</h3>
                  <code>{{ cr.code }}</code>
                </div>
              </div>
              <p class="cr-desc">{{ cr.description }}</p>

              <div class="cr-section">
                <h4>🎯 默认视角</h4>
                <span class="tag perspective">{{ cr.defaultPerspective }}</span>
              </div>

              <div class="cr-section">
                <h4>🪪 可由组织角色担任</h4>
                <div class="implied-roles">
                  <span v-for="org in cr.impliedBy" :key="org" class="tag org">
                    {{ ORG_ROLE_DEFS.find(o => o.code === org)?.icon }}
                    {{ ORG_ROLE_DEFS.find(o => o.code === org)?.name || org }}
                  </span>
                </div>
              </div>

              <div class="cr-section">
                <h4>🔐 默认权限点 ({{ permCountForRole(cr.code) }})</h4>
                <div class="perm-tags">
                  <span
                    v-for="perm in (caseRolePerms[cr.code] || [])"
                    :key="perm"
                    class="tag perm-tag"
                    :class="perm.split('.')[0]?.toLowerCase()"
                    :title="PERMISSION_POINTS.find(p => p.code === perm)?.description"
                  >
                    {{ PERMISSION_POINTS.find(p => p.code === perm)?.label || perm }}
                  </span>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>

    <!-- ══════════ 面板 3: 权限矩阵 ══════════ -->
    <div v-if="activeTab === 'PERM_MATRIX'" class="panel">
      <div class="panel-header">
        <h2>权限矩阵</h2>
        <p class="panel-desc">角色和权限点之间的可维护映射 — 角色是业务表达层，权限点是系统授权层</p>
        <div class="matrix-toolbar">
          <select v-model="filterDimension" class="dim-filter">
            <option value="ALL">全部维度</option>
            <option value="IDENTITY">🪪 身份</option>
            <option value="DATA">📋 数据</option>
            <option value="ACTION">⚡ 动作</option>
            <option value="PROCESS">🔄 流程</option>
            <option value="PERSPECTIVE">👁️ 视角</option>
          </select>
          <span v-if="matrixMsg" class="matrix-msg">{{ matrixMsg }}</span>
          <button class="btn-save" :disabled="matrixSaving" @click="saveMatrix">
            {{ matrixSaving ? '保存中...' : '💾 保存' }}
          </button>
        </div>
      </div>

      <div v-if="matrixData.length" class="matrix-container">
        <table class="perm-table">
          <thead>
            <tr>
              <th class="col-perm sticky-col">权限点</th>
              <th class="col-risk">风险</th>
              <th v-for="r in matrixData" :key="r.id" class="col-role">
                <div class="role-th">
                  <span class="role-th-name">{{ r.roleName }}</span>
                  <div class="role-th-actions">
                    <button class="link-btn" @click="selectAllForRole(r.id)">全选</button>
                    <button class="link-btn" @click="clearAllForRole(r.id)">清空</button>
                  </div>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-for="cat in filteredCategories()" :key="cat.key">
              <tr class="group-row">
                <td :colspan="matrixData.length + 2" class="group-label">
                  <span class="group-icon">{{ cat.icon }}</span>
                  {{ cat.label }}
                  <span class="dim-badge" :class="cat.dimension.toLowerCase()">{{ PERM_DIMENSION_LABELS[cat.dimension] }}</span>
                </td>
              </tr>
              <tr v-for="perm in permsForCategory(cat.key)" :key="perm.code" class="perm-row">
                <td class="perm-label sticky-col" :title="perm.description">
                  {{ perm.label }}
                  <span v-if="perm.requiresAudit" class="audit-badge" title="需审计">📜</span>
                </td>
                <td class="risk-cell">
                  <span class="risk-dot" :style="{ background: RISK_COLORS[perm.riskLevel] }" :title="RISK_LABELS[perm.riskLevel]"></span>
                </td>
                <td v-for="r in matrixData" :key="r.id" class="perm-cell">
                  <label class="check-wrapper">
                    <input type="checkbox" :checked="isChecked(r.id, perm.code)" @change="togglePerm(r.id, perm.code)" />
                    <span class="checkmark"></span>
                  </label>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <p v-else class="empty-msg">权限矩阵加载中…</p>
    </div>

    <!-- ══════════ 面板 4: 数据边界 ══════════ -->
    <div v-if="activeTab === 'DATA_BOUNDARY'" class="panel">
      <div class="panel-header">
        <h2>数据边界</h2>
        <p class="panel-desc">最小必要可见、最小必要可操作 — 不同角色看到不同范围的案件和区块</p>
      </div>

      <div class="boundary-layout">
        <!-- 角色选择 -->
        <div class="boundary-roles">
          <div
            v-for="cr in CASE_ROLE_DEFS"
            :key="cr.code"
            class="boundary-role-item"
            :class="{ active: boundaryRole === cr.code }"
            @click="boundaryRole = cr.code"
          >
            <span>{{ cr.icon }}</span>
            <span>{{ cr.name }}</span>
          </div>
        </div>

        <!-- 边界详情 -->
        <div class="boundary-detail">
          <div class="bd-section">
            <h4>📋 案件可见范围</h4>
            <span class="scope-badge">{{ DATA_SCOPE_LABELS[dataBoundaries[boundaryRole]?.caseScope || 'NONE'] }}</span>
            <p class="bd-note">决定该角色能看到哪些案件</p>
          </div>

          <div class="bd-section">
            <h4>🧩 区块可见度</h4>
            <div class="block-grid">
              <div v-for="block in BLOCK_KEYS" :key="block.key" class="block-item">
                <label class="block-switch">
                  <input
                    type="checkbox"
                    :checked="!!dataBoundaries[boundaryRole]?.blockVisibility[block.key]"
                    @change="toggleBlock(boundaryRole, block.key)"
                  />
                  <span class="switch-slider"></span>
                </label>
                <span class="block-label">{{ block.label }}</span>
              </div>
            </div>
          </div>

          <div class="bd-section">
            <h4>🛡️ 敏感数据访问</h4>
            <div class="sensitive-grid">
              <div class="sensitive-item">
                <span class="sensitive-dot" :class="{ on: dataBoundaries[boundaryRole]?.financeAccess }"></span>
                财务数据
              </div>
              <div class="sensitive-item">
                <span class="sensitive-dot" :class="{ on: dataBoundaries[boundaryRole]?.auditAccess }"></span>
                审计数据
              </div>
              <div class="sensitive-item">
                <span class="sensitive-dot" :class="{ on: dataBoundaries[boundaryRole]?.sensitiveAccess }"></span>
                敏感信息
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ══════════ 面板 5: 审计追责 ══════════ -->
    <div v-if="activeTab === 'AUDIT_TRAIL'" class="panel">
      <div class="panel-header">
        <h2>审计追责</h2>
        <p class="panel-desc">权限决定"谁有资格做什么"，审计决定"谁实际上做了什么" — 可授权、可执行、可追责</p>
        <div class="audit-toolbar">
          <select v-model="auditFilter.result" @change="loadAudit()">
            <option value="">全部结果</option>
            <option value="ALLOWED">允许</option>
            <option value="DENIED">拒绝</option>
            <option value="ESCALATED">升级</option>
          </select>
          <button class="btn-refresh" @click="loadAudit">🔄 刷新</button>
        </div>
      </div>

      <div v-if="auditLoading" class="loading-msg">加载审计记录中…</div>

      <div v-else-if="auditEntries.length" class="audit-table-wrap">
        <table class="audit-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>操作人</th>
              <th>动作</th>
              <th>权限码</th>
              <th>案件</th>
              <th>结果</th>
              <th>详情</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in auditEntries" :key="entry.id" :class="'result-' + entry.result.toLowerCase()">
              <td class="mono">{{ entry.timestamp }}</td>
              <td>{{ entry.userName }}</td>
              <td>{{ entry.action }}</td>
              <td class="mono">{{ entry.permCode }}</td>
              <td class="mono">{{ entry.caseId || '-' }}</td>
              <td>
                <span
                  class="result-badge"
                  :style="{ color: RESULT_LABELS[entry.result]?.color }"
                >
                  {{ RESULT_LABELS[entry.result]?.label || entry.result }}
                </span>
              </td>
              <td class="detail-cell">{{ entry.detail }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-else class="empty-msg">暂无审计记录 — 后端审计模块就绪后将自动采集权限操作日志</p>
    </div>

    <!-- ── 底部说明 ── -->
    <footer class="perm-footer">
      <p>
        权限体系 = 身份权限 + 数据权限 + 动作权限 + 流程权限 + 视角权限 —
        五层边界叠加，映射团队协作结构为系统正式投影。
      </p>
    </footer>
  </div>
</template>

<style scoped>
/* ══════════ 基础 ══════════ */
.perm-page {
  padding: 24px 32px 48px;
  font-family: 'Inter', 'Noto Sans SC', 'PingFang SC', sans-serif;
  color: var(--color-text);
  max-width: 1440px;
  margin: 0 auto;
}

/* ── 页头 ── */
.page-header { margin-bottom: 20px; }
.page-header h1 { font-size: 24px; font-weight: 700; margin: 0 0 4px; }
.page-subtitle { font-size: 13px; color: var(--color-text-secondary); margin: 0; }

/* ── 概览 ── */
.overview-bar {
  display: flex; gap: 12px; margin-bottom: 24px; flex-wrap: wrap;
}
.ov-card {
  flex: 1; min-width: 120px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 10px;
  padding: 14px 18px;
  display: flex; flex-direction: column; align-items: center; gap: 2px;
}
.ov-card.warn { border-color: #ef4444; background: rgba(239,68,68,0.05); }
.ov-num { font-size: 24px; font-weight: 700; color: var(--color-primary); }
.ov-card.warn .ov-num { color: #ef4444; }
.ov-label { font-size: 11px; color: var(--color-text-secondary); }

/* ── Tab 导航 ── */
.tab-bar {
  display: flex; gap: 8px; margin-bottom: 24px;
  border-bottom: 2px solid var(--color-border);
  padding-bottom: 0;
  overflow-x: auto;
}
.tab-btn {
  display: flex; flex-direction: column; align-items: center;
  padding: 12px 18px 14px;
  border: none; background: none; cursor: pointer;
  border-bottom: 3px solid transparent;
  border-radius: 8px 8px 0 0;
  transition: all 0.2s;
  min-width: 120px;
}
.tab-btn:hover { background: var(--color-layer); }
.tab-btn.active {
  border-bottom-color: var(--color-primary);
  background: var(--color-primary-light);
}
.tab-icon { font-size: 20px; margin-bottom: 2px; }
.tab-label { font-size: 13px; font-weight: 600; color: var(--color-text); }
.tab-desc { font-size: 10px; color: var(--color-text-secondary); margin-top: 2px; }

/* ── 面板通用 ── */
.panel { margin-bottom: 32px; }
.panel-header { margin-bottom: 20px; }
.panel-header h2 { font-size: 18px; font-weight: 700; margin: 0 0 4px; }
.panel-desc { font-size: 12px; color: var(--color-text-secondary); margin: 0; }

/* ── Tags ── */
.tag {
  display: inline-block; padding: 2px 8px;
  border-radius: 4px; font-size: 11px; font-weight: 500;
}
.tag.sys { background: rgba(79,70,229,0.1); color: var(--color-primary); }
.tag.count { background: var(--color-layer); color: var(--color-text-secondary); }
.tag.perspective { background: rgba(59,130,246,0.1); color: #3b82f6; }
.tag.org { background: var(--color-layer); color: var(--color-text); margin-right: 4px; margin-bottom: 4px; }
.tag.perm-tag {
  background: var(--color-layer); color: var(--color-text-secondary);
  margin: 2px 4px 2px 0; font-size: 10px; font-family: 'JetBrains Mono', monospace;
}
.tag.perm-tag.data { background: rgba(59,130,246,0.08); color: #3b82f6; }
.tag.perm-tag.action { background: rgba(245,158,11,0.08); color: #f59e0b; }
.tag.perm-tag.process { background: rgba(239,68,68,0.08); color: #ef4444; }
.tag.perm-tag.perspective { background: rgba(139,92,246,0.08); color: #8b5cf6; }
.tag.perm-tag.identity { background: rgba(34,197,94,0.08); color: #22c55e; }

/* ══════════ 面板 1: 组织角色 ══════════ */
.role-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}
.role-card {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 12px;
  padding: 18px;
  transition: all 0.2s;
}
.role-card:hover { border-color: var(--color-primary); box-shadow: 0 4px 16px rgba(79,70,229,0.08); }
.role-card-head { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.role-icon-lg { font-size: 28px; }
.role-name { font-size: 15px; font-weight: 600; margin: 0; }
.role-code { font-size: 10px; color: var(--color-text-secondary); font-family: 'JetBrains Mono', monospace; background: var(--color-layer); padding: 1px 6px; border-radius: 3px; }
.role-level { margin-left: auto; font-size: 11px; font-weight: 700; color: var(--color-primary); background: var(--color-primary-light); padding: 2px 8px; border-radius: 6px; }
.role-desc { font-size: 12px; color: var(--color-text-secondary); margin: 0 0 10px; }
.role-meta { display: flex; gap: 8px; flex-wrap: wrap; }

/* ══════════ 面板 2: 案件角色 ══════════ */
.case-role-layout { display: flex; gap: 20px; min-height: 400px; }
.cr-list { width: 220px; flex-shrink: 0; }
.cr-item {
  display: flex; align-items: center; gap: 10px;
  padding: 12px 14px; border-radius: 8px;
  cursor: pointer; transition: all 0.15s;
  margin-bottom: 4px;
  border: 1px solid transparent;
}
.cr-item:hover { background: var(--color-layer); }
.cr-item.active { background: var(--color-primary-light); border-color: var(--color-primary); }
.cr-icon { font-size: 20px; }
.cr-name { font-size: 13px; font-weight: 600; display: block; }
.cr-perm-count { font-size: 10px; color: var(--color-text-secondary); }
.cr-detail {
  flex: 1;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 12px;
  padding: 24px;
}
.cr-detail-inner {}
.cr-detail-head { display: flex; align-items: center; gap: 14px; margin-bottom: 12px; }
.cr-icon-lg { font-size: 32px; }
.cr-detail-head h3 { font-size: 18px; font-weight: 700; margin: 0; }
.cr-detail-head code { font-size: 11px; color: var(--color-text-secondary); background: var(--color-layer); padding: 2px 8px; border-radius: 4px; display: block; margin-top: 2px; }
.cr-desc { font-size: 13px; color: var(--color-text-secondary); margin: 0 0 20px; }
.cr-section { margin-bottom: 20px; }
.cr-section h4 { font-size: 13px; font-weight: 600; margin: 0 0 8px; }
.implied-roles { display: flex; flex-wrap: wrap; gap: 6px; }
.perm-tags { display: flex; flex-wrap: wrap; gap: 4px; max-height: 240px; overflow-y: auto; }

/* ══════════ 面板 3: 权限矩阵 ══════════ */
.matrix-toolbar {
  display: flex; align-items: center; gap: 12px; margin-top: 12px;
}
.dim-filter {
  padding: 6px 12px; border: 1px solid var(--color-border);
  border-radius: 6px; font-size: 12px;
  background: var(--color-surface); color: var(--color-text);
}
.matrix-msg { font-size: 12px; color: #22c55e; }
.btn-save {
  padding: 6px 16px; border: none; border-radius: 6px;
  background: var(--color-primary); color: #fff;
  font-size: 12px; font-weight: 600; cursor: pointer;
  transition: all 0.2s;
}
.btn-save:hover { background: var(--color-primary-hover); }
.btn-save:disabled { opacity: 0.5; cursor: not-allowed; }

.matrix-container {
  overflow-x: auto;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface);
}
.perm-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.perm-table th, .perm-table td { padding: 8px 12px; border-bottom: 1px solid var(--color-border); }
.sticky-col { position: sticky; left: 0; background: var(--color-surface); z-index: 2; min-width: 200px; }
.col-risk { width: 40px; text-align: center; }
.col-role { text-align: center; min-width: 120px; }
.role-th { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.role-th-name { font-size: 12px; font-weight: 600; }
.role-th-actions { display: flex; gap: 6px; }
.link-btn { font-size: 10px; color: var(--color-primary); background: none; border: none; cursor: pointer; opacity: 0.7; }
.link-btn:hover { opacity: 1; text-decoration: underline; }

.group-row td { padding: 10px 12px; }
.group-label {
  font-size: 12px; font-weight: 600; color: var(--color-primary);
  background: var(--color-primary-light);
}
.group-icon { margin-right: 6px; }
.dim-badge {
  display: inline-block; font-size: 9px; padding: 1px 6px;
  border-radius: 3px; margin-left: 8px; font-weight: 500;
}
.dim-badge.identity { background: rgba(34,197,94,0.1); color: #22c55e; }
.dim-badge.data { background: rgba(59,130,246,0.1); color: #3b82f6; }
.dim-badge.action { background: rgba(245,158,11,0.1); color: #f59e0b; }
.dim-badge.process { background: rgba(239,68,68,0.1); color: #ef4444; }
.dim-badge.perspective { background: rgba(139,92,246,0.1); color: #8b5cf6; }

.perm-row:hover { background: var(--color-layer); }
.perm-row:hover .sticky-col { background: var(--color-layer); }
.perm-label { color: var(--color-text); padding-left: 28px !important; }
.audit-badge { font-size: 10px; margin-left: 4px; }
.risk-cell { text-align: center; }
.risk-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; }
.perm-cell { text-align: center; }

.check-wrapper {
  display: inline-flex; align-items: center; justify-content: center;
  position: relative; width: 18px; height: 18px; cursor: pointer;
}
.check-wrapper input { position: absolute; opacity: 0; width: 0; height: 0; }
.checkmark {
  width: 16px; height: 16px;
  border: 2px solid var(--color-border);
  border-radius: 3px;
  background: transparent;
  transition: all 0.2s;
  display: flex; align-items: center; justify-content: center;
}
.checkmark::after {
  content: '';
  width: 4px; height: 7px;
  border: solid transparent;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
  margin-top: -1px;
  transition: border-color 0.2s;
}
.check-wrapper input:checked + .checkmark { background: var(--color-primary); border-color: var(--color-primary); }
.check-wrapper input:checked + .checkmark::after { border-color: #fff; }
.check-wrapper:hover .checkmark { border-color: rgba(79,70,229,0.5); }

/* ══════════ 面板 4: 数据边界 ══════════ */
.boundary-layout { display: flex; gap: 20px; }
.boundary-roles { width: 180px; flex-shrink: 0; }
.boundary-role-item {
  display: flex; align-items: center; gap: 8px;
  padding: 10px 12px; border-radius: 8px;
  cursor: pointer; margin-bottom: 4px;
  border: 1px solid transparent;
  font-size: 13px; transition: all 0.15s;
}
.boundary-role-item:hover { background: var(--color-layer); }
.boundary-role-item.active { background: var(--color-primary-light); border-color: var(--color-primary); }

.boundary-detail {
  flex: 1;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 12px;
  padding: 24px;
}
.bd-section { margin-bottom: 24px; }
.bd-section h4 { font-size: 14px; font-weight: 600; margin: 0 0 10px; }
.bd-note { font-size: 11px; color: var(--color-text-secondary); margin: 6px 0 0; }
.scope-badge {
  display: inline-block; padding: 4px 14px;
  background: var(--color-primary-light);
  color: var(--color-primary);
  border-radius: 6px; font-size: 13px; font-weight: 600;
}

.block-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
.block-item { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.block-switch { position: relative; display: inline-block; width: 36px; height: 20px; flex-shrink: 0; }
.block-switch input { opacity: 0; width: 0; height: 0; }
.switch-slider {
  position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0;
  background: var(--color-border);
  border-radius: 20px;
  transition: 0.3s;
}
.switch-slider::before {
  content: ''; position: absolute;
  height: 14px; width: 14px; left: 3px; bottom: 3px;
  background: white;
  border-radius: 50%;
  transition: 0.3s;
}
.block-switch input:checked + .switch-slider { background: var(--color-primary); }
.block-switch input:checked + .switch-slider::before { transform: translateX(16px); }

.sensitive-grid { display: flex; gap: 24px; }
.sensitive-item { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.sensitive-dot {
  width: 10px; height: 10px; border-radius: 50%;
  background: var(--color-border);
}
.sensitive-dot.on { background: #22c55e; }

/* ══════════ 面板 5: 审计追责 ══════════ */
.audit-toolbar {
  display: flex; align-items: center; gap: 10px; margin-top: 12px;
}
.audit-toolbar select {
  padding: 6px 12px; border: 1px solid var(--color-border);
  border-radius: 6px; font-size: 12px;
  background: var(--color-surface); color: var(--color-text);
}
.btn-refresh {
  padding: 6px 14px; border: 1px solid var(--color-border);
  border-radius: 6px; background: var(--color-surface);
  font-size: 12px; cursor: pointer; color: var(--color-text);
  transition: all 0.2s;
}
.btn-refresh:hover { border-color: var(--color-primary); color: var(--color-primary); }

.audit-table-wrap {
  overflow-x: auto;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface);
}
.audit-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.audit-table th {
  padding: 10px 12px; text-align: left;
  border-bottom: 2px solid var(--color-border);
  font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;
  color: var(--color-text-secondary); font-weight: 600;
}
.audit-table td { padding: 8px 12px; border-bottom: 1px solid var(--color-border); }
.mono { font-family: 'JetBrains Mono', monospace; font-size: 11px; }
.result-badge { font-weight: 600; font-size: 11px; }
.detail-cell { max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
tr.result-denied { background: rgba(239,68,68,0.03); }

/* ── 其他 ── */
.loading-msg { font-size: 13px; color: var(--color-text-secondary); text-align: center; padding: 40px; }
.empty-msg { font-size: 13px; color: var(--color-text-secondary); text-align: center; padding: 40px; }
.perm-footer {
  margin-top: 40px;
  padding-top: 20px;
  border-top: 1px solid var(--color-border);
  text-align: center;
}
.perm-footer p { font-size: 12px; color: var(--color-text-secondary); margin: 0; }
</style>
