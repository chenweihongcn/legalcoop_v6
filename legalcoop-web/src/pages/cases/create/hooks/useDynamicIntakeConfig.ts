/**
 * 动态录入表单配置 — 根据案件类型/阶段/事项/录入模式获取可见字段组与必填规则
 */
import { ref } from 'vue'
import { caseCreateApi } from '../services/caseCreateApi'
import type {
  CaseType,
  DynamicIntakeFormConfig,
  FullProcessStage,
  IntakeMode,
} from '../types/caseCreate'

const EMPTY_CONFIG: DynamicIntakeFormConfig = {
  visibleGroups: [],
  requiredFields: [],
  groups: [],
}

export function useDynamicIntakeConfig() {
  const config = ref<DynamicIntakeFormConfig>({ ...EMPTY_CONFIG })
  const loading = ref(false)

  async function refresh(params: {
    caseType: CaseType | ''
    agencyStage?: FullProcessStage
    processEntryStage?: FullProcessStage
    agencyMatter?: string
    mainItemCode?: string
    intakeMode: IntakeMode | ''
  }) {
    if (!params.caseType || !params.intakeMode) {
      config.value = { ...EMPTY_CONFIG }
      return
    }
    loading.value = true
    try {
      config.value = await caseCreateApi.getDynamicFormConfig({
        caseType: params.caseType as CaseType,
        agencyStage: params.agencyStage,
        processEntryStage: params.agencyStage || params.processEntryStage,
        agencyMatter: params.agencyMatter,
        mainItemCode: params.agencyMatter || params.mainItemCode,
        intakeMode: params.intakeMode as IntakeMode,
      })
    } catch {
      config.value = { ...EMPTY_CONFIG }
    } finally {
      loading.value = false
    }
  }

  return { config, loading, refresh }
}
