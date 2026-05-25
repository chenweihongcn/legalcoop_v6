import type { CaseBattleCenterMemberDTO, CaseDetailDTO } from '../../../types/cases'
import { getCaseHandlingStatusLabel, getMainStatusLabel } from '../../../config/caseStageStatus'
import { getStageLabel } from '../../../config/caseTypeLabels'
import { resolveCurrentProcedureDisplayLabel } from '../../../utils/case-display-semantics'
import { normalizeSubjectRoleCode } from '../../../utils/subject-role-display'
import type { CaseSubjectRelation } from '../../../types/subjects'

export type WorkbenchBadgeTone = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'gray'

export interface WorkbenchAnchorSection {
  id: string
  label: string
  numberLabel: string
  icon?: string
}

export function toNumber(value: unknown): number {
  const num = Number(value ?? 0)
  return Number.isFinite(num) ? num : 0
}

export function formatMoney(value: unknown, fallback: string = ''): string {
  if (value === null || value === undefined) return fallback
  const normalized = typeof value === 'string' ? value.trim() : value
  if (normalized === '') return fallback
  const num = Number(normalized)
  if (!Number.isFinite(num)) return String(normalized)
  return `¥ ${num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatShortMoney(value: unknown, fallback: string = ''): string {
  if (value === null || value === undefined) return fallback
  const normalized = typeof value === 'string' ? value.trim() : value
  if (normalized === '') return fallback
  const num = Number(normalized)
  if (!Number.isFinite(num)) return fallback
  if (Math.abs(num) >= 100000000) return `¥ ${(num / 100000000).toFixed(2)}亿`
  if (Math.abs(num) >= 10000) return `¥ ${(num / 10000).toFixed(2)}万`
  return formatMoney(num, fallback)
}

export function formatDate(value?: string | null, fallback: string = ''): string {
  if (!value) return fallback
  const text = String(value).trim()
  if (!text) return fallback
  return text.length >= 10 ? text.slice(0, 10) : text
}

export function dash(value: unknown, fallback: string = ''): string {
  if (value === null || value === undefined) return fallback
  const text = String(value).trim()
  return text || fallback
}

export function pickText(...values: unknown[]): string {
  for (const value of values) {
    if (value === null || value === undefined) continue
    const text = String(value).trim()
    if (text) return text
  }
  return ''
}

export function parseObjectLike(value: unknown): Record<string, any> {
  if (!value) return {}
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch {
      return {}
    }
  }
  return {}
}

export function normalizeCodeLabel(raw?: string | null): string {
  const text = String(raw || '').trim()
  if (!text) return ''
  if (/^[A-Z0-9_]+$/.test(text)) return ''
  return text
}

export function caseStageLabel(detail: CaseDetailDTO | null): string {
  if (!detail) return '待识别'
  const currentProcedureLabel = resolveCurrentProcedureDisplayLabel(detail)
  if (currentProcedureLabel) return currentProcedureLabel
  const mainStatus = getMainStatusLabel(detail.mainStatusCode)
  if (mainStatus) return mainStatus
  const stageData = parseObjectLike(detail.stageData)
  const stageLabel = normalizeCodeLabel(stageData.stageLabel)
  if (stageLabel) return stageLabel
  if (detail.stageCode) return getStageLabel(String(detail.stageCode).toUpperCase())
  return '待识别'
}

export function caseStatusLabel(detail: CaseDetailDTO | null): string {
  if (!detail) return '待识别'
  return getCaseHandlingStatusLabel(detail.stageCode || '', detail.status, detail.mainStatusCode, detail.lifecycleStatus, detail.handlingStatus || undefined, detail.handlingStatusLabel || undefined)
}

export function riskTone(raw?: string | null): WorkbenchBadgeTone {
  const code = String(raw || '').trim().toUpperCase()
  if (code === 'HIGH') return 'danger'
  if (code === 'MEDIUM') return 'warning'
  if (code === 'LOW') return 'info'
  return 'gray'
}

export function riskLabel(raw?: string | null): string {
  const code = String(raw || '').trim().toUpperCase()
  if (code === 'HIGH') return '高风险'
  if (code === 'MEDIUM') return '中风险'
  if (code === 'LOW') return '低风险'
  if (code === 'NORMAL') return '常规关注'
  return dash(raw)
}

export function joinNames(items: string[], fallback: string = ''): string {
  const values = Array.from(new Set(items.map((item) => item.trim()).filter(Boolean)))
  if (!values.length) return fallback
  if (values.length <= 2) return values.join('、')
  return `${values.slice(0, 2).join('、')} 等 ${values.length} 位`
}

function normalizeTeamMemberRoleKey(member: CaseBattleCenterMemberDTO): string {
  const rawRoleKey = String(member.memberRoleKey || '').trim().toLowerCase()
  if (rawRoleKey) return rawRoleKey

  const rawLabel = String(member.roleLabel || '').trim()
  if (rawLabel === '负责人' || rawLabel === '主管律师') return 'manager'
  if (rawLabel === '主办律师') return 'lead'
  if (rawLabel === '诉讼律师') return 'litigation'
  if (rawLabel === '只读成员') return 'readonly'
  if (rawLabel === '案源成员') return 'member'
  if (['协办', '协办律师', '助理', '协作成员'].includes(rawLabel)) return 'assistant'

  const role = String(member.role || '').trim().toUpperCase()
  if (role === 'MANAGER') return 'manager'
  if (role === 'LITIGATOR') return 'litigation'
  if (role === 'ASSISTANT') return 'assistant'
  if (role === 'EXECUTOR' && rawLabel !== '主办律师') return 'readonly'
  if (role === 'EXECUTOR') return 'lead'
  return 'assistant'
}

function normalizeTeamMemberLabel(member: CaseBattleCenterMemberDTO): string {
  const roleKey = normalizeTeamMemberRoleKey(member)
  if (roleKey === 'owner' || roleKey === 'manager') return '主管律师'
  if (roleKey === 'lead') return '主办律师'
  if (roleKey === 'litigation') return '诉讼律师'
  if (roleKey === 'readonly') return '只读成员'
  if (roleKey === 'member') return '案源成员'
  return '协作成员'
}

function isSummaryCollaboratorMember(member: CaseBattleCenterMemberDTO): boolean {
  const roleKey = normalizeTeamMemberRoleKey(member)
  return roleKey === 'assistant' || roleKey === 'litigation'
}

export function summarizeCaseTeam(managerLawyer: unknown, teamMembers: CaseBattleCenterMemberDTO[] = []) {
  const normalizedMembers = Array.isArray(teamMembers) ? teamMembers : []
  const dedupeNames = (items: string[]) => Array.from(new Set(items.map((item) => item.trim()).filter(Boolean)))

  const managerNames = dedupeNames(normalizedMembers
    .filter((member) => normalizeTeamMemberLabel(member) === '主管律师')
    .map((member) => String(member.name || '').trim()))
  const leadNames = dedupeNames(normalizedMembers
    .filter((member) => normalizeTeamMemberLabel(member) === '主办律师')
    .map((member) => String(member.name || '').trim()))

  const managerLawyerName = joinNames(managerNames, pickText(managerLawyer))
  const managerIdentityNames = new Set([
    ...managerNames,
    managerLawyerName,
  ].map((item) => String(item || '').trim()).filter(Boolean))
  const primaryLawyer = joinNames(leadNames.filter((name) => !managerIdentityNames.has(name)))
  const excludedNames = new Set([
    ...managerNames,
    ...leadNames,
    primaryLawyer,
    managerLawyerName,
  ].map((item) => String(item || '').trim()).filter(Boolean))
  const collaboratorMembers = dedupeNames(normalizedMembers
    .filter((member) => {
      return isSummaryCollaboratorMember(member)
    })
    .map((member) => String(member.name || '').trim())
    .filter((name) => name && !excludedNames.has(name)))
  const collaboratorLabels = new Set(normalizedMembers
    .filter((member) => isSummaryCollaboratorMember(member) && collaboratorMembers.includes(String(member.name || '').trim()))
    .map((member) => normalizeTeamMemberLabel(member)))
  const collaboratorLabel = collaboratorMembers.length === 0
    ? ''
    : collaboratorLabels.size === 1
      ? Array.from(collaboratorLabels)[0]
      : '协作成员'

  return {
    managerLawyer: managerLawyerName,
    primaryLawyer,
    collaboratorMembers: joinNames(collaboratorMembers),
    collaboratorLabel,
  }
}

export function subjectRoleCode(subject: CaseSubjectRelation): string {
  return normalizeSubjectRoleCode(String(
    (subject as any).procedureRoleCode
    || (subject as any).caseRoleCode
    || (subject as any).roleCode
    || (subject as any).roleInCase
    || (subject as any).role
    || ''
  ).trim().toUpperCase())
}

export function subjectName(subject: CaseSubjectRelation): string {
  return pickText((subject as any).subjectName, (subject as any).name, (subject as any).subject?.name)
}

export function subjectTypeLabel(raw?: string | null): string {
  const code = String(raw || '').trim().toUpperCase()
  if (code === 'NATURAL_PERSON') return '自然人'
  if (code === 'LEGAL_PERSON') return '企业法人'
  if (code === 'UNINCORPORATED_ORG') return '非法人组织'
  return dash(raw)
}

export function measureTypeLabel(raw?: string | null): string {
  const code = String(raw || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    FREEZE_BANK: '银行冻结',
    FREEZE_PROPERTY: '财产冻结',
    SEIZURE: '查封',
    DETENTION: '扣押',
    RESTRICT_EXIT: '限制出境',
    RESTRICT_SPEND: '限制高消费',
    GARNISHMENT: '扣划',
    AUCTION: '司法拍卖',
    SEARCH: '调查搜查',
    CREDIT_PUNISHMENT: '纳入失信',
    OTHER: '其他措施',
  }
  return labels[code] || dash(raw)
}

export function measureStatusLabel(raw?: string | null): string {
  const code = String(raw || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    DRAFTED: '草拟中',
    APPLIED: '已申请',
    APPROVED: '已批准',
    EXECUTED: '已执行',
    EFFECTIVE: '生效中',
    RENEWAL_APPLIED: '续期中',
    DISPOSED: '已处置',
    REJECTED: '已驳回',
    SUSPENDED: '已中止',
  }
  return labels[code] || dash(raw)
}

export function measureStatusTone(raw?: string | null): WorkbenchBadgeTone {
  const code = String(raw || '').trim().toUpperCase()
  if (code === 'EXECUTED' || code === 'EFFECTIVE' || code === 'DISPOSED') return 'success'
  if (code === 'APPLIED' || code === 'APPROVED' || code === 'RENEWAL_APPLIED') return 'primary'
  if (code === 'REJECTED' || code === 'SUSPENDED') return 'danger'
  return 'gray'
}

export function documentStatusTone(raw?: string | null): WorkbenchBadgeTone {
  const code = String(raw || '').trim().toUpperCase()
  if (['ARCHIVED', 'FILED', 'ACTIVE', 'VALID'].includes(code)) return 'success'
  if (['PENDING', 'DRAFT'].includes(code)) return 'warning'
  if (['REJECTED', 'INVALID'].includes(code)) return 'danger'
  return 'gray'
}

export function taskStatusTone(raw?: string | null): WorkbenchBadgeTone {
  const code = String(raw || '').trim().toUpperCase()
  if (['COMPLETED', 'DONE', 'CLOSED'].includes(code)) return 'success'
  if (['IN_PROGRESS', 'ACTIVE', 'WORKING', 'STARTED', 'PROCESSING', 'REVIEWING'].includes(code)) return 'primary'
  if (['OVERDUE', 'REJECTED', 'CANCELLED'].includes(code)) return 'danger'
  if (['PENDING', 'PENDING_REVIEW'].includes(code)) return 'warning'
  return 'gray'
}

export function priorityTone(raw?: string | null): WorkbenchBadgeTone {
  const code = String(raw || '').trim().toUpperCase()
  if (code === 'URGENT') return 'danger'
  if (code === 'HIGH') return 'warning'
  if (code === 'MEDIUM') return 'info'
  return 'gray'
}