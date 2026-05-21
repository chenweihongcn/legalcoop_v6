<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  TASK_FLOW_STATUS_META,
  TASK_TRANSITIONS,
  APPROVAL_FLOW_STATUS_META,
  APPROVAL_ACTION_META,
  TASK_TYPE_META,
  TASK_PRIORITY_META,
  TASK_SOURCE_LABELS,
  WORKFLOW_PANEL_TABS,
  WORKFLOW_AUDIT_LABELS,
  type WorkflowPanelTab,
  type TaskFlowStatus,
  type ApprovalFlowStatus,
  type ApprovalActionType,
  type WorkflowAuditEntry,
  type WorkflowOverview,
} from '../types/workflow'
import { workflowAuditApi, workflowOverviewApi } from '../api/workflow'
import { dictApi } from '../api/dictionary'
import type {
  StageTaskTemplateDictItem,
  TransitionRuleDictItem,
  CaseStatusDictItem,
  MainMatterDictItem,
  StandardMatterDictItem,
} from '../types/dictionary'

type WorkflowAuditEntryView = {
  id: string
  targetId: string
  targetType: 'TASK' | 'APPROVAL' | 'UNKNOWN'
  targetTypeLabel: string
  caseId: string
  action?: string
  actionLabel: string
  operatorId: string
  operatorName: string
  detail: string
  fromStatus?: string
  toStatus?: string
  createdAt: string
}

const activeTab = ref<WorkflowPanelTab>('TASK_FLOW')
const loading = ref(false)
const overview = ref<WorkflowOverview | null>(null)
const auditEntries = ref<WorkflowAuditEntryView[]>([])
const auditFilter = ref<'ALL' | 'TASK' | 'APPROVAL'>('ALL')
const dictLoadError = ref('')
const stageTaskTemplates = ref<StageTaskTemplateDictItem[]>([])
const transitionRules = ref<TransitionRuleDictItem[]>([])
const caseStatusItems = ref<CaseStatusDictItem[]>([])
const mainMatters = ref<MainMatterDictItem[]>([])
const panelKeyword = ref('')
const panelScopeFilter = ref('ALL')
const panelOwnerFilter = ref('ALL')

const TASK_STATE_NOTES: Record<TaskFlowStatus, string> = {
  PENDING_ACCEPT: '任务已生成，等待责任人接收后正式开工。',
  IN_PROGRESS: '任务正在执行，是团队当前重点推进区间。',
  PENDING_SUBMIT: '执行结果已具备，等待责任人正式提交。',
  PENDING_REVIEW: '任务已提交，等待上级或审核人确认。',
  RETURNED: '任务被退回，需要补材料或重做后再推进。',
  PENDING_CORRECTION: '已收到退回意见，正处于补正准备阶段。',
  COMPLETED: '任务闭环完成，可作为阶段推进依据。',
  CLOSED: '因上游变化结束，不再继续推进。',
  CANCELLED: '任务被主动取消，不再纳入执行链。',
}

const APPROVAL_STATUS_NOTES: Record<ApprovalFlowStatus, string> = {
  DRAFT: '动作还在草拟阶段，尚未正式进入授权链。',
  PENDING_APPROVAL: '审批正在等待授权人处理，是关键待办。',
  APPROVED: '审批通过，后续动作可以继续执行。',
  REJECTED: '审批被否决，当前路径原则上结束。',
  RETURNED_CORRECTION: '方向可行，但材料或理由需要补正。',
  RESUBMITTED: '补正后重新提交，等待再次审批。',
  EXPIRED: '因案件变化失效，原审批不再继续。',
  WITHDRAWN: '由发起人主动撤回，不再进入审批。',
}

const RISK_LEVEL_LABELS: Record<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL', string> = {
  LOW: '低风险',
  MEDIUM: '中风险',
  HIGH: '高风险',
  CRITICAL: '关键风险',
}

const ROLE_LABELS: Record<string, string> = {
  LEAD_LAWYER: '主办律师',
  ASSOCIATE_LAWYER: '协办律师',
  ASSISTANT: '律师助理',
  TEAM_LEAD: '团队负责人',
  TEAM_ADMIN: '团队管理员',
  OWNER: '团队所有者',
  LITIGATION_LAWYER: '诉讼律师',
  FINANCE_OFFICER: '财务专员',
}

const BLOCK_MODE_LABELS: Record<'NONE' | 'SOFT' | 'HARD', string> = {
  NONE: '不阻断',
  SOFT: '软阻断',
  HARD: '硬阻断',
}

const TASK_CATEGORY_LABELS: Record<string, string> = {
  material: '材料类',
  submit: '提交类',
  execution: '执行类',
  investigation: '调查类',
  follow_up: '跟进类',
  archive: '归档类',
  other: '其他',
}

function mapStandardMatterToMainMatter(item: StandardMatterDictItem): MainMatterDictItem {
  return {
    id: item.matterCode,
    code: item.matterCode,
    name: item.nameZh,
    description: item.description,
    icon: '',
    groupCode: item.categoryCode,
    groupLabel: item.categoryNameZh || item.categoryCode,
    sortOrder: item.sortOrder,
    defaultSubCodes: [],
    applicableCaseTypes: [],
    status: item.status,
    builtIn: item.builtIn,
    createdAt: item.createdAt || '',
    updatedAt: item.updatedAt || '',
  }
}

