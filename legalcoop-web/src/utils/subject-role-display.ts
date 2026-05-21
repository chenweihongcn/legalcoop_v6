const ROLE_ALIAS_MAP: Record<string, string> = {
  CLIENT: 'CLIENT',
  APPLICANT: 'APPLICANT_EXECUTION',
  PLAINTIFF: 'APPLICANT_EXECUTION',
  APPLICANT_EXECUTION: 'APPLICANT_EXECUTION',
  RESPONDENT: 'RESPONDENT',
  DEFENDANT: 'RESPONDENT',
  DEBTOR: 'PERSON_SUBJECT_TO_EXECUTION',
  PERSON_SUBJECT_TO_EXECUTION: 'PERSON_SUBJECT_TO_EXECUTION',
  THIRD_PARTY: 'THIRD_PARTY',
  OUTSIDER: 'OUTSIDER',
  GUARANTOR: 'GUARANTOR',
  SURETY: 'SURETY',
  MORTGAGOR: 'MORTGAGOR',
  PLEDGOR: 'PLEDGOR',
  LEGAL_REP: 'LEGAL_REPRESENTATIVE_IN_CASE',
  LEGAL_REPRESENTATIVE_IN_CASE: 'LEGAL_REPRESENTATIVE_IN_CASE',
  ACTUAL_CONTROLLER: 'ACTUAL_CONTROLLER',
  BENEFICIAL_OWNER: 'BENEFICIAL_OWNER',
  SPOUSE: 'SPOUSE',
  CLUE_RELATED_PERSON: 'CLUE_RELATED_PERSON',
  RELATED: 'RELATED_PERSON',
  RELATED_PERSON: 'RELATED_PERSON',
}

export const SUBJECT_ROLE_CN_LABELS: Record<string, string> = {
  CLIENT: '委托人',
  APPLICANT_EXECUTION: '申请执行人',
  RESPONDENT: '被执行人',
  PERSON_SUBJECT_TO_EXECUTION: '被执行人（法院）',
  THIRD_PARTY: '第三人',
  OUTSIDER: '案外人',
  GUARANTOR: '担保人',
  SURETY: '保证人',
  MORTGAGOR: '抵押人',
  PLEDGOR: '出质人',
  LEGAL_REPRESENTATIVE_IN_CASE: '法定代表人',
  ACTUAL_CONTROLLER: '实际控制人',
  BENEFICIAL_OWNER: '受益所有人',
  SPOUSE: '被执行人配偶',
  CLUE_RELATED_PERSON: '线索关联人',
  RELATED_PERSON: '关联人',
}

export function normalizeSubjectRoleCode(rawRoleCode?: string | null): string {
  const raw = String(rawRoleCode || '').trim().toUpperCase()
  if (!raw) return ''
  return ROLE_ALIAS_MAP[raw] || raw
}

export function formatSubjectRole(rawRoleCode?: string | null, options?: { fallback?: string; warnUnknown?: boolean }): string {
  const normalized = normalizeSubjectRoleCode(rawRoleCode)
  if (!normalized) {
    return options?.fallback || '未识别角色'
  }

  const label = SUBJECT_ROLE_CN_LABELS[normalized]
  if (label) {
    return label
  }

  if (options?.warnUnknown !== false && import.meta.env.DEV) {
    console.warn('[subject-role] unrecognized role code:', rawRoleCode)
  }
  return options?.fallback || '未识别角色'
}

export const CASE_ROLE_CONVERT_TARGET_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'APPLICANT_EXECUTION', label: SUBJECT_ROLE_CN_LABELS.APPLICANT_EXECUTION ?? '申请执行人' },
  { value: 'RESPONDENT', label: SUBJECT_ROLE_CN_LABELS.RESPONDENT ?? '被执行人' },
  { value: 'PERSON_SUBJECT_TO_EXECUTION', label: SUBJECT_ROLE_CN_LABELS.PERSON_SUBJECT_TO_EXECUTION ?? '被执行人（法院）' },
  { value: 'THIRD_PARTY', label: SUBJECT_ROLE_CN_LABELS.THIRD_PARTY ?? '第三人' },
  { value: 'GUARANTOR', label: SUBJECT_ROLE_CN_LABELS.GUARANTOR ?? '担保人' },
  { value: 'RELATED_PERSON', label: SUBJECT_ROLE_CN_LABELS.RELATED_PERSON ?? '关联人' },
]
