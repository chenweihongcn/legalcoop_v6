/**
 * useWorkflow — 任务流/审批流组合式函数
 * 提供任务与审批的状态判断、流转操作、权限校验
 */
import { computed, type Ref } from 'vue'
import { useAuthStore } from '../stores/auth'
import {
  TASK_FLOW_STATUS_META, TASK_TRANSITIONS,
  APPROVAL_FLOW_STATUS_META, APPROVAL_TRANSITIONS,
  APPROVAL_ACTION_META,
  type TaskFlowStatus, type ApprovalFlowStatus,
  type ApprovalActionType, type WorkflowTask,
  type WorkflowApproval, type TaskTemplate,
} from '../types/workflow'

export function useWorkflow(
  tasks?: Ref<WorkflowTask[]>,
  approvals?: Ref<WorkflowApproval[]>,
) {
  const auth = useAuthStore()

  // ── 任务状态判断 ──

  /** 任务是否可流转到目标状态 */
  function canTransitionTask(from: TaskFlowStatus, to: TaskFlowStatus): boolean {
    return (TASK_TRANSITIONS[from] || []).includes(to)
  }

  /** 获取任务可用的下一步状态 */
  function nextTaskStatuses(status: TaskFlowStatus): TaskFlowStatus[] {
    return TASK_TRANSITIONS[status] || []
  }

  /** 任务是否已到终态 */
  function isTaskTerminal(status: TaskFlowStatus): boolean {
    return TASK_FLOW_STATUS_META[status]?.terminal ?? false
  }

  /** 任务是否需要当前用户处理 */
  function isMyTask(task: WorkflowTask): boolean {
    return task.assigneeId === auth.userId ||
      (task.reviewerId === auth.userId && task.status === 'PENDING_REVIEW')
  }

  // ── 审批状态判断 ──

  /** 审批是否可流转到目标状态 */
  function canTransitionApproval(from: ApprovalFlowStatus, to: ApprovalFlowStatus): boolean {
    return (APPROVAL_TRANSITIONS[from] || []).includes(to)
  }

  /** 获取审批可用的下一步状态 */
  function nextApprovalStatuses(status: ApprovalFlowStatus): ApprovalFlowStatus[] {
    return APPROVAL_TRANSITIONS[status] || []
  }

  /** 审批是否已到终态 */
  function isApprovalTerminal(status: ApprovalFlowStatus): boolean {
    return APPROVAL_FLOW_STATUS_META[status]?.terminal ?? false
  }

  /** 是否可以审批（当前用户是审批人且状态允许） */
  function canIApprove(approval: WorkflowApproval): boolean {
    return approval.approverId === auth.userId &&
      (approval.status === 'PENDING_APPROVAL' || approval.status === 'RESUBMITTED')
  }

  /** 是否可以撤回（发起人且状态允许） */
  function canIWithdraw(approval: WorkflowApproval): boolean {
    return approval.submitterId === auth.userId &&
      (approval.status === 'PENDING_APPROVAL' || approval.status === 'RETURNED_CORRECTION')
  }

  // ── 审批发起权校验 ──

  /** 当前用户是否有权发起指定审批类型 */
  function canInitiateApproval(actionType: ApprovalActionType): boolean {
    const meta = APPROVAL_ACTION_META[actionType]
    if (!meta) return false
    const roleCode = auth.roleCode
    if (!roleCode) return false
    if (['OWNER', 'PLATFORM_ADMIN'].includes(roleCode)) return true
    return meta.allowedInitiators.includes(roleCode)
  }

  // ── 模板查询 ──

  /** 获取阶段对应的任务模板 */
  function getStageTemplates(stageCode: string): TaskTemplate[] {
    void stageCode
    return []
  }

  /** 获取事项对应的任务模板 */
  function getMatterTemplates(matterCode: string): TaskTemplate[] {
    void matterCode
    return []
  }

  // ── 统计 computed ──

  const taskStats = computed(() => {
    const list = tasks?.value ?? []
    return {
      total: list.length,
      pending: list.filter(t => t.status === 'PENDING_ACCEPT').length,
      inProgress: list.filter(t => t.status === 'IN_PROGRESS' || t.status === 'PENDING_SUBMIT').length,
      pendingReview: list.filter(t => t.status === 'PENDING_REVIEW').length,
      returned: list.filter(t => t.status === 'RETURNED' || t.status === 'PENDING_CORRECTION').length,
      completed: list.filter(t => t.status === 'COMPLETED').length,
      overdue: list.filter(t => {
        if (!t.dueAt || isTaskTerminal(t.status)) return false
        return new Date(t.dueAt) < new Date()
      }).length,
    }
  })

  const approvalStats = computed(() => {
    const list = approvals?.value ?? []
    return {
      total: list.length,
      pending: list.filter(a => a.status === 'PENDING_APPROVAL' || a.status === 'RESUBMITTED').length,
      approved: list.filter(a => a.status === 'APPROVED').length,
      rejected: list.filter(a => a.status === 'REJECTED').length,
      returned: list.filter(a => a.status === 'RETURNED_CORRECTION').length,
    }
  })

  const myPendingTasks = computed(() =>
    (tasks?.value ?? []).filter(t => isMyTask(t) && !isTaskTerminal(t.status)),
  )

  const myPendingApprovals = computed(() =>
    (approvals?.value ?? []).filter(a => canIApprove(a)),
  )

  return {
    // 任务流
    canTransitionTask,
    nextTaskStatuses,
    isTaskTerminal,
    isMyTask,
    taskStats,
    myPendingTasks,
    // 审批流
    canTransitionApproval,
    nextApprovalStatuses,
    isApprovalTerminal,
    canIApprove,
    canIWithdraw,
    canInitiateApproval,
    approvalStats,
    myPendingApprovals,
    // 模板
    getStageTemplates,
    getMatterTemplates,
  }
}