function normalizeAuditEntry(entry: WorkflowAuditEntry & Record<string, any>, index: number): WorkflowAuditEntryView {
  const actionCode = String(entry.action || entry.actionCode || entry.action_code || '').trim().toUpperCase()
  const explicitTargetType = String(entry.targetType || entry.target_type || '').trim().toUpperCase()

  let targetType: WorkflowAuditEntryView['targetType'] = 'UNKNOWN'
  if (explicitTargetType === 'TASK' || actionCode.startsWith('TASK_')) {
    targetType = 'TASK'
  } else if (explicitTargetType === 'APPROVAL' || actionCode.startsWith('APPROVAL_')) {
    targetType = 'APPROVAL'
  }

  return {
    id: String(entry.id || entry.auditId || `audit-${index}`),
    targetId: String(entry.targetId || entry.target_id || ''),
    targetType,
    targetTypeLabel: targetType === 'TASK' ? '任务' : targetType === 'APPROVAL' ? '审批' : '未标注类型',
    caseId: String(entry.caseId || entry.case_id || ''),
    action: actionCode || undefined,
    actionLabel: actionCode
      ? (WORKFLOW_AUDIT_LABELS[actionCode as keyof typeof WORKFLOW_AUDIT_LABELS] || actionCode)
      : '未标注动作',
    operatorId: String(entry.operatorId || entry.operator_id || entry.actor_user_id || 'system'),
    operatorName: String(entry.operatorName || entry.operator_name || entry.actor_user_id || '系统'),
    detail: String(entry.detail || entry.summary || entry.reason || '无额外详情'),
    fromStatus: entry.fromStatus || entry.from_status || undefined,
    toStatus: entry.toStatus || entry.to_status || undefined,
    createdAt: String(entry.createdAt || entry.created_at || ''),
  }
}

async function loadOverview() {
  loading.value = true
  try {
    overview.value = await workflowOverviewApi.get()
  } catch {
    overview.value = {
      taskStats: { total: 0, pending: 0, inProgress: 0, completed: 0, overdue: 0, returned: 0 },
      approvalStats: { total: 0, pending: 0, approved: 0, rejected: 0, returned: 0, avgProcessHours: 0 },
      todayActivity: { tasksCreated: 0, tasksCompleted: 0, approvalsSubmitted: 0, approvalsProcessed: 0 },
    }
  } finally {
    loading.value = false
  }
}

async function loadAudit() {
  try {
    const params: Record<string, string> = {}
    if (auditFilter.value !== 'ALL') params.targetType = auditFilter.value
    const items = await workflowAuditApi.list({ ...params, pageNo: 1, pageSize: 50 }) as Array<WorkflowAuditEntry & Record<string, any>>
    auditEntries.value = items.map((entry, index) => normalizeAuditEntry(entry, index))
  } catch {
    auditEntries.value = []
  }
}

function switchTab(tab: WorkflowPanelTab) {
  activeTab.value = tab
  panelKeyword.value = ''
  panelScopeFilter.value = 'ALL'
  panelOwnerFilter.value = 'ALL'
  auditFilter.value = 'ALL'
  if (tab === 'EXECUTION_AUDIT') loadAudit()
}

function resetPanelFilters() {
  panelKeyword.value = ''
  panelScopeFilter.value = 'ALL'
  panelOwnerFilter.value = 'ALL'
  if (activeTab.value === 'EXECUTION_AUDIT') {
    auditFilter.value = 'ALL'
    loadAudit()
  }
}

function handlePanelScopeChange() {
  if (activeTab.value === 'EXECUTION_AUDIT') {
    auditFilter.value = panelScopeFilter.value as 'ALL' | 'TASK' | 'APPROVAL'
    loadAudit()
  }
}

async function refreshCurrentView() {
  if (activeTab.value === 'EXECUTION_AUDIT') {
    await loadAudit()
    return
  }
  await Promise.all([loadOverview(), loadDictBackedWorkflowData()])
}

async function loadDictBackedWorkflowData() {
  try {
    const [templates, rules, statuses, matters] = await Promise.all([
      dictApi.listStageTaskTemplates(),
      dictApi.listTransitionRules(),
      dictApi.listCaseStatusDict(),
      dictApi.listStandardMatters({ intakeOnly: true }),
    ])
    dictLoadError.value = ''
    stageTaskTemplates.value = templates
    transitionRules.value = rules
    caseStatusItems.value = statuses
    mainMatters.value = matters.map(mapStandardMatterToMainMatter)
  } catch (e: any) {
    dictLoadError.value = e?.response?.data?.message || e?.message || '工作流依赖字典加载失败，请稍后重试'
    stageTaskTemplates.value = []
    transitionRules.value = []
    caseStatusItems.value = []
    mainMatters.value = []
  }
}

onMounted(async () => {
  await Promise.all([loadOverview(), loadDictBackedWorkflowData()])
})

const taskStatusEntries = computed(() =>
  Object.entries(TASK_FLOW_STATUS_META) as [TaskFlowStatus, typeof TASK_FLOW_STATUS_META[TaskFlowStatus]][],
)

const approvalStatusEntries = computed(() =>
  Object.entries(APPROVAL_FLOW_STATUS_META) as [ApprovalFlowStatus, typeof APPROVAL_FLOW_STATUS_META[ApprovalFlowStatus]][],
)

const approvalActionEntries = computed(() =>
  Object.entries(APPROVAL_ACTION_META) as [ApprovalActionType, typeof APPROVAL_ACTION_META[ApprovalActionType]][],
)

const taskTypeEntries = computed(() =>
  Object.entries(TASK_TYPE_META) as [string, typeof TASK_TYPE_META[keyof typeof TASK_TYPE_META]][],
)

const stageTemplateEntries = computed<[string, StageTaskTemplateDictItem[]][]>(() =>
  Object.entries(
    stageTaskTemplates.value.reduce<Record<string, StageTaskTemplateDictItem[]>>((acc, item) => {
      if (!acc[item.mainStatusCode]) acc[item.mainStatusCode] = []
      acc[item.mainStatusCode]!.push(item)
      return acc
    }, {}),
  )
    .map(([statusCode, items]) => [
      statusCode,
      [...items].sort((a, b) => (a.sortNo || 0) - (b.sortNo || 0)),
    ] as [string, StageTaskTemplateDictItem[]]),
)

const matterTemplateEntries = computed(() =>
  [...mainMatters.value].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
)

const filteredAudit = computed(() => {
  if (auditFilter.value === 'ALL') return auditEntries.value
  return auditEntries.value.filter((entry) => entry.targetType === auditFilter.value)
})

const stageLabels = computed(() => {
  const map: Record<string, string> = {}
  caseStatusItems.value
    .filter((item) => item.dictType === 'MAIN_STATUS')
    .forEach((item) => {
      map[item.code] = item.name
    })
  return map
})

