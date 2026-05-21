import apiClient from './client'
import type { ApiResponse } from '../types/graph'
import type {
  DictCategory,
  DictItemStatus,
  CaseStatusDictItem,
  CaseStatusDictType,
  StageFieldSchemaDictItem,
  StageTaskTemplateDictItem,
  TransitionRuleDictItem,
  StageMatterRuleDictItem,
  MatterCategoryDictItem,
  StandardMatterDictItem,
  StandardMatterCatalog,
  MainMatterDictItem,
  SubMatterDictItem,
  MatterComboRule,
  PropertyDictItem,
  ClueDictItem,
  ClueStandardCatalog,
  ClueExtensionItem,
  DictChangeLog,
  IdentityDictItem,
  StageGateDictItem,
  StageGateCheckResult,
  DictExportPayload,
  DictImportValidationResult,
  DictImportCommitResult,
  DictImportBatchDetail,
} from '../types/dictionary'

// ═══════════════════════════════════════════
// 字典体系 API
// ═══════════════════════════════════════════

function normalizeMatterCaseTypeToken(caseType?: string): string {
  const source = String(caseType || '').trim().toUpperCase()
  if (!source) return ''
  if (source.includes('MATTER_PROCESS') || source.includes('SINGLE_MATTER')) return 'MATTER_PROCESS'
  if (source.includes('STAGE_PROCESS')) return 'STAGE_PROCESS'
  if (source.includes('FULL_PROCESS')) return 'FULL_PROCESS'
  if (source === 'SINGLE' || source === 'MATTER_ONLY') return 'MATTER_PROCESS'
  return source
}

function normalizeApplicableCaseTypes(caseTypes?: string[] | null): string[] | undefined {
  if (!Array.isArray(caseTypes)) return undefined
  const normalized = caseTypes
    .map(value => value === '*' ? '*' : normalizeMatterCaseTypeToken(value))
    .filter(Boolean)

  if (!normalized.length) return []
  if (normalized.includes('*')) return ['*']
  return Array.from(new Set(normalized))
}

const STANDARD_MATTER_CATEGORY_ICON_MAP: Record<string, string> = {
  SMC_CONSULT: '💬',
  SMC_DOCUMENT: '📝',
  SMC_EVIDENCE: '🗂️',
  SMC_COMMUNICATION: '📨',
  SMC_ASSET_INVESTIGATION: '🔍',
  SMC_ASSET_PRESERVATION: '🛡️',
  SMC_ENFORCEMENT_FILING: '📌',
  SMC_ENFORCEMENT_CONTROL: '⛓️',
  SMC_ASSET_DISPOSAL: '🏷️',
  SMC_RECOVERY_DISTRIBUTION: '💸',
  SMC_REMEDY: '⚖️',
  SMC_POST_TERMINATION: '🔄',
  SMC_SPECIAL: '🧩',
}

function mapStandardMatterToMainMatter(item: StandardMatterDictItem): MainMatterDictItem {
  return {
    id: item.matterCode,
    code: item.matterCode,
    name: item.nameZh,
    description: item.description || '',
    icon: STANDARD_MATTER_CATEGORY_ICON_MAP[item.categoryCode] || '📋',
    groupCode: item.categoryCode,
    groupLabel: item.categoryNameZh || item.categoryCode,
    sortOrder: Number(item.sortOrder || 0),
    defaultSubCodes: [],
    applicableCaseTypes: item.intakeEnabled ? ['MATTER_PROCESS'] : [],
    status: item.status,
    builtIn: item.builtIn,
    createdAt: String(item.createdAt || ''),
    updatedAt: String(item.updatedAt || ''),
  }
}

function sortPropertySnapshotItems(left: PropertyDictItem, right: PropertyDictItem): number {
  return Number(left.sortOrder || 0) - Number(right.sortOrder || 0)
    || String(left.code || '').localeCompare(String(right.code || ''), 'zh-CN')
}

function assertNonEmptyArray<T>(items: T[] | undefined | null, label: string): T[] {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error(`${label}未初始化`)
  }
  return items
}

