// ══════════════════════════════════════════════════════════════
// usePermission — 前端权限检查组合式函数
// 五维权限：身份 · 数据 · 动作 · 流程 · 视角
// ══════════════════════════════════════════════════════════════

import { computed, type Ref } from 'vue'
import { useAuthStore } from '../stores'
import type {
  CaseRoleCode,
  CasePerspective,
  DataBoundary,
} from '../types/permission'
import {
  CASE_ROLE_DEFS,
  DEFAULT_CASE_ROLE_PERMS,
  DEFAULT_DATA_BOUNDARIES,
} from '../types/permission'

export interface CaseMemberInfo {
  userId: string
  roleCode: CaseRoleCode
}

/**
 * 组合使用：
 *   const { can, canAny, caseRole, perspective, dataBoundary } = usePermission(caseMembers)
 */
export function usePermission(caseMembers?: Ref<CaseMemberInfo[]>) {
  const auth = useAuthStore()

  // 当前用户在此案件中的角色
  const caseRole = computed<CaseRoleCode | null>(() => {
    if (!caseMembers?.value || !auth.userId) return null
    const me = caseMembers.value.find(m => m.userId === auth.userId)
    return me?.roleCode ?? null
  })

  // 案件视角
  const perspective = computed<CasePerspective>(() => {
    if (!caseRole.value) return 'COMMANDER'
    const def = CASE_ROLE_DEFS.find(r => r.code === caseRole.value)
    return def?.defaultPerspective ?? 'COMMANDER'
  })

  // 合并权限集：组织权限 + 案件角色默认权限
  const effectivePerms = computed<Set<string>>(() => {
    const s = new Set(auth.permissions)
    // 叠加案件角色默认权限
    if (caseRole.value && DEFAULT_CASE_ROLE_PERMS[caseRole.value]) {
      DEFAULT_CASE_ROLE_PERMS[caseRole.value].forEach(p => s.add(p))
    }
    return s
  })

  /** 检查是否拥有某权限点 */
  function can(permCode: string): boolean {
    if (effectivePerms.value.has('*')) return true
    return effectivePerms.value.has(permCode)
  }

  /** 检查是否拥有任一权限点 */
  function canAny(...permCodes: string[]): boolean {
    if (effectivePerms.value.has('*')) return true
    return permCodes.some(c => effectivePerms.value.has(c))
  }

  /** 检查是否拥有全部权限点 */
  function canAll(...permCodes: string[]): boolean {
    if (effectivePerms.value.has('*')) return true
    return permCodes.every(c => effectivePerms.value.has(c))
  }

  // 数据边界
  const dataBoundary = computed<DataBoundary>(() => {
    if (caseRole.value && DEFAULT_DATA_BOUNDARIES[caseRole.value]) {
      return DEFAULT_DATA_BOUNDARIES[caseRole.value]
    }
    return DEFAULT_DATA_BOUNDARIES.CASE_READONLY
  })

  /** 区块是否可见 */
  function blockVisible(blockKey: string): boolean {
    return !!dataBoundary.value.blockVisibility[blockKey]
  }

  // 角色描述
  const caseRoleLabel = computed(() => {
    if (!caseRole.value) return '未分配'
    const def = CASE_ROLE_DEFS.find(r => r.code === caseRole.value)
    return def?.name ?? caseRole.value
  })

  // 负责人判断
  const isManager = computed(() => caseRole.value === 'CASE_MANAGER')
  const isLeadLawyer = computed(() => caseRole.value === 'CASE_LEAD_LAWYER')
  const canApprove = computed(() => canAny(
    'PROCESS.APPROVAL.INTAKE',
    'PROCESS.APPROVAL.CONVERT',
    'PROCESS.APPROVAL.LITIGATION',
    'PROCESS.APPROVAL.RESUME',
    'PROCESS.APPROVAL.SETTLEMENT',
    'PROCESS.APPROVAL.DOC_FINALIZE',
  ))
  const canTransition = computed(() => can('PROCESS.STAGE.TRANSITION'))

  return {
    caseRole,
    caseRoleLabel,
    perspective,
    effectivePerms,
    dataBoundary,
    can,
    canAny,
    canAll,
    blockVisible,
    isManager,
    isLeadLawyer,
    canApprove,
    canTransition,
  }
}