const activeTabMeta = computed(() =>
  (WORKFLOW_PANEL_TABS.find((tab) => tab.key === activeTab.value) ?? WORKFLOW_PANEL_TABS[0])!,
)

const roleOptionMap = computed(() => {
  const map = new Map<string, string>()
  approvalActionEntries.value.forEach(([, meta]) => {
    meta.allowedInitiators.forEach((roleCode) => {
      map.set(roleCode, getRolePlainLabel(roleCode))
    })
    map.set(meta.defaultApproverRole, getRolePlainLabel(meta.defaultApproverRole))
  })
  stageTaskTemplates.value.forEach((template) => {
    const roleCode = String(template.ownerRoleCode || '').trim()
    if (roleCode) map.set(roleCode, getRolePlainLabel(roleCode))
  })
  return Array.from(map.entries())
    .sort((left, right) => left[1].localeCompare(right[1], 'zh-CN'))
    .map(([value, label]) => ({ value, label }))
})

const taskFlowRows = computed(() =>
  taskStatusEntries.value.map(([code, meta]) => ({
    code,
    icon: meta.icon,
    label: meta.label,
    terminal: meta.terminal,
    nextLabels: TASK_TRANSITIONS[code].map((nextCode) => TASK_FLOW_STATUS_META[nextCode].label),
    note: TASK_STATE_NOTES[code],
  })),
)

const approvalActionRows = computed(() =>
  approvalActionEntries.value.map(([code, meta]) => ({
    code,
    icon: meta.icon,
    label: meta.label,
    riskLevel: meta.riskLevel,
    description: meta.description,
    initiatorCodes: meta.allowedInitiators,
    initiators: meta.allowedInitiators.map(getRolePlainLabel),
    defaultApproverCode: meta.defaultApproverRole,
    defaultApprover: getRolePlainLabel(meta.defaultApproverRole),
    followUpTaskLabel: meta.followUpTaskType ? getTaskTypeLabel(meta.followUpTaskType) : '无自动推送任务',
  })),
)

const templateRows = computed(() => {
  const stageRows = stageTemplateEntries.value.flatMap(([stageCode, templates]) =>
    templates.map((template) => ({
      id: String(template.id || `${stageCode}-${template.taskCode}`),
      scope: 'STAGE' as const,
      scopeLabel: '全流程阶段',
      bucket: stageLabels.value[stageCode] || stageCode,
      itemCode: template.taskCode,
      itemName: template.taskName,
      taskType: getTaskTypeLabel(template.taskType),
      ownerRoleCode: String(template.ownerRoleCode || '').trim(),
      ownerRole: getRolePlainLabel(template.ownerRoleCode),
      dueDays: template.defaultDueDays,
      requirement: template.requiredFlag ? '必做' : '选做',
      status: template.enabled === false ? '停用' : '启用',
      description: `${getTaskTypeLabel(template.taskType)} · ${getTaskCategoryLabel(template.taskCategory)}`,
      searchText: [stageLabels.value[stageCode] || stageCode, template.taskCode, template.taskName, template.ownerRoleCode].join(' '),
    })),
  )

  const matterRows = matterTemplateEntries.value.map((matter) => ({
    id: String(matter.code),
    scope: 'MATTER' as const,
    scopeLabel: '单一事项',
    bucket: matter.groupLabel || '事项目录',
    itemCode: matter.code,
    itemName: matter.name,
    taskType: '事项基线',
    ownerRoleCode: '',
    ownerRole: '由承办团队按实际分配',
    dueDays: null as number | null,
    requirement: matter.builtIn ? '内置' : '可扩展',
    status: getMatterStatusLabel(matter.status),
    description: matter.description || '用于单一事项案件的标准目录基线。',
    searchText: [matter.code, matter.name, matter.groupLabel, matter.description].join(' '),
  }))

  return [...stageRows, ...matterRows]
})

const flowRuleRows = computed(() =>
  transitionRules.value.map((rule) => ({
    id: `${rule.fromMainStatusCode}-${rule.toMainStatusCode}`,
    fromLabel: stageLabels.value[rule.fromMainStatusCode] || rule.fromMainStatusCode,
    toLabel: stageLabels.value[rule.toMainStatusCode] || rule.toMainStatusCode,
    blockMode: rule.blockMode,
    blockLabel: BLOCK_MODE_LABELS[rule.blockMode] || rule.blockMode,
    requiredTasks: rule.requiredTaskCodes || [],
    requiredTaskText: (rule.requiredTaskCodes || []).length ? (rule.requiredTaskCodes || []).join('、') : '无前置任务',
    messageTemplate: rule.messageTemplate || '未设置额外提示语',
    searchText: [
      stageLabels.value[rule.fromMainStatusCode] || rule.fromMainStatusCode,
      stageLabels.value[rule.toMainStatusCode] || rule.toMainStatusCode,
      rule.blockMode,
      ...(rule.requiredTaskCodes || []),
      rule.messageTemplate || '',
    ].join(' '),
  })),
)

const panelScopeLabel = computed(() => {
  if (activeTab.value === 'TASK_FLOW') return '状态分组'
  if (activeTab.value === 'APPROVAL_FLOW') return '风险等级'
  if (activeTab.value === 'TASK_TEMPLATES') return '模板范围'
  if (activeTab.value === 'FLOW_RULES') return '阻断等级'
  return '审计类型'
})

const panelScopeOptions = computed(() => {
  if (activeTab.value === 'TASK_FLOW') {
    return [
      { value: 'ALL', label: '全部状态' },
      { value: 'ACTIVE', label: '仅进行态' },
      { value: 'TERMINAL', label: '仅终态' },
    ]
  }
  if (activeTab.value === 'APPROVAL_FLOW') {
    return [
      { value: 'ALL', label: '全部风险' },
      { value: 'LOW', label: '低风险' },
      { value: 'MEDIUM', label: '中风险' },
      { value: 'HIGH', label: '高风险' },
      { value: 'CRITICAL', label: '关键风险' },
    ]
  }
  if (activeTab.value === 'TASK_TEMPLATES') {
    return [
      { value: 'ALL', label: '全部模板' },
      { value: 'STAGE', label: '全流程阶段' },
      { value: 'MATTER', label: '单一事项' },
    ]
  }
  if (activeTab.value === 'FLOW_RULES') {
    return [
      { value: 'ALL', label: '全部规则' },
      { value: 'NONE', label: '不阻断' },
      { value: 'SOFT', label: '软阻断' },
      { value: 'HARD', label: '硬阻断' },
    ]
  }
  return [
    { value: 'ALL', label: '全部审计' },
    { value: 'TASK', label: '任务' },
    { value: 'APPROVAL', label: '审批' },
  ]
})

