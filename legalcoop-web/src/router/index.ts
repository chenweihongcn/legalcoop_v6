import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '../stores'
import { injectBusinessBackQuery } from '../composables/useBusinessBackNav'
import { syncPlatformRoleCache } from '../utils/platformAuth'
import { resolveSlug } from '../utils/tenant'
import { normalizeCaseLensView, normalizeCaseScope } from '../utils/case-management-lens'

const routes: RouteRecordRaw[] = [
  // ── Public pages ─────────────────────────────
  {
    path: '/',
    name: 'Landing',
    component: () => import('../views/LandingPage.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: '/find-team',
    name: 'FindTeam',
    component: () => import('../views/FindTeamView.vue'),
    meta: { requiresAuth: false },
  },

  // ── Team login ───────────────────────────────
  {
    path: '/t/:slug/login',
    name: 'TenantLogin',
    component: () => import('../views/LoginView.vue'),
    meta: { requiresAuth: false },
    props: true,
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/LoginView.vue'),
    meta: { requiresAuth: false },
  },

  // ── Forgot password ─────────────────────────────
  {
    path: '/t/:slug/forgot-password',
    name: 'TenantForgotPassword',
    component: () => import('../views/ForgotPasswordView.vue'),
    meta: { requiresAuth: false },
    props: true,
  },
  {
    path: '/forgot-password',
    name: 'ForgotPassword',
    component: () => import('../views/ForgotPasswordView.vue'),
    meta: { requiresAuth: false },
  },

  // ── Team workspace (/app) ────────────────────
  {
    path: '/app',
    component: () => import('../layouts/TeamLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/app/personal-dashboard' },
      {
        path: 'personal-dashboard',
        name: 'personal-dashboard',
        component: () => import('../views/PersonalDashboardView.vue'),
        meta: { title: '我的工作台' },
      },
      {
        path: 'my-cases',
        name: 'my-cases',
        redirect: (to) => ({
          name: 'cases',
          query: {
            ...to.query,
            view: normalizeCaseLensView(to.query.view),
            scope: 'mine',
          },
        }),
        meta: { title: '案件中心' },
      },
      {
        path: 'cases',
        name: 'cases',
        component: () => import('../views/CaseListView.vue'),
        meta: { title: '案件总览' },
      },
      {
        path: 'my-tasks',
        redirect: '/app/personal-dashboard?tab=tasks',
      },
      {
        path: 'cases/create',
        name: 'case-create',
        component: () => import('../views/CaseCreateEngineView.vue'),
        meta: { title: '新建案件', permission: 'case.create' },
      },
      {
        path: 'cases/:caseId/edit',
        name: 'case-edit',
        component: () => import('../views/CaseCreateEngineView.vue'),
        meta: { title: '编辑案件', permission: 'case.create' },
      },
      {
        path: 'cases/:caseId',
        name: 'case-detail',
        redirect: to => {
          const query = { ...to.query }
          const workspace = typeof query.workspace === 'string' ? query.workspace : ''
          const workspaceTabMap: Record<string, string> = {
            overview: 'overview',
            archive: 'archive',
            audit: 'audit',
            timeline: 'timeline',
            task: 'tasks',
            tasks: 'tasks',
          }
          const tab = typeof query.tab === 'string'
            ? query.tab
            : (workspaceTabMap[workspace] || 'workbench')
          return {
            path: `/app/cases/${String(to.params.caseId || '')}/detail`,
            query: { ...query, tab },
          }
        },
        meta: { title: '案件详情' },
      },
      {
        path: 'cases/:caseId/detail',
        name: 'case-detail-tabs',
        component: () => import('../views/CaseDetailView.vue'),
        meta: { title: '案件详情' },
      },
      {
        path: 'cases/:caseId/graph',
        name: 'CaseGraph',
        redirect: to => ({
          path: `/app/cases/${String(to.params.caseId || '')}/detail`,
          query: { ...to.query, tab: 'graph' },
        }),
        meta: { title: '主体穿透图谱', permission: 'case.graph.view' },
      },
      {
        path: 'cases/:caseId/interest-calc',
        name: 'CaseInterestCalc',
        component: () => import('../views/InterestCalcView.vue'),
        meta: { title: '利息计算引擎' },
      },
      {
        path: 'tools/interest-calc',
        name: 'ToolsInterestCalc',
        component: () => import('../views/InterestCalcView.vue'),
        meta: { title: '利息计算引擎（工具）' },
      },
      {
        path: 'users',
        name: 'users',
        component: () => import('../views/UserManagementView.vue'),
        meta: { title: '成员治理', requiredRole: 'system_governance', permission: 'user.view' },
      },
      {
        path: 'client-users',
        name: 'client-users',
        component: () => import('../views/ClientUsersView.vue'),
        meta: { title: '客户账号管理', requiredRole: 'system_governance' },
      },
      {
        path: 'roles',
        name: 'roles',
        component: () => import('../views/RolePermissionView.vue'),
        meta: { title: '角色权限', requiredRole: 'system_governance', permission: 'role.manage' },
      },
      {
        path: 'reviews',
        name: 'reviews',
        component: () => import('../views/CaseReviewView.vue'),
        meta: { title: '收案审核', permission: 'case.intake.approve' },
      },
      {
        path: 'reviews/:caseId',
        name: 'review-detail',
        component: () => import('../views/CaseReviewDetailView.vue'),
        meta: { title: '审核详情', permission: 'case.intake.approve' },
      },
      {
        path: 'my-submissions',
        redirect: '/app/personal-dashboard?tab=submissions',
      },
      {
        path: 'playbooks',
        name: 'playbooks',
        component: () => import('../views/PlaybookListView.vue'),
        meta: { title: '办案方法库', permission: 'case_method:view', module: 'case_method' },
      },
      {
        path: 'playbooks/create',
        name: 'playbook-create',
        component: () => import('../views/PlaybookListView.vue'),
        meta: { title: '提炼办案方法', permission: 'case_method:extract', module: 'case_method' },
        beforeEnter: () => ({
          path: '/app/playbooks',
          query: { intent: 'create' },
        }),
      },
      {
        path: 'playbooks/:id',
        name: 'playbook-detail',
        component: () => import('../views/PlaybookDetailView.vue'),
        meta: { title: '办案方法详情', permission: 'case_method:view', module: 'case_method' },
      },
      {
        path: 'playbooks/:id/edit',
        name: 'playbook-edit',
        component: () => import('../views/PlaybookDetailView.vue'),
        meta: { title: '编辑办案方法', permission: 'case_method:extract', module: 'case_method' },
        beforeEnter: to => ({
          path: `/app/playbooks/${String(to.params.id || '')}`,
          query: { ...to.query, intent: 'edit' },
        }),
      },
      {
        path: 'playbooks/:id/review',
        name: 'playbook-review',
        component: () => import('../views/PlaybookDetailView.vue'),
        meta: { title: '审核办案方法', permission: 'case_method:review', module: 'case_method' },
        beforeEnter: to => ({
          path: `/app/playbooks/${String(to.params.id || '')}`,
          query: { ...to.query, intent: 'review' },
        }),
      },
      {
        path: 'playbooks/:id/publish',
        name: 'playbook-publish',
        component: () => import('../views/PlaybookDetailView.vue'),
        meta: { title: '发布办案方法', permission: 'case_method:publish', module: 'case_method' },
        beforeEnter: to => ({
          path: `/app/playbooks/${String(to.params.id || '')}`,
          query: { ...to.query, intent: 'publish' },
        }),
      },
      // ── 财产台账 ──
      {
        path: 'assets',
        name: 'assets',
        component: () => import('../views/AssetListView.vue'),
        meta: { title: '财产台账' },
      },
      {
        path: 'assets/create',
        name: 'asset-create',
        component: () => import('../views/AssetFormView.vue'),
        meta: { title: '录入财产' },
      },
      {
        path: 'assets/:assetId/edit',
        name: 'asset-edit',
        component: () => import('../views/AssetFormView.vue'),
        meta: { title: '编辑财产' },
      },
      {
        path: 'assets/:assetId',
        name: 'asset-detail',
        component: () => import('../views/AssetDetailView.vue'),
        meta: { title: '财产详情' },
      },
      {
        path: 'dashboard',
        name: 'dashboard',
        redirect: to => ({
          name: 'cases',
          query: {
            ...to.query,
            view: normalizeCaseLensView(to.query.view),
          },
        }),
        meta: { title: '案件中心', requiredRole: 'manager' },
      },
      {
        path: 'archives',
        name: 'archives',
        component: () => import('../views/ArchiveListView.vue'),
        meta: { title: '文档归档库' },
      },
      {
        path: 'subjects',
        name: 'subjects',
        component: () => import('../views/SubjectProfileView.vue'),
        meta: { title: '主体管理' },
      },
      {
        path: 'subjects/:subjectId',
        name: 'subject-profile',
        component: () => import('../views/SubjectProfileDetailView.vue'),
        meta: { title: '主体画像' },
      },
      {
        path: 'judges',
        name: 'judges',
        component: () => import('../views/JudgeDirectoryView.vue'),
        meta: { title: '法院与法官' },
      },
      {
        path: 'judges/:judgeId',
        name: 'judge-profile',
        component: () => import('../views/JudgeProfileView.vue'),
        meta: { title: '法官画像' },
      },
      {
        path: 'courts/:courtId',
        name: 'court-profile',
        component: () => import('../views/CourtProfileView.vue'),
        meta: { title: '法院画像' },
      },
      {
        path: 'dict-manage',
        name: 'dict-manage',
        component: () => import('../views/DictManageView.vue'),
        meta: { title: '字典体系', requiredRole: 'business_governance' },
      },
      {
        path: 'lpr-manage',
        name: 'lpr-manage',
        component: () => import('../views/LprManageView.vue'),
        meta: { title: 'LPR利率维护', requiredRole: 'business_governance' },
      },
      {
        path: 'workflow-manage',
        name: 'workflow-manage',
        component: () => import('../views/WorkflowManageView.vue'),
        meta: { title: '任务/审批流', requiredRole: 'business_governance' },
      },
      {
        path: 'account',
        name: 'account-settings',
        component: () => import('../views/AccountSettingsView.vue'),
        meta: { title: '个人中心' },
      },
      {
        path: 'force-change-password',
        name: 'force-change-password',
        component: () => import('../views/ForceChangePasswordView.vue'),
        meta: { title: '强制修改密码' },
      },
    ],
  },

  // ── Platform-side ────────────────────────────
  {
    path: '/platform/login',
    name: 'PlatformLogin',
    component: () => import('../views/platform/PlatformLoginView.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: '/platform',
    component: () => import('../layouts/PlatformLayout.vue'),
    meta: { requiresPlatformAuth: true },
    children: [
      {
        path: '',
        name: 'platform-home',
        component: () => import('../views/platform/PlatformHomeView.vue'),
        meta: { title: '平台概览' },
      },
      {
        path: 'tenants',
        name: 'platform-tenants',
        component: () => import('../views/platform/PlatformTenantListView.vue'),
        meta: { title: '租户管理' },
      },
      {
        path: 'tenants/:tenantId',
        name: 'platform-tenant-detail',
        component: () => import('../views/platform/PlatformTenantDetailView.vue'),
        meta: { title: '租户详情' },
      },
      {
        path: 'audit',
        name: 'platform-audit',
        component: () => import('../views/platform/PlatformAuditListView.vue'),
        meta: { title: '审计台账' },
      },
      {
        path: 'tickets',
        name: 'platform-tickets',
        component: () => import('../views/platform/PlatformTicketListView.vue'),
        meta: { title: '工单工作台' },
      },
      {
        path: 'security',
        name: 'platform-security',
        component: () => import('../views/platform/PlatformSecurityView.vue'),
        meta: { title: '安全管理' },
      },
      {
        path: 'rate-index',
        name: 'platform-rate-index',
        component: () => import('../views/platform/PlatformRateIndexView.vue'),
        meta: { title: 'LPR数据中枢' },
      },
      {
        path: 'config/workflows',
        name: 'platform-config-workflows',
        component: () => import('../views/platform/PlatformConfigWorkflowView.vue'),
        meta: { title: '工作流模板中心' },
      },
      {
        path: 'config/releases',
        name: 'platform-config-releases',
        component: () => import('../views/platform/PlatformConfigReleaseAuditView.vue'),
        meta: { title: '发布与审计中心' },
      },
      {
        path: 'config/dicts',
        name: 'platform-config-dicts',
        component: () => import('../views/platform/PlatformConfigDictHubView.vue'),
        meta: { title: '字典与分类中心' },
      },
      {
        path: 'config/rule-ops',
        name: 'platform-config-rule-ops',
        component: () => import('../views/platform/PlatformConfigRuleOpsView.vue'),
        meta: { title: '规则治理与运维' },
      },
      {
        path: 'account',
        name: 'platform-account-settings',
        component: () => import('../views/platform/PlatformAccountSettingsView.vue'),
        meta: { title: '个人中心' },
      },
    ],
  },

  // ── Client-side ──────────────────────────────
  {
    path: '/client',
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'client-cases',
        component: () => import('../views/client/ClientCaseListView.vue'),
        meta: { title: '我的案件' },
      },
    ],
  },

  // ── Old paths redirect (backward compat) ────
  { path: '/cases', redirect: '/app/cases' },
  { path: '/cases/:caseId', redirect: to => `/app/cases/${to.params.caseId}/detail?tab=workbench` },
  { path: '/users', redirect: '/app/users' },

  // ── Catch-all ────────────────────────────────
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('../views/NotFoundView.vue'),
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to) {
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    return { top: 0 }
  },
})