function assertStandardMatterCatalog(catalog: StandardMatterCatalog | undefined | null): StandardMatterCatalog {
  if (!catalog || !Array.isArray(catalog.categories) || !Array.isArray(catalog.items)
    || catalog.categories.length === 0 || catalog.items.length === 0) {
    throw new Error('平台标准事项目录未初始化')
  }
  return catalog
}

function assertClueStandardCatalog(catalog: ClueStandardCatalog | undefined | null): ClueStandardCatalog {
  if (!catalog || !Array.isArray(catalog.categories) || !Array.isArray(catalog.types)
    || catalog.categories.length === 0 || catalog.types.length === 0) {
    throw new Error('平台标准线索目录未初始化')
  }
  return catalog
}

function normalizePropertyFlatItems(items: unknown): PropertyDictItem[] {
  if (!Array.isArray(items)) return []
  return items
    .map(item => {
      const raw = item as Partial<PropertyDictItem> & Record<string, unknown>
      const code = String(raw.code || '').trim()
      const name = String(raw.name || '').trim()
      if (!code || !name) return null
      const parentCode = raw.parentCode == null ? null : String(raw.parentCode || '').trim() || null
      const level = Number(raw.level) === 2 || parentCode ? 2 : 1
      return {
        id: String(raw.id || code),
        code,
        name,
        description: String(raw.description || ''),
        icon: String(raw.icon || ''),
        level,
        parentCode,
        sortOrder: Number(raw.sortOrder || 0),
        isCommon: !!raw.isCommon,
        status: (String(raw.status || 'ENABLED').trim().toUpperCase() as DictItemStatus) || 'ENABLED',
        builtIn: raw.builtIn !== false,
        createdAt: String(raw.createdAt || ''),
        updatedAt: String(raw.updatedAt || ''),
      } as PropertyDictItem
    })
    .filter((item): item is PropertyDictItem => !!item)
    .sort(sortPropertySnapshotItems)
}

function normalizePropertyTreeItems(items: unknown, level: 1 | 2 = 1, parentCode: string | null = null): PropertyDictItem[] {
  if (!Array.isArray(items)) return []
  return items
    .map(item => {
      const raw = item as Partial<PropertyDictItem> & Record<string, unknown>
      const code = String(raw.code || '').trim()
      const name = String(raw.name || '').trim()
      if (!code || !name) return null
      const normalizedLevel = Number(raw.level) === 2 || level === 2 ? 2 : 1
      const normalizedParentCode = raw.parentCode == null ? parentCode : String(raw.parentCode || '').trim() || null
      const children = normalizedLevel === 1
        ? normalizePropertyTreeItems(raw.children, 2, code)
        : []
      return {
        id: String(raw.id || code),
        code,
        name,
        description: String(raw.description || ''),
        icon: String(raw.icon || ''),
        level: normalizedLevel,
        parentCode: normalizedParentCode,
        sortOrder: Number(raw.sortOrder || 0),
        isCommon: !!raw.isCommon,
        status: (String(raw.status || 'ENABLED').trim().toUpperCase() as DictItemStatus) || 'ENABLED',
        builtIn: raw.builtIn !== false,
        createdAt: String(raw.createdAt || ''),
        updatedAt: String(raw.updatedAt || ''),
        children,
      } as PropertyDictItem
    })
    .filter((item): item is PropertyDictItem => !!item)
    .sort(sortPropertySnapshotItems)
}