const panelOwnerLabel = computed(() => {
  if (activeTab.value === 'APPROVAL_FLOW') return '审批岗位'
  if (activeTab.value === 'TASK_TEMPLATES') return '责任岗位'
  if (activeTab.value === 'FLOW_RULES') return '前置要求'
  if (activeTab.value === 'EXECUTION_AUDIT') return '操作人'
  return '衔接口径'
})

const panelOwnerOptions = computed(() => {
  if (activeTab.value === 'APPROVAL_FLOW' || activeTab.value === 'TASK_TEMPLATES') {
    return [{ value: 'ALL', label: '全部岗位' }, ...roleOptionMap.value]
  }
  if (activeTab.value === 'FLOW_RULES') {
    return [
      { value: 'ALL', label: '全部规则' },
      { value: 'HAS_TASKS', label: '含前置任务' },
      { value: 'NO_TASKS', label: '无前置任务' },
    ]
  }
  if (activeTab.value === 'EXECUTION_AUDIT') {
    const operatorMap = new Map<string, string>()
    auditEntries.value.forEach((entry) => {
      const operatorId = String(entry.operatorId || '').trim()
      const operatorName = String(entry.operatorName || entry.operatorId || '').trim()
      if (operatorId) operatorMap.set(operatorId, operatorName)
    })
    return [
      { value: 'ALL', label: '全部操作人' },
      ...Array.from(operatorMap.entries())
        .sort((left, right) => left[1].localeCompare(right[1], 'zh-CN'))
        .map(([value, label]) => ({ value, label })),
    ]
  }
  return [
    { value: 'ALL', label: '全部口径' },
    { value: 'HAS_NEXT', label: '有后续流转' },
    { value: 'NO_NEXT', label: '无后续流转' },
  ]
})

const panelSearchPlaceholder = computed(() => {
  if (activeTab.value === 'TASK_FLOW') return '搜索状态名称或系统标识'
  if (activeTab.value === 'APPROVAL_FLOW') return '搜索审批动作、说明或系统标识'
  if (activeTab.value === 'TASK_TEMPLATES') return '搜索阶段、事项、模板名或任务编码'
  if (activeTab.value === 'FLOW_RULES') return '搜索起止阶段、提示语或前置任务'
  return '搜索操作、详情或对象标识'
})

const filteredTaskFlowRows = computed(() => {
  const keyword = normalizeKeyword(panelKeyword.value)
  return taskFlowRows.value.filter((row) => {
    if (panelScopeFilter.value === 'ACTIVE' && row.terminal) return false
    if (panelScopeFilter.value === 'TERMINAL' && !row.terminal) return false
    if (panelOwnerFilter.value === 'HAS_NEXT' && !row.nextLabels.length) return false
    if (panelOwnerFilter.value === 'NO_NEXT' && row.nextLabels.length) return false
    if (!keyword) return true
    return normalizeKeyword([row.code, row.label, row.note, row.nextLabels.join(' ')].join(' ')).includes(keyword)
  })
})

const filteredApprovalActionRows = computed(() => {
  const keyword = normalizeKeyword(panelKeyword.value)
  return approvalActionRows.value.filter((row) => {
    if (panelScopeFilter.value !== 'ALL' && row.riskLevel !== panelScopeFilter.value) return false
    if (panelOwnerFilter.value !== 'ALL' && row.defaultApproverCode !== panelOwnerFilter.value && !row.initiatorCodes.includes(panelOwnerFilter.value)) return false
    if (!keyword) return true
    return normalizeKeyword([
      row.code,
      row.label,
      row.description,
      row.defaultApproverCode,
      row.initiatorCodes.join(' '),
      row.followUpTaskLabel,
    ].join(' ')).includes(keyword)
  })
})

const filteredTemplateRows = computed(() => {
  const keyword = normalizeKeyword(panelKeyword.value)
  return templateRows.value.filter((row) => {
    if (panelScopeFilter.value !== 'ALL' && row.scope !== panelScopeFilter.value) return false
    if (panelOwnerFilter.value !== 'ALL' && row.ownerRoleCode !== panelOwnerFilter.value) return false
    if (!keyword) return true
    return normalizeKeyword(row.searchText).includes(keyword)
  })
})

const filteredFlowRuleRows = computed(() => {
  const keyword = normalizeKeyword(panelKeyword.value)
  return flowRuleRows.value.filter((row) => {
    if (panelScopeFilter.value !== 'ALL' && row.blockMode !== panelScopeFilter.value) return false
    if (panelOwnerFilter.value === 'HAS_TASKS' && !row.requiredTasks.length) return false
    if (panelOwnerFilter.value === 'NO_TASKS' && row.requiredTasks.length) return false
    if (!keyword) return true
    return normalizeKeyword(row.searchText).includes(keyword)
  })
})

const filteredAuditRows = computed(() => {
  const keyword = normalizeKeyword(panelKeyword.value)
  return filteredAudit.value.filter((entry) => {
    if (panelOwnerFilter.value !== 'ALL' && entry.operatorId !== panelOwnerFilter.value) return false
    if (!keyword) return true
    return normalizeKeyword([
      entry.targetId,
      entry.operatorName,
      entry.actionLabel,
      entry.detail,
      entry.fromStatus || '',
      entry.toStatus || '',
    ].join(' ')).includes(keyword)
  })
})

