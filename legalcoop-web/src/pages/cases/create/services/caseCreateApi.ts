import apiClient from '../../../../api/client'
import { extractApiError } from '../../../../composables/useApiError'
import type {
  CaseCreateDraftData,
  CaseType,
  CreateCaseResult,
  DynamicIntakeFormConfig,
  FullProcessStage,
  IntakeMode,
  SingleMatterMainItem,
  SingleMatterSubItem,
} from '../types/caseCreate'

interface ApiResponse<T> {
  data?: T
}

function unwrap<T>(res: ApiResponse<T>): T {
  if (res && typeof res === 'object' && 'data' in res && res.data !== undefined) {
    return res.data
  }
  return res as T
}

function handleError(error: unknown): never {
  const info = extractApiError(error)
  throw new Error(info.message || '请求失败')
}

export const caseCreateApi = {
  async getIntakeConfig(): Promise<{ caseTypes: CaseType[]; intakeModes: IntakeMode[] }> {
    try {
      const res = await apiClient.get('/api/cases/intake-config')
      const data = unwrap<{ caseTypes?: CaseType[]; intakeModes?: IntakeMode[] }>(res.data)
      return {
        caseTypes: data.caseTypes || ['FULL_PROCESS', 'STAGE_PROCESS', 'MATTER_PROCESS'],
        intakeModes: data.intakeModes || ['QUICK', 'STANDARD', 'PROFESSIONAL'],
      }
    } catch (error) {
      return {
        caseTypes: ['FULL_PROCESS', 'STAGE_PROCESS', 'MATTER_PROCESS'],
        intakeModes: ['QUICK', 'STANDARD', 'PROFESSIONAL'],
      }
    }
  },

  async getStageOptions(): Promise<Array<{ code: FullProcessStage; label: string; description: string }>> {
    try {
      const res = await apiClient.get('/api/cases/stage-options', { params: { intakeMode: 'STAGE_PROCESS' } })
      const data = unwrap<{ options?: Array<{ stage: FullProcessStage; label: string; description: string }> }>(res.data)
      const options = data.options || []
      return options.map((item) => ({
        code: item.stage,
        label: item.label,
        description: item.description,
      }))
    } catch (error) {
      handleError(error)
    }
  },

  async getSingleItemOptions(): Promise<{ mainItems: SingleMatterMainItem[]; subItems: SingleMatterSubItem[] }> {
    try {
      const res = await apiClient.get('/api/cases/single-item-options')
      return unwrap<{ mainItems: SingleMatterMainItem[]; subItems: SingleMatterSubItem[] }>(res.data)
    } catch {
      return {
        mainItems: [
          { code: 'PROP_INVESTIGATION', label: '财产调查', groupCode: 'PROPERTY', groupLabel: '财产类' },
          { code: 'ENFORCEMENT_MEASURE', label: '执行措施', groupCode: 'EXECUTION', groupLabel: '执行类' },
          { code: 'LITIGATION_SPECIAL', label: '诉讼专项', groupCode: 'SPECIAL', groupLabel: '专项类' },
        ],
        subItems: [
          { code: 'BANK_TRACE', label: '银行账户线索', parentMainCode: 'PROP_INVESTIGATION' },
          { code: 'HOUSE_TRACE', label: '不动产线索', parentMainCode: 'PROP_INVESTIGATION' },
          { code: 'EXECUTION_MATERIAL', label: '执行材料准备', parentMainCode: 'ENFORCEMENT_MEASURE' },
          { code: 'COURT_FOLLOWUP', label: '法院反馈跟进', parentMainCode: 'ENFORCEMENT_MEASURE' },
          { code: 'MAIL_SERVICE', label: '邮寄送达', parentMainCode: 'LITIGATION_SPECIAL' },
          { code: 'PUBLIC_SERVICE', label: '公告送达', parentMainCode: 'LITIGATION_SPECIAL' },
        ],
      }
    }
  },

  async getSingleItemComboRules(mainItemCode: string): Promise<{ enabledSubItemCodes: string[] }> {
    try {
      const res = await apiClient.get('/api/cases/single-item-combo-rules', { params: { mainItemCode } })
      return unwrap<{ enabledSubItemCodes: string[] }>(res.data)
    } catch {
      return { enabledSubItemCodes: [] }
    }
  },

  async getDynamicFormConfig(params: {
    caseType: CaseType
    agencyStage?: FullProcessStage
    processEntryStage?: FullProcessStage
    agencyMatter?: string
    mainItemCode?: string
    intakeMode: IntakeMode
  }): Promise<DynamicIntakeFormConfig> {
    try {
      const res = await apiClient.get('/api/cases/intake-form-config', {
        params: {
          ...params,
          processEntryStage: params.agencyStage || params.processEntryStage,
          mainItemCode: params.agencyMatter || params.mainItemCode,
        },
      })
      return unwrap<DynamicIntakeFormConfig>(res.data)
    } catch {
      return {
        visibleGroups: ['base', 'parties', 'business'],
        requiredFields: ['businessData.caseSummary'],
        groups: [
          {
            groupCode: 'business',
            groupTitle: '业务信息',
            fields: [
              { key: 'caseSummary', label: '案情摘要', type: 'textarea', placeholder: '请输入案情摘要' },
            ],
          },
        ],
      }
    }
  },

  async createDraft(payload: Record<string, unknown>): Promise<CaseCreateDraftData> {
    try {
      const res = await apiClient.post('/api/cases/draft', payload)
      return unwrap<CaseCreateDraftData>(res.data)
    } catch (error) {
      handleError(error)
    }
  },

  async getDraftDetail(draftId: string): Promise<CaseCreateDraftData> {
    try {
      const res = await apiClient.get(`/api/cases/draft/${draftId}`)
      return unwrap<CaseCreateDraftData>(res.data)
    } catch (error) {
      handleError(error)
    }
  },

  async updateDraft(draftId: string, payload: Record<string, unknown>): Promise<CaseCreateDraftData> {
    try {
      const res = await apiClient.put(`/api/cases/draft/${draftId}`, payload)
      return unwrap<CaseCreateDraftData>(res.data)
    } catch (error) {
      handleError(error)
    }
  },

  async deleteDraft(draftId: string, version?: number): Promise<void> {
    try {
      await apiClient.delete(`/api/cases/draft/${draftId}`, { params: { version } })
    } catch (error) {
      handleError(error)
    }
  },

  async createCase(payload: Record<string, unknown>): Promise<CreateCaseResult> {
    try {
      const res = await apiClient.post('/api/tenant/cases', payload)
      const data = unwrap<{ data?: CreateCaseResult } & CreateCaseResult>(res.data)
      // Handle both wrapped and unwrapped responses
      return (data as { data?: CreateCaseResult }).data || data as CreateCaseResult
    } catch (error) {
      handleError(error)
    }
  },
}