export const dictApi = {

  // ── 案件状态字典 ──

  async listCaseStatusDict(dictType?: CaseStatusDictType): Promise<CaseStatusDictItem[]> {
    const res = await apiClient.get<ApiResponse<CaseStatusDictItem[]>>('/api/tenant/dicts/case-status', {
      params: dictType ? { dictType } : undefined,
    })
    return res.data.data
  },

  async createCaseStatusItem(item: Partial<CaseStatusDictItem>): Promise<CaseStatusDictItem> {
    const res = await apiClient.post<ApiResponse<CaseStatusDictItem>>('/api/tenant/dicts/case-status', item)
    return res.data.data
  },

  async updateCaseStatusItem(dictType: CaseStatusDictType, code: string, patch: Partial<CaseStatusDictItem>): Promise<CaseStatusDictItem> {
    const res = await apiClient.put<ApiResponse<CaseStatusDictItem>>(`/api/tenant/dicts/case-status/${dictType}/${code}`, patch)
    return res.data.data
  },

  async updateCaseStatusItemStatus(dictType: CaseStatusDictType, code: string, status: DictItemStatus): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/case-status/${dictType}/${code}/status`, { status })
  },

  // ── 阶段业务字段 Schema 字典 ──

  async listStageFieldSchemas(mainStatusCode?: string): Promise<StageFieldSchemaDictItem[]> {
    const res = await apiClient.get<ApiResponse<StageFieldSchemaDictItem[]>>('/api/tenant/dicts/stage-field-schemas', {
      params: mainStatusCode ? { mainStatusCode } : undefined,
    })
    return res.data.data
  },

  async createStageFieldSchema(item: Partial<StageFieldSchemaDictItem>): Promise<StageFieldSchemaDictItem> {
    const res = await apiClient.post<ApiResponse<StageFieldSchemaDictItem>>('/api/tenant/dicts/stage-field-schemas', item)
    return res.data.data
  },

  async updateStageFieldSchema(mainStatusCode: string, patch: Partial<StageFieldSchemaDictItem> & { schemaVersion: number }): Promise<void> {
    await apiClient.put(`/api/tenant/dicts/stage-field-schemas/${mainStatusCode}`, patch)
  },

  async updateStageFieldSchemaEnabled(mainStatusCode: string, schemaVersion: number, enabled: boolean): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/stage-field-schemas/${mainStatusCode}/enabled`, { schemaVersion, enabled })
  },

  // ── 阶段事项模板字典 ──

  async listStageTaskTemplates(mainStatusCode?: string): Promise<StageTaskTemplateDictItem[]> {
    const res = await apiClient.get<ApiResponse<StageTaskTemplateDictItem[]>>('/api/tenant/dicts/stage-task-templates', {
      params: mainStatusCode ? { mainStatusCode } : undefined,
    })
    return res.data.data
  },

  async createStageTaskTemplate(item: Partial<StageTaskTemplateDictItem>): Promise<void> {
    await apiClient.post('/api/tenant/dicts/stage-task-templates', item)
  },

  async updateStageTaskTemplate(mainStatusCode: string, taskCode: string, patch: Partial<StageTaskTemplateDictItem>): Promise<void> {
    await apiClient.put(`/api/tenant/dicts/stage-task-templates/${mainStatusCode}/${taskCode}`, patch)
  },

  async updateStageTaskTemplateEnabled(mainStatusCode: string, taskCode: string, enabled: boolean): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/stage-task-templates/${mainStatusCode}/${taskCode}/status`, { enabled })
  },

  // ── 主状态流转规则字典 ──

  async listTransitionRules(params?: { fromMainStatusCode?: string; toMainStatusCode?: string }): Promise<TransitionRuleDictItem[]> {
    const res = await apiClient.get<ApiResponse<TransitionRuleDictItem[]>>('/api/tenant/dicts/transition-rules', { params })
    return res.data.data
  },

  async createTransitionRule(item: Partial<TransitionRuleDictItem>): Promise<void> {
    await apiClient.post('/api/tenant/dicts/transition-rules', item)
  },

  async updateTransitionRule(fromMainStatusCode: string, toMainStatusCode: string, patch: Partial<TransitionRuleDictItem>): Promise<void> {
    await apiClient.put(`/api/tenant/dicts/transition-rules/${fromMainStatusCode}/${toMainStatusCode}`, patch)
  },

  async updateTransitionRuleEnabled(fromMainStatusCode: string, toMainStatusCode: string, enabled: boolean): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/transition-rules/${fromMainStatusCode}/${toMainStatusCode}/status`, { enabled })
  },

  // ── 阶段事项约束规则字典 ──

  async listStageMatterRules(mainStatusCode?: string): Promise<StageMatterRuleDictItem[]> {
    const res = await apiClient.get<ApiResponse<StageMatterRuleDictItem[]>>('/api/tenant/dicts/stage-matter-rules', {
      params: mainStatusCode ? { mainStatusCode } : undefined,
    })
    return res.data.data
  },

  async createStageMatterRule(item: Partial<StageMatterRuleDictItem>): Promise<void> {
    await apiClient.post('/api/tenant/dicts/stage-matter-rules', item)
  },

  async updateStageMatterRule(mainStatusCode: string, code: string, patch: Partial<StageMatterRuleDictItem>): Promise<void> {
    await apiClient.put(`/api/tenant/dicts/stage-matter-rules/${mainStatusCode}/${code}`, patch)
  },

  async updateStageMatterRuleEnabled(mainStatusCode: string, code: string, enabled: boolean): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/stage-matter-rules/${mainStatusCode}/${code}/status`, { enabled })
  },

  // ── 字典导入导出 ──

  async exportDicts(dictTypes: string[]): Promise<{ fileName: string; fileHash: string; payload: DictExportPayload }> {
    const res = await apiClient.post<ApiResponse<{ fileName: string; fileHash: string; payload: DictExportPayload }>>('/api/tenant/dicts/export', { dictTypes })
    return res.data.data
  },

  async validateDictImport(payload: DictExportPayload, mode: 'ADD_ONLY' | 'UPSERT_SAFE' | 'FORCE_BASELINE' = 'UPSERT_SAFE'): Promise<DictImportValidationResult> {
    const res = await apiClient.post<ApiResponse<DictImportValidationResult>>('/api/tenant/dicts/import/validate', { payload, mode })
    return res.data.data
  },

  async commitDictImport(payload: DictExportPayload, confirmToken: string, mode: 'ADD_ONLY' | 'UPSERT_SAFE' | 'FORCE_BASELINE' = 'UPSERT_SAFE'): Promise<DictImportCommitResult> {
    const res = await apiClient.post<ApiResponse<DictImportCommitResult>>('/api/tenant/dicts/import/commit', { payload, mode, confirmToken })
    return res.data.data
  },

  async getDictImportBatch(batchId: string): Promise<DictImportBatchDetail> {
    const res = await apiClient.get<ApiResponse<DictImportBatchDetail>>(`/api/tenant/dicts/import/batches/${batchId}`)
    return res.data.data
  },

  // ── 事项字典 ──

  async listMatterCategories(): Promise<MatterCategoryDictItem[]> {
    const res = await apiClient.get<ApiResponse<MatterCategoryDictItem[]>>('/api/tenant/dicts/matter-categories')
    return assertNonEmptyArray(res.data.data, '平台事项大类目录')
  },

  async listStandardMatters(params?: { categoryCode?: string; intakeOnly?: boolean }): Promise<StandardMatterDictItem[]> {
    const res = await apiClient.get<ApiResponse<StandardMatterDictItem[]>>('/api/tenant/dicts/standard-matters', { params })
    if (!Array.isArray(res.data.data)) {
      throw new Error('平台标准事项加载失败')
    }
    return res.data.data
  },

  async getStandardMatterCatalog(params?: { categoryCode?: string; intakeOnly?: boolean }): Promise<StandardMatterCatalog> {
    const res = await apiClient.get<ApiResponse<StandardMatterCatalog>>('/api/tenant/dicts/standard-matters/catalog', { params })
    return assertStandardMatterCatalog(res.data.data)
  },

  async listMainMatters(params?: { caseType?: string; includeGlobal?: boolean }): Promise<MainMatterDictItem[]> {
    const normalizedCaseType = normalizeMatterCaseTypeToken(params?.caseType)
    if (normalizedCaseType && normalizedCaseType !== 'MATTER_PROCESS') return []
    const items = await this.listStandardMatters({ intakeOnly: true })
    return items.map(mapStandardMatterToMainMatter)
  },

  async createMainMatter(item: Partial<MainMatterDictItem>): Promise<MainMatterDictItem> {
    const payload: Partial<MainMatterDictItem> = {
      ...item,
      applicableCaseTypes: normalizeApplicableCaseTypes(item.applicableCaseTypes),
    }
    const res = await apiClient.post<ApiResponse<MainMatterDictItem>>('/api/tenant/dicts/matters/main', payload)
    return res.data.data
  },

  async updateMainMatter(code: string, patch: Partial<MainMatterDictItem>): Promise<MainMatterDictItem> {
    const payload: Partial<MainMatterDictItem> = {
      ...patch,
      applicableCaseTypes: normalizeApplicableCaseTypes(patch.applicableCaseTypes),
    }
    const res = await apiClient.put<ApiResponse<MainMatterDictItem>>(`/api/tenant/dicts/matters/main/${code}`, payload)
    return res.data.data
  },

  async updateMainMatterStatus(code: string, status: DictItemStatus): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/matters/main/${code}/status`, { status })
  },

  async listSubMatters(): Promise<SubMatterDictItem[]> {
    return []
  },

  async createSubMatter(item: Partial<SubMatterDictItem>): Promise<SubMatterDictItem> {
    const res = await apiClient.post<ApiResponse<SubMatterDictItem>>('/api/tenant/dicts/matters/sub', item)
    return res.data.data
  },

  async updateSubMatter(code: string, patch: Partial<SubMatterDictItem>): Promise<SubMatterDictItem> {
    const res = await apiClient.put<ApiResponse<SubMatterDictItem>>(`/api/tenant/dicts/matters/sub/${code}`, patch)
    return res.data.data
  },

  async updateSubMatterStatus(code: string, status: DictItemStatus): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/matters/sub/${code}/status`, { status })
  },

  // ── 身份与角色字典 ──

  async listPersonTypes(): Promise<IdentityDictItem[]> {
    const res = await apiClient.get<ApiResponse<IdentityDictItem[]>>('/api/tenant/dicts/person-types')
    return res.data.data
  },

  async createPersonType(item: Partial<IdentityDictItem>): Promise<IdentityDictItem> {
    const res = await apiClient.post<ApiResponse<IdentityDictItem>>('/api/tenant/dicts/person-types', item)
    return res.data.data
  },

  async updatePersonType(code: string, patch: Partial<IdentityDictItem>): Promise<IdentityDictItem> {
    const res = await apiClient.put<ApiResponse<IdentityDictItem>>(`/api/tenant/dicts/person-types/${code}`, patch)
    return res.data.data
  },

  async updatePersonTypeStatus(code: string, status: DictItemStatus): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/person-types/${code}/status`, { status })
  },

  async listComboRules(): Promise<MatterComboRule[]> {
    const res = await apiClient.get<ApiResponse<MatterComboRule[]>>('/api/tenant/dicts/matters/combo-rules')
    return res.data.data
  },

  async saveComboRule(rule: Partial<MatterComboRule>): Promise<MatterComboRule> {
    const res = await apiClient.post<ApiResponse<MatterComboRule>>('/api/tenant/dicts/matters/combo-rules', rule)
    return res.data.data
  },

  // ── 财产字典 ──

  async listPropertyTree(): Promise<PropertyDictItem[]> {
    const res = await apiClient.get<ApiResponse<PropertyDictItem[]>>('/api/tenant/dicts/properties/tree')
    return assertNonEmptyArray(normalizePropertyTreeItems(res.data.data), 'PAC 财产目录')
  },

  async listPropertyFlat(): Promise<PropertyDictItem[]> {
    const res = await apiClient.get<ApiResponse<PropertyDictItem[]>>('/api/tenant/dicts/properties')
    return assertNonEmptyArray(normalizePropertyFlatItems(res.data.data), 'PAC 财产目录')
  },

  async createProperty(item: Partial<PropertyDictItem>): Promise<PropertyDictItem> {
    const res = await apiClient.post<ApiResponse<PropertyDictItem>>('/api/tenant/dicts/properties', item)
    return res.data.data
  },

  async updateProperty(code: string, patch: Partial<PropertyDictItem>): Promise<PropertyDictItem> {
    const res = await apiClient.put<ApiResponse<PropertyDictItem>>(`/api/tenant/dicts/properties/${code}`, patch)
    return res.data.data
  },

  async updatePropertyStatus(code: string, status: DictItemStatus): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/properties/${code}/status`, { status })
  },

  async getClueStandardCatalog(): Promise<ClueStandardCatalog> {
    const res = await apiClient.get<ApiResponse<ClueStandardCatalog>>('/api/tenant/clue-standards')
    return assertClueStandardCatalog(res.data.data)
  },

  async listClueExtensions(params?: { appliesToTypeCode?: string; extensionType?: string }): Promise<ClueExtensionItem[]> {
    const res = await apiClient.get<ApiResponse<ClueExtensionItem[]>>('/api/tenant/clue-extensions', { params })
    return res.data.data || []
  },

  async createClueExtension(item: Partial<ClueExtensionItem>): Promise<ClueExtensionItem> {
    const res = await apiClient.post<ApiResponse<ClueExtensionItem>>('/api/tenant/clue-extensions', item)
    return res.data.data
  },

  async updateClueExtension(id: string, patch: Partial<ClueExtensionItem>): Promise<ClueExtensionItem> {
    const res = await apiClient.put<ApiResponse<ClueExtensionItem>>(`/api/tenant/clue-extensions/${id}`, patch)
    return res.data.data
  },

  async updateClueExtensionStatus(id: string, status: DictItemStatus): Promise<ClueExtensionItem> {
    const res = await apiClient.patch<ApiResponse<ClueExtensionItem>>(`/api/tenant/clue-extensions/${id}/status`, { status })
    return res.data.data
  },

  // ── 线索字典 ──

  async listClues(): Promise<ClueDictItem[]> {
    const res = await apiClient.get<ApiResponse<ClueDictItem[]>>('/api/tenant/dicts/clues')
    return res.data.data
  },

  async createClue(item: Partial<ClueDictItem>): Promise<ClueDictItem> {
    const res = await apiClient.post<ApiResponse<ClueDictItem>>('/api/tenant/dicts/clues', item)
    return res.data.data
  },

  async updateClue(code: string, patch: Partial<ClueDictItem>): Promise<ClueDictItem> {
    const res = await apiClient.put<ApiResponse<ClueDictItem>>(`/api/tenant/dicts/clues/${code}`, patch)
    return res.data.data
  },

  async updateClueStatus(code: string, status: DictItemStatus): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/clues/${code}/status`, { status })
  },

  // ── 阶段门控字典 ──

  async listStageGates(params?: { fromStageCode?: string; toStageCode?: string }): Promise<StageGateDictItem[]> {
    const res = await apiClient.get<ApiResponse<StageGateDictItem[]>>('/api/tenant/dicts/stage-gates', { params })
    return res.data.data
  },

  async createStageGate(item: Partial<StageGateDictItem>): Promise<StageGateDictItem> {
    const res = await apiClient.post<ApiResponse<StageGateDictItem>>('/api/tenant/dicts/stage-gates', item)
    return res.data.data
  },

  async updateStageGate(code: string, patch: Partial<StageGateDictItem>): Promise<StageGateDictItem> {
    const res = await apiClient.put<ApiResponse<StageGateDictItem>>(`/api/tenant/dicts/stage-gates/${code}`, patch)
    return res.data.data
  },

  async updateStageGateStatus(code: string, status: DictItemStatus): Promise<void> {
    await apiClient.patch(`/api/tenant/dicts/stage-gates/${code}/status`, { status })
  },

  async deleteStageGate(code: string): Promise<void> {
    await apiClient.delete(`/api/tenant/dicts/stage-gates/${code}`)
  },

  /** 检查当前案件的阶段门控通过情况 */
  async checkCaseGates(caseId: string, fromStageCode: string, toStageCode: string): Promise<StageGateCheckResult> {
    const res = await apiClient.get<ApiResponse<StageGateCheckResult>>(
      `/api/tenant/cases/${caseId}/gate-check`, { params: { fromStageCode, toStageCode } }
    )
    return res.data.data
  },

  // ── 变更日志 ──

  async listChangeLogs(params?: {
    category?: DictCategory
    itemCode?: string
    pageNo?: number
    pageSize?: number
  }): Promise<{ items: DictChangeLog[]; total: number }> {
    const res = await apiClient.get<ApiResponse<{ items: DictChangeLog[]; total: number }>>(
      '/api/tenant/dicts/change-logs', { params }
    )
    const raw = res.data.data as any
    if (Array.isArray(raw)) {
      return { items: raw as DictChangeLog[], total: raw.length }
    }
    const items = Array.isArray(raw?.items) ? raw.items : []
    const total = typeof raw?.total === 'number' ? raw.total : items.length
    return { items, total }
  },

  // ── 通用 ──

  /** 获取所有字典概览统计 */
  async getDictOverview(): Promise<Record<DictCategory, { total: number; enabled: number; disabled: number }>> {
    const res = await apiClient.get<ApiResponse<Record<DictCategory, { total: number; enabled: number; disabled: number }>>>(
      '/api/tenant/dicts/overview'
    )
    return res.data.data
  },

  /** 通用字典获取方法 - 支持所有字典类型 */
  async getDict(category: DictCategory, params?: { status?: DictItemStatus; keyword?: string }): Promise<any[]> {
    const res = await apiClient.get<ApiResponse<any[]>>(
      `/api/tenant/dicts/${category}`,
      { params }
    )
    return res.data.data || []
  },

  // ── 案由字典 (新增) ──

  /** 获取案由字典，支持程序类别联动过滤 */
  async listCauseOfAction(params?: { status?: DictItemStatus; applicableCaseTypes?: string[]; procedureCode?: string; parentCode?: string }): Promise<any[]> {
    const res = await apiClient.get<ApiResponse<{ items: any[]; tree: any[]; total: number }>>(
      '/api/tenant/dicts/cause-of-action',
      { params: { procedureCode: params?.procedureCode, parentCode: params?.parentCode } }
    )
    const data = res.data.data as any
    if (Array.isArray(data?.items)) return data.items
    if (Array.isArray(data)) return data
    throw new Error('案由字典加载失败')
  },

  /** 获取案由字典树形结构 */
  async listCauseOfActionTree(params?: { procedureCode?: string }): Promise<{ items: any[]; tree: any[] }> {
    const res = await apiClient.get<ApiResponse<{ items: any[]; tree: any[]; total: number }>>(
      '/api/tenant/dicts/cause-of-action',
      { params: { procedureCode: params?.procedureCode } }
    )
    const data = res.data.data as any
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.tree)) {
      throw new Error('案由字典树加载失败')
    }
    return data
  },

  /** 获取程序分类字典（树形） */
  async listProcedureCategories(): Promise<{ items: any[]; tree: any[] }> {
    const res = await apiClient.get<ApiResponse<{ items: any[]; tree: any[] }>>(
      '/api/tenant/dicts/procedure-categories'
    )
    const data = res.data.data as any
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.tree)) {
      throw new Error('程序分类字典加载失败')
    }
    return data
  },

  /** 获取本金性质字典 */
  async listPrincipalNature(): Promise<any[]> {
    const res = await apiClient.get<ApiResponse<{ items: any[] }>>(
      '/api/tenant/dicts/principal-nature'
    )
    const items = (res.data.data as any)?.items
    if (!Array.isArray(items)) {
      throw new Error('本金性质字典加载失败')
    }
    return items
  },

  // ── 证件类型字典 (新增) ──

  async listIdType(params?: { status?: DictItemStatus }): Promise<any[]> {
    const items = await this.getDict('ID_TYPE', params)
    return assertNonEmptyArray(items, '证件类型字典')
  },

  // ── 线索来源大类字典 (新增) ──

  async listClueSourceCategory(params?: { status?: DictItemStatus }): Promise<any[]> {
    const items = await this.getDict('CLUE_SOURCE_CATEGORY', params)
    return assertNonEmptyArray(items, '线索来源字典')
  },

}