const panelMetrics = computed(() => {
  if (activeTab.value === 'TASK_FLOW') {
    const terminalCount = taskFlowRows.value.filter((row) => row.terminal).length
    return [
      { label: '状态节点', value: String(taskFlowRows.value.length), note: `终态 ${terminalCount} 个` },
      { label: '进行态', value: String(taskFlowRows.value.length - terminalCount), note: '可继续流转' },
      { label: '任务类型', value: String(taskTypeEntries.value.length), note: '覆盖执行动作' },
    ]
  }
  if (activeTab.value === 'APPROVAL_FLOW') {
    const highRiskCount = approvalActionRows.value.filter((row) => ['HIGH', 'CRITICAL'].includes(row.riskLevel)).length
    return [
      { label: '审批状态', value: String(approvalStatusEntries.value.length), note: '构成授权链状态机' },
      { label: '审批动作', value: String(approvalActionRows.value.length), note: `高风险 ${highRiskCount} 项` },
      { label: '待决审批', value: String(overview.value?.approvalStats.pending ?? 0), note: '当前运行态积压' },
    ]
  }
  if (activeTab.value === 'TASK_TEMPLATES') {
    return [
      { label: '阶段模板', value: String(stageTaskTemplates.value.length), note: '全流程自动派发基线' },
      { label: '事项目录', value: String(matterTemplateEntries.value.length), note: '单一事项案件标准目录' },
      { label: '责任岗位', value: String(roleOptionMap.value.length), note: '模板默认承接角色' },
    ]
  }
  if (activeTab.value === 'FLOW_RULES') {
    return [
      { label: '规则条目', value: String(flowRuleRows.value.length), note: '阶段间流转校验' },
      { label: '硬阻断', value: String(flowRuleRows.value.filter((row) => row.blockMode === 'HARD').length), note: '必须满足前置条件' },
      { label: '软阻断', value: String(flowRuleRows.value.filter((row) => row.blockMode === 'SOFT').length), note: '允许提示后继续' },
    ]
  }
  return [
    { label: '审计记录', value: String(filteredAuditRows.value.length), note: '最近 50 条可追踪记录' },
    { label: '任务动作', value: String(auditEntries.value.filter((entry) => entry.targetType === 'TASK').length), note: '执行链留痕' },
    { label: '审批动作', value: String(auditEntries.value.filter((entry) => entry.targetType === 'APPROVAL').length), note: '授权链留痕' },
  ]
})

function getRiskPlainLabel(level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL') {
  return RISK_LEVEL_LABELS[level] || level
}

function getRolePlainLabel(roleCode?: string) {
  const code = String(roleCode || '').trim()
  if (!code) return '—'
  return ROLE_LABELS[code] || code
}

function getTaskTypeLabel(taskType?: string) {
  const key = String(taskType || '').trim()
  if (!key) return '—'
  return TASK_TYPE_META[key as keyof typeof TASK_TYPE_META]?.label || key
}

function getWorkflowStatusName(code?: string) {
  const key = String(code || '').trim()
  if (!key) return '—'
  if (stageLabels.value[key]) return stageLabels.value[key]
  const taskMeta = TASK_FLOW_STATUS_META[key as TaskFlowStatus]
  if (taskMeta) return taskMeta.label
  const approvalMeta = APPROVAL_FLOW_STATUS_META[key as ApprovalFlowStatus]
  if (approvalMeta) return approvalMeta.label
  return key
}

function getMatterStatusLabel(status?: string) {
  if (status === 'ENABLED') return '启用'
  if (status === 'DISABLED') return '停用'
  if (status === 'HISTORICAL') return '历史保留'
  return status || '-'
}

function getTaskCategoryLabel(category?: string) {
  const key = String(category || '').trim()
  if (!key) return '其他'
  return TASK_CATEGORY_LABELS[key] || key
}

function normalizeKeyword(value?: string) {
  return String(value || '').trim().toLowerCase()
}

function fmtTime(value?: string) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
}
</script>

