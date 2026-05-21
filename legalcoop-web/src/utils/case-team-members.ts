import { permApi, type CaseMemberDTO } from '../api/permission'
import type { CaseRoleCode } from '../types/permission'

const CASE_TEAM_MANAGED_ROLES = new Set<CaseRoleCode>(['CASE_LEAD_LAWYER', 'CASE_ASSISTANT'])

function normalizeUserId(value: unknown): string {
  return String(value || '').trim()
}

export function normalizeCaseTeamUserIds(rawValues: unknown, excludedValues: unknown[] = []): string[] {
  const values = Array.isArray(rawValues) ? rawValues : [rawValues]
  const excluded = new Set(excludedValues.map((value) => normalizeUserId(value)).filter(Boolean))

  return Array.from(
    new Set(values.map((value) => normalizeUserId(value)).filter((value) => value && !excluded.has(value))),
  )
}

export function deriveCaseTeamAssignments(caseMembers: CaseMemberDTO[]) {
  const normalizedMembers = Array.isArray(caseMembers) ? caseMembers : []
  const leadLawyerId = normalizeUserId(
    normalizedMembers.find((member) => member.roleCode === 'CASE_LEAD_LAWYER')?.userId,
  ) || null

  return {
    leadLawyerId,
    assistantLawyerIds: normalizeCaseTeamUserIds(
      normalizedMembers
        .filter((member) => member.roleCode === 'CASE_ASSISTANT')
        .map((member) => member.userId),
      [leadLawyerId],
    ),
  }
}

export async function syncCaseTeamAssignments(
  caseId: string,
  currentMembers: CaseMemberDTO[],
  desired: {
    leadLawyerId?: string | null
    assistantLawyerIds?: string[]
  },
) {
  const desiredLeadLawyerId = normalizeUserId(desired.leadLawyerId)
  const desiredAssistantIds = normalizeCaseTeamUserIds(desired.assistantLawyerIds || [], [desiredLeadLawyerId])
  const desiredRoleByUserId = new Map<string, CaseRoleCode>()

  if (desiredLeadLawyerId) {
    desiredRoleByUserId.set(desiredLeadLawyerId, 'CASE_LEAD_LAWYER')
  }
  for (const assistantId of desiredAssistantIds) {
    desiredRoleByUserId.set(assistantId, 'CASE_ASSISTANT')
  }

  const normalizedCurrentMembers = Array.isArray(currentMembers) ? currentMembers : []
  const currentMemberByUserId = new Map(
    normalizedCurrentMembers
      .map((member) => [normalizeUserId(member.userId), member] as const)
      .filter(([userId]) => !!userId),
  )
  const managedCurrentUserIds = normalizedCurrentMembers
    .filter((member) => CASE_TEAM_MANAGED_ROLES.has(member.roleCode))
    .map((member) => normalizeUserId(member.userId))
    .filter(Boolean)

  const affectedUserIds = Array.from(new Set([...managedCurrentUserIds, ...desiredRoleByUserId.keys()]))

  for (const userId of affectedUserIds) {
    const currentMember = currentMemberByUserId.get(userId) || null
    const desiredRole = desiredRoleByUserId.get(userId) || null
    const currentRole = currentMember?.roleCode || null
    const currentRoleIsManaged = !!currentRole && CASE_TEAM_MANAGED_ROLES.has(currentRole)

    if (currentRole === desiredRole) continue

    if (currentMember && !desiredRole && currentRoleIsManaged) {
      await permApi.removeCaseMember(caseId, currentMember.id)
      continue
    }

    if (!desiredRole) continue

    if (currentMember) {
      if (!currentRoleIsManaged) {
        continue
      }
      await permApi.updateCaseRole(caseId, currentMember.id, desiredRole)
      continue
    }

    await permApi.assignCaseRole(caseId, { userId, roleCode: desiredRole })
  }
}