// Auth guards
router.beforeEach(async (to, from) => {
  // Auto-redirect from landing to saved tenant
  if (to.name === 'Landing') {
    const trialQuery = Array.isArray(to.query.trial) ? to.query.trial[0] : to.query.trial
    const allowLanding = to.hash === '#trial' || trialQuery === '1' || trialQuery === 'true'
    if (!allowLanding) {
      const slug = resolveSlug()
      if (slug) return { name: 'Login' }              // subdomain mode: /login
      const lastTenant = localStorage.getItem('lc_last_tenant')
      if (lastTenant) {
        const host = window.location.hostname
        if (host.endsWith('.legalcoop.cn') || host === 'legalcoop.cn') {
          // Production: navigate to team subdomain
          window.location.href = `https://${lastTenant}.legalcoop.cn/login`
          return false // abort navigation
        }
        return { path: `/t/${lastTenant}/login` }  // dev fallback
      }
    }
  }

  // Team-side guard
  if (to.meta.requiresAuth) {
    const auth = useAuthStore()
    if (!auth.isLoggedIn) {
      const hasPlatformToken = !!localStorage.getItem('lc_platform_token')
      if (hasPlatformToken) {
        return { name: 'platform-home' }
      }
      return { name: 'Login', query: { redirect: to.fullPath } }
    }

    if (!auth.userId) {
      auth.logout()
      return { name: 'Login', query: { redirect: to.fullPath } }
    }

    if (auth.mustResetPassword && to.name !== 'force-change-password') {
      return { name: 'force-change-password' }
    }

    if (!auth.mustResetPassword && to.name === 'force-change-password') {
      return { name: 'personal-dashboard' }
    }

    if (!auth.permissionsLoaded) {
      await auth.loadPermissions()
    }

    if (to.name === 'cases') {
      const normalizedView = normalizeCaseLensView(to.query.view)
      const normalizedScope = normalizeCaseScope(to.query.scope, auth.isBusinessLead, auth.canViewAllBusinessCases)
      const currentView = String(to.query.view || '').trim().toLowerCase()
      const currentScope = String(to.query.scope || '').trim().toLowerCase()
      if (currentView !== normalizedView || currentScope !== normalizedScope) {
        return {
          name: 'cases',
          query: {
            ...to.query,
            view: normalizedView,
            scope: normalizedScope,
          },
          replace: true,
        }
      }
    }

    const requiredModule = to.meta.module as string | undefined
    if (requiredModule && !auth.hasModuleEnabled(requiredModule)) {
      return { name: auth.isClientViewer ? 'client-cases' : 'personal-dashboard' }
    }

    const perm = to.meta.permission as string | undefined

    // Role-based route guard
    const requiredRole = to.meta.requiredRole as string | undefined
    if (requiredRole === 'admin' && !auth.isSystemAdmin) {
      return { name: 'personal-dashboard' }
    }
    if (requiredRole === 'system_governance' && !auth.canManageSystemGovernance) {
      return { name: 'personal-dashboard' }
    }
    if (requiredRole === 'business_governance' && !auth.canManageBusinessGovernance) {
      return { name: 'personal-dashboard' }
    }
    if (requiredRole === 'manager' && !auth.canManageBusinessGovernance) {
      return { name: 'personal-dashboard' }
    }

    if (auth.isClientViewer) {
      if (!to.path.startsWith('/client')) return { name: 'client-cases' }
    } else if (to.path.startsWith('/client')) {
      return { name: 'personal-dashboard' }
    }

    if (perm && !auth.hasPermission(perm)) {
      return { name: auth.isClientViewer ? 'client-cases' : 'personal-dashboard' }
    }
  }

  // Platform-side guard
  if (to.meta.requiresPlatformAuth) {
    const token = localStorage.getItem('lc_platform_token')
    if (!token) {
      return { name: 'PlatformLogin' }
    }

    // Self-heal legacy platform session: require JWT token for stable role checks.
    const parts = token.split('.')
    if (parts.length < 3) {
      localStorage.removeItem('lc_platform_token')
      localStorage.removeItem('lc_platform_role')
      return { name: 'PlatformLogin' }
    }

    // Normalize legacy platform roles so admin-only actions remain visible across reloads.
    syncPlatformRoleCache()
  }

  const businessBackRedirect = injectBusinessBackQuery(to, from, router)
  if (businessBackRedirect) return businessBackRedirect
})

export default router