<template>
  <div class="wf-manage theme-ops-density">
    <header class="page-header">
      <div class="page-header-main">
        <p class="page-eyebrow">流程与授权治理</p>
        <h1>任务审批流</h1>
        <p class="page-desc">
          面向团队负责人查看任务推进、审批授权、模板分发与执行留痕。页面按运营台口径组织，主信息优先中文展示，系统码只保留为辅助说明。
        </p>
      </div>
      <div class="page-header-side">
        <span class="page-side-label">当前治理分册</span>
        <strong class="page-side-title">{{ activeTabMeta.label }}</strong>
        <p class="page-side-note">{{ activeTabMeta.description }}</p>
      </div>
    </header>

    <p v-if="dictLoadError" class="msg-banner msg-banner-error">{{ dictLoadError }}</p>

    <section class="kpi-strip">
      <article class="kpi-card">
        <span class="kpi-label">在册任务</span>
        <strong class="kpi-value">{{ overview?.taskStats.total ?? 0 }}</strong>
        <span class="kpi-note">进行中 {{ overview?.taskStats.inProgress ?? 0 }} 个</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">待决审批</span>
        <strong class="kpi-value">{{ overview?.approvalStats.pending ?? 0 }}</strong>
        <span class="kpi-note">已处理 {{ overview?.todayActivity.approvalsProcessed ?? 0 }} 个</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">模板基线</span>
        <strong class="kpi-value">{{ stageTaskTemplates.length + matterTemplateEntries.length }}</strong>
        <span class="kpi-note">阶段模板 {{ stageTaskTemplates.length }} 条</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">流转规则</span>
        <strong class="kpi-value">{{ transitionRules.length }}</strong>
        <span class="kpi-note">硬阻断 {{ flowRuleRows.filter(row => row.blockMode === 'HARD').length }} 条</span>
      </article>
    </section>

    <nav class="tab-bar">
      <button
        v-for="tab in WORKFLOW_PANEL_TABS"
        :key="tab.key"
        :class="['tab-btn', activeTab === tab.key && 'tab-btn-active']"
        @click="switchTab(tab.key)"
      >
        <span class="tab-icon">{{ tab.icon }}</span>
        <span class="tab-copy">
          <span class="tab-label">{{ tab.label }}</span>
          <span class="tab-desc">{{ tab.description }}</span>
        </span>
      </button>
    </nav>

    <section class="filter-bar">
      <label class="filter-field">
        <span class="filter-label">{{ panelScopeLabel }}</span>
        <select v-model="panelScopeFilter" class="ops-input" @change="handlePanelScopeChange">
          <option v-for="option in panelScopeOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </label>
      <label class="filter-field">
        <span class="filter-label">{{ panelOwnerLabel }}</span>
        <select v-model="panelOwnerFilter" class="ops-input">
          <option v-for="option in panelOwnerOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </label>
      <label class="filter-search">
        <span class="filter-label">检索关键词</span>
        <input v-model="panelKeyword" class="ops-input" :placeholder="panelSearchPlaceholder" />
      </label>
      <div class="filter-actions">
        <button class="btn-secondary" @click="resetPanelFilters">重置</button>
        <button class="btn-secondary" :disabled="loading" @click="refreshCurrentView">刷新数据</button>
      </div>
    </section>

    <section class="section-intro">
      <div>
        <h2>{{ activeTabMeta.label }}</h2>
        <p class="page-desc">{{ activeTabMeta.description }}</p>
      </div>
      <div class="metric-cluster">
        <article v-for="metric in panelMetrics" :key="metric.label" class="metric-card">
          <span class="metric-label">{{ metric.label }}</span>
          <strong class="metric-value">{{ metric.value }}</strong>
          <span class="metric-note">{{ metric.note }}</span>
        </article>
      </div>
    </section>

    <section v-if="activeTab === 'TASK_FLOW'" class="tab-panel">
      <div v-if="filteredTaskFlowRows.length" class="ops-table-wrap">
        <table class="ops-table">
          <thead>
            <tr>
              <th>状态节点</th>
              <th>系统标识</th>
              <th>状态分组</th>
              <th>后续去向</th>
              <th>执行说明</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredTaskFlowRows" :key="row.code">
              <td>
                <div class="entity-cell">
                  <span class="entity-icon">{{ row.icon }}</span>
                  <div>
                    <div class="entity-title">{{ row.label }}</div>
                    <span class="cell-note">{{ row.terminal ? '终态节点' : '可继续流转' }}</span>
                  </div>
                </div>
              </td>
              <td class="mono-text">{{ row.code }}</td>
              <td>
                <span :class="['status-chip', row.terminal ? 'status-chip-terminal' : 'status-chip-active']">
                  {{ row.terminal ? '终态' : '进行态' }}
                </span>
              </td>
              <td>
                <div class="pill-group">
                  <span v-for="label in row.nextLabels" :key="`${row.code}-${label}`" class="summary-pill">{{ label }}</span>
                  <span v-if="!row.nextLabels.length" class="cell-note">无后续流转</span>
                </div>
              </td>
              <td>{{ row.note }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <section v-else class="empty-state">
        <h3>当前没有匹配的任务流节点</h3>
        <p>可以先重置筛选，再查看完整的任务状态机配置。</p>
      </section>

      <div class="support-grid">
        <article class="support-card">
          <h3>任务来源</h3>
          <div class="pill-group">
            <span v-for="(label, key) in TASK_SOURCE_LABELS" :key="key" class="summary-pill">{{ label }}</span>
          </div>
        </article>
        <article class="support-card">
          <h3>优先级口径</h3>
          <div class="pill-group">
            <span
              v-for="(meta, key) in TASK_PRIORITY_META"
              :key="key"
              class="priority-pill"
              :style="{ color: meta.color, borderColor: meta.color }"
            >
              {{ meta.label }} · 权重 {{ meta.weight }}
            </span>
          </div>
        </article>
      </div>
    </section>

    <section v-if="activeTab === 'APPROVAL_FLOW'" class="tab-panel">
      <div v-if="filteredApprovalActionRows.length" class="ops-table-wrap">
        <table class="ops-table">
          <thead>
            <tr>
              <th>审批动作</th>
              <th>风险等级</th>
              <th>默认审批人</th>
              <th>可发起岗位</th>
              <th>通过后动作</th>
              <th>动作说明</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredApprovalActionRows" :key="row.code">
              <td>
                <div class="entity-cell">
                  <span class="entity-icon">{{ row.icon }}</span>
                  <div>
                    <div class="entity-title">{{ row.label }}</div>
                    <span class="cell-note">系统标识：{{ row.code }}</span>
                  </div>
                </div>
              </td>
              <td>
                <span :class="['risk-chip', `risk-${row.riskLevel.toLowerCase()}`]">{{ getRiskPlainLabel(row.riskLevel) }}</span>
              </td>
              <td>{{ row.defaultApprover }}</td>
              <td>
                <div class="pill-group">
                  <span v-for="label in row.initiators" :key="`${row.code}-${label}`" class="summary-pill">{{ label }}</span>
                </div>
              </td>
              <td>{{ row.followUpTaskLabel }}</td>
              <td>{{ row.description }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <section v-else class="empty-state">
        <h3>当前没有匹配的审批动作</h3>
        <p>可以先重置筛选，再查看完整的授权动作目录。</p>
      </section>

      <div class="support-grid">
        <article class="support-card support-card-wide">
          <h3>审批状态总览</h3>
          <div class="status-legend-grid">
            <div v-for="[code, meta] in approvalStatusEntries" :key="code" class="status-legend-item">
              <div class="status-legend-title">{{ meta.icon }} {{ meta.label }}</div>
              <p class="status-legend-note">{{ APPROVAL_STATUS_NOTES[code] }}</p>
            </div>
          </div>
        </article>
      </div>
    </section>

    <section v-if="activeTab === 'TASK_TEMPLATES'" class="tab-panel">
      <div v-if="filteredTemplateRows.length" class="ops-table-wrap">
        <table class="ops-table">
          <thead>
            <tr>
              <th>模板范围</th>
              <th>所属阶段/目录</th>
              <th>模板/事项</th>
              <th>默认岗位</th>
              <th>交付节奏</th>
              <th>启用口径</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredTemplateRows" :key="row.id">
              <td>
                <span :class="['status-chip', row.scope === 'STAGE' ? 'status-chip-scope' : 'status-chip-matter']">{{ row.scopeLabel }}</span>
              </td>
              <td>{{ row.bucket }}</td>
              <td>
                <div class="entity-stack">
                  <div class="entity-title">{{ row.itemName }}</div>
                  <span class="cell-note">{{ row.itemCode }} · {{ row.taskType }}</span>
                  <span class="cell-note">{{ row.description }}</span>
                </div>
              </td>
              <td>{{ row.ownerRole }}</td>
              <td>{{ row.dueDays == null ? '按事项节奏处理' : `${row.dueDays} 天` }}</td>
              <td>
                <div class="pill-group">
                  <span class="summary-pill">{{ row.requirement }}</span>
                  <span class="summary-pill">{{ row.status }}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <section v-else class="empty-state">
        <h3>当前没有匹配的模板基线</h3>
        <p>可以先重置筛选，再查看阶段模板与单一事项目录。</p>
      </section>
    </section>

    <section v-if="activeTab === 'FLOW_RULES'" class="tab-panel">
      <div v-if="filteredFlowRuleRows.length" class="ops-table-wrap">
        <table class="ops-table">
          <thead>
            <tr>
              <th>起始阶段</th>
              <th>目标阶段</th>
              <th>阻断等级</th>
              <th>前置任务</th>
              <th>提示语</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredFlowRuleRows" :key="row.id">
              <td>{{ row.fromLabel }}</td>
              <td>{{ row.toLabel }}</td>
              <td>
                <span :class="['status-chip', `status-chip-${row.blockMode.toLowerCase()}`]">{{ row.blockLabel }}</span>
              </td>
              <td>{{ row.requiredTaskText }}</td>
              <td>{{ row.messageTemplate }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <section v-else class="empty-state">
        <h3>当前没有匹配的流转规则</h3>
        <p>可以先重置筛选，再查看全部主状态流转校验。</p>
      </section>

      <div class="support-grid support-grid-three">
        <article class="support-card">
          <h3>退回补正</h3>
          <p>方向可以，但材料或理由不完整。补齐后可重新提交。</p>
        </article>
        <article class="support-card">
          <h3>驳回</h3>
          <p>当前路径不成立，审批链终止，需要重新评估策略。</p>
        </article>
        <article class="support-card">
          <h3>重新分派</h3>
          <p>责任人需要调整时，任务返回待接收状态重新承接。</p>
        </article>
      </div>
    </section>

    <section v-if="activeTab === 'EXECUTION_AUDIT'" class="tab-panel">
      <div v-if="filteredAuditRows.length" class="ops-table-wrap">
        <table class="ops-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>类型</th>
              <th>操作</th>
              <th>操作人</th>
              <th>状态变化</th>
              <th>详情</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in filteredAuditRows" :key="entry.id">
              <td class="mono-text">{{ fmtTime(entry.createdAt) }}</td>
              <td>
                <span :class="['status-chip', entry.targetType === 'TASK' ? 'status-chip-task' : entry.targetType === 'APPROVAL' ? 'status-chip-approval' : 'status-chip-none']">
                  {{ entry.targetTypeLabel }}
                </span>
              </td>
              <td>{{ entry.actionLabel }}</td>
              <td>{{ entry.operatorName }}</td>
              <td>
                <span v-if="entry.fromStatus && entry.toStatus">{{ getWorkflowStatusName(entry.fromStatus) }} → {{ getWorkflowStatusName(entry.toStatus) }}</span>
                <span v-else class="cell-note">—</span>
              </td>
              <td>{{ entry.detail }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <section v-else class="empty-state">
        <h3>当前没有匹配的审计记录</h3>
        <p>可以先重置筛选，或点击刷新数据重新拉取最近 50 条留痕。</p>
      </section>
    </section>
  </div>
</template>

<style scoped>
:global(body) {
  background:
    radial-gradient(circle at top left, rgba(10, 102, 255, 0.08), transparent 24%),
    linear-gradient(180deg, #eef4ff 0%, #f5f8ff 26%, #f7f9ff 100%);
}

.wf-manage {
  display: grid;
  gap: var(--ops-space-4);
  padding: 28px 0 56px;
  color: var(--text-primary);
}

.page-header,
.kpi-card,
.tab-bar,
.filter-bar,
.section-intro,
.tab-panel,
.support-card,
.ops-table-wrap,
.empty-state,
.msg-banner,
.metric-card {
  background: var(--surface-container-lowest);
  border: 1px solid var(--border-default);
  box-shadow: var(--shadow-ambient);
  border-radius: var(--radius-medium);
}

.page-header,
.section-intro,
.filter-bar,
.tab-panel {
  padding: 18px 20px;
}

.page-header {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(260px, 360px);
  gap: 20px;
  align-items: start;
}

.page-header-main,
.page-header-side,
.support-card,
.empty-state {
  display: grid;
  gap: 8px;
}

.page-eyebrow,
.page-side-label,
.kpi-label,
.filter-label,
.metric-label {
  margin: 0;
  font: 600 12px/1.4 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-secondary);
}

.page-header h1,
.section-intro h2,
.empty-state h3 {
  margin: 0;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: var(--ops-letter-spacing-display);
  color: var(--text-primary);
}

.page-header h1 {
  font-size: 32px;
  line-height: 1.05;
}

.section-intro h2 {
  font-size: 22px;
}

.page-desc,
.page-side-note,
.kpi-note,
.cell-note,
.msg-banner,
.support-card p,
.status-legend-note,
.empty-state p {
  margin: 0;
  font: 400 13px/1.65 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-secondary);
}

.page-side-title,
.entity-title,
.metric-value,
.kpi-value,
.status-legend-title {
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  color: var(--text-primary);
}

.page-side-title {
  font-size: 20px;
  line-height: 1.1;
}

.msg-banner {
  padding: 12px 14px;
}

.msg-banner-error {
  background: #fff3f2;
  border-color: rgba(180, 35, 24, 0.12);
  color: #b42318;
}

.kpi-strip,
.metric-cluster,
.support-grid,
.status-legend-grid {
  display: grid;
  gap: var(--ops-space-3);
}

.kpi-strip {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.kpi-card {
  display: grid;
  gap: 10px;
  padding: 16px 18px;
}

.kpi-value,
.metric-value {
  font-size: 28px;
  line-height: 1;
}

.metric-note {
  font: 400 12px/1.5 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-secondary);
}

.tab-bar {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
  padding: 10px;
}

.tab-btn,
.btn-secondary {
  border-radius: var(--radius-default);
  border: 1px solid var(--border-default);
  background: var(--surface-container-lowest);
  cursor: pointer;
  transition: transform 120ms ease, box-shadow 120ms ease, border-color 120ms ease;
}

.tab-btn:hover,
.btn-secondary:hover {
  transform: translateY(-1px);
}

.tab-btn {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  gap: 10px;
  align-items: start;
  padding: 12px 14px;
  text-align: left;
}

.tab-btn-active {
  background: var(--button-primary-bg);
  border-color: transparent;
  color: #fff;
}

.tab-icon {
  font-size: 16px;
  line-height: 1.2;
}

.tab-copy {
  display: grid;
  gap: 2px;
}

.tab-label {
  font: 700 13px/1.35 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.tab-desc {
  font: 400 11px/1.5 'PingFang SC', 'Microsoft YaHei', sans-serif;
  opacity: 0.82;
}

.filter-bar {
  display: grid;
  grid-template-columns: minmax(180px, 220px) minmax(180px, 220px) minmax(260px, 1fr) auto;
  gap: var(--ops-space-3);
  align-items: end;
}

.filter-field,
.filter-search {
  display: grid;
  gap: 8px;
}

.ops-input {
  width: 100%;
  min-height: var(--control-height-default);
  padding: 0 12px;
  border-radius: var(--radius-default);
  border: 1px solid var(--border-default);
  background: var(--surface-container-lowest);
  color: var(--text-primary);
  font: 400 13px/1 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.ops-input:focus {
  outline: none;
  border-color: rgba(10, 102, 255, 0.4);
  box-shadow: 0 0 0 3px rgba(10, 102, 255, 0.08);
}

.filter-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.btn-secondary {
  min-height: var(--control-height-default);
  padding: 0 14px;
  font: 600 13px/1 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-primary);
}

.btn-secondary:disabled {
  opacity: 0.48;
  cursor: not-allowed;
  transform: none;
}

.section-intro {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(360px, 520px);
  gap: 16px;
  align-items: start;
}

.metric-cluster {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.metric-card {
  display: grid;
  gap: 8px;
  padding: 14px 16px;
}

.tab-panel {
  display: grid;
  gap: var(--ops-space-4);
}

.ops-table-wrap {
  overflow: auto;
}

.ops-table {
  width: 100%;
  min-width: 1020px;
  border-collapse: separate;
  border-spacing: 0;
}

.ops-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 12px 14px;
  background: var(--surface-container-lowest);
  text-align: left;
  font: 600 12px/1.4 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-secondary);
}

.ops-table tbody td {
  min-height: var(--row-height-dense);
  padding: 14px;
  border-top: 1px solid rgba(196, 197, 217, 0.2);
  vertical-align: top;
  font: 400 13px/1.55 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-primary);
}

.entity-cell {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 10px;
  align-items: start;
}

.entity-stack {
  display: grid;
  gap: 4px;
}

.entity-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: rgba(10, 102, 255, 0.08);
  font-size: 15px;
}

.entity-title {
  font: 700 14px/1.4 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.mono-text {
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
  font-size: 12px;
  color: var(--text-secondary);
}

.pill-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.summary-pill,
.priority-pill,
.status-chip,
.risk-chip {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  font: 600 11px/1 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.summary-pill {
  background: var(--surface-container-low);
  color: var(--text-secondary);
}

.priority-pill {
  border: 1px solid currentColor;
  background: rgba(255, 255, 255, 0.7);
}

.status-chip-active,
.status-chip-task,
.status-chip-scope {
  background: rgba(10, 102, 255, 0.12);
  color: var(--primary);
}

.status-chip-terminal,
.status-chip-matter,
.status-chip-none {
  background: rgba(88, 101, 121, 0.12);
  color: var(--text-secondary);
}

.status-chip-soft {
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
}

.status-chip-hard,
.status-chip-approval {
  background: rgba(180, 35, 24, 0.12);
  color: #b42318;
}

.risk-low {
  background: rgba(21, 115, 71, 0.12);
  color: #157347;
}

.risk-medium {
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
}

.risk-high {
  background: rgba(188, 92, 20, 0.12);
  color: #a84c10;
}

.risk-critical {
  background: rgba(180, 35, 24, 0.12);
  color: #b42318;
}

.support-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.support-grid-three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.support-card {
  padding: 16px 18px;
}

.support-card-wide {
  grid-column: 1 / -1;
}

.support-card h3,
.empty-state h3 {
  margin: 0;
  font: 700 16px/1.4 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-primary);
}

.status-legend-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.status-legend-item {
  display: grid;
  gap: 6px;
  padding: 12px 14px;
  border-radius: var(--radius-default);
  background: var(--surface-container-low);
}

.status-legend-title {
  font-size: 14px;
  line-height: 1.4;
}

.empty-state {
  padding: 24px 22px;
}

@media (max-width: 1180px) {
  .page-header,
  .section-intro {
    grid-template-columns: 1fr;
  }

  .kpi-strip,
  .metric-cluster,
  .support-grid-three,
  .status-legend-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .tab-bar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .filter-bar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 760px) {
  .wf-manage {
    gap: 12px;
    padding: 20px 0 40px;
  }

  .page-header,
  .filter-bar,
  .section-intro,
  .tab-panel {
    padding: 16px;
  }

  .page-header h1 {
    font-size: 26px;
  }

  .kpi-strip,
  .tab-bar,
  .filter-bar,
  .metric-cluster,
  .support-grid,
  .support-grid-three,
  .status-legend-grid {
    grid-template-columns: 1fr;
  }

  .filter-actions {
    width: 100%;
  }

  .btn-secondary {
    width: 100%;
    justify-content: center;
  }

  .ops-table {
    min-width: 760px;
  }
}
</style>