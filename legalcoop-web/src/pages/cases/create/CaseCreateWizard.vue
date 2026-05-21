<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CaseTypeStep from './steps/CaseTypeStep.vue'
import FullProcessStageStep from './steps/FullProcessStageStep.vue'
import SingleMatterItemsStep from './steps/SingleMatterItemsStep.vue'
import IntakeModeStep from './steps/IntakeModeStep.vue'
import BaseInfoStep from './steps/BaseInfoStep.vue'
import PartiesStep from './steps/PartiesStep.vue'
import BusinessInfoStep from './steps/BusinessInfoStep.vue'
import ClueAmountMaterialStep from './steps/ClueAmountMaterialStep.vue'
import ConfirmCreateStep from './steps/ConfirmCreateStep.vue'
import MilestoneTransition from './components/MilestoneTransition.vue'
import { useCaseCreateWizard } from './hooks/useCaseCreateWizard'
import { caseCreateApi } from './services/caseCreateApi'
import { getCanonicalAgencySelection, normalizeAgencyScope } from './utils/agencyModel'
import { validateAllSections, hasAnyError, getFirstErrorSection } from './utils/validators'
import type { CaseType, FullProcessStage, SingleMatterMainItem, SingleMatterSubItem, SubmitIntent } from './types/caseCreate'

const route = useRoute()
const router = useRouter()

const stageOptions = ref<Array<{ code: FullProcessStage; label: string; description: string }>>([])
const singleMainItems = ref<SingleMatterMainItem[]>([])
const singleSubItems = ref<SingleMatterSubItem[]>([])
const enabledSubItemCodes = ref<string[]>([])

// --- DUAL-PHASE WORKSPACE STATE ---
const phase = ref<'EngineConfig' | 'WorkspaceCanvas'>('EngineConfig')
const currentAnchor = ref<string>('baseInfo')
const showCheckout = ref(false)
const showMilestone = ref(false)
const scrollContainer = ref<HTMLElement | null>(null)
const sectionErrors = ref<Record<string, string[]>>({})

const {
  formState,
  dynamicConfig,
  loadingState,
  submitState,
  draftSavedMessage,
  setCaseType,
  setEntryStage,
  setSingleItems,
  setIntakeMode,
  updateFormSection,
  saveDraft,
  loadDraft,
  deleteDraft,
  clearSavedMessage,
  submit,
} = useCaseCreateWizard()

const agencySelection = computed(() => getCanonicalAgencySelection(formState))
const isMatterProcessSelection = computed(() => {
  const scope = agencySelection.value.agencyScope || normalizeAgencyScope(formState.caseType)
  return scope === 'MATTER_PROCESS'
})

const isConfigComplete = computed(() => {
  if (!formState.caseType || !agencySelection.value.agencyScope) return false
  if (agencySelection.value.agencyScope === 'FULL_PROCESS' && !agencySelection.value.baseStatus) return false
  if (agencySelection.value.agencyScope === 'STAGE_PROCESS' && !agencySelection.value.agencyStage) return false
  if (agencySelection.value.agencyScope === 'MATTER_PROCESS' && !agencySelection.value.agencyMatter) return false
  if (!formState.intakeMode) return false
  return true
})

const configSummary = computed(() => {
  const scope = agencySelection.value.agencyScope || normalizeAgencyScope(formState.caseType)
  if (!scope) return '未配置'
  const typeLabelMap: Record<string, string> = {
    FULL_PROCESS: '全流程代理',
    STAGE_PROCESS: '阶段代理',
    MATTER_PROCESS: '专项事项',
  }
  const t1 = typeLabelMap[scope] || '未配置'
  let t2 = agencySelection.value.stageOrMainItem || '未定'
  if (stageOptions.value.length && agencySelection.value.agencyStage) {
    const match = stageOptions.value.find(s => s.code === agencySelection.value.agencyStage)
    if (match) t2 = match.label
  }
  if (singleMainItems.value.length && agencySelection.value.agencyMatter) {
    const match = singleMainItems.value.find(s => s.code === agencySelection.value.agencyMatter)
    if (match) t2 = match.label
  }
  const modeMap: Record<string, string> = { QUICK: '极速建档', STANDARD: '标准建档', PROFESSIONAL: '专业建档' }
  const t3 = modeMap[formState.intakeMode || 'STANDARD']
  return `${t1} · ${t2} · ${t3}`
})

function launchWorkspace() {
  if (isConfigComplete.value) {
    phase.value = 'WorkspaceCanvas'
  }
}

function unlockConfig() {
  if (window.confirm('⚠️ 警告：解锁并更改引擎参数，后续如切换案件类型将彻底清空您已填写的全部动态业务数据，且无法恢复。是否执意解锁？')) {
    phase.value = 'EngineConfig'
  }
}

function scrollTo(anchor: string) {
  currentAnchor.value = anchor
  const el = document.getElementById(anchor)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

function onScroll() {
  if (!scrollContainer.value) return
  const sections = ['baseInfo', 'parties', 'business', 'support']
  for (const id of sections) {
    const el = document.getElementById(id)
    if (el) {
      const rect = el.getBoundingClientRect()
      if (rect.top >= 0 && rect.top <= 250) {
        currentAnchor.value = id
        break
      }
    }
  }
}

function openCheckout() {
  // Gate: validate all sections first
  const errors = validateAllSections(formState, dynamicConfig.value.requiredFields)
  sectionErrors.value = errors

  if (hasAnyError(errors)) {
    const firstErr = getFirstErrorSection(errors)
    if (firstErr) {
      scrollTo(firstErr)
    }
    return
  }
  showCheckout.value = true
}

async function handleSubmit(intent: SubmitIntent) {
  await submit(intent)

  if (submitState.success) {
    showCheckout.value = false

    if (intent === 'RETURN_LIST') {
      await router.push({ name: 'cases' })
    } else if (intent === 'CONTINUE_APPEND') {
      // Reset for next case
      window.location.reload()
    } else {
      // GO_CASE_DETAIL / GO_BATTLE_CENTER / GO_MATTER_PANEL: show milestone
      showMilestone.value = true
    }
  }
}

function onMilestoneComplete() {
  showMilestone.value = false
  if (submitState.createdCaseId) {
    router.push({
      name: 'case-detail-tabs',
      params: { caseId: submitState.createdCaseId },
      query: { tab: 'workbench', workspace: 'workbench', from: 'create-wizard' },
    })
  }
}

async function loadStepOptions() {
  const [stages, singleItems] = await Promise.all([
    caseCreateApi.getStageOptions(),
    caseCreateApi.getSingleItemOptions(),
  ])
  stageOptions.value = stages
  singleMainItems.value = singleItems.mainItems
  singleSubItems.value = singleItems.subItems

  const firstStage = stages[0]
  if (!agencySelection.value.agencyStage && firstStage) {
    setEntryStage(firstStage.code)
  }
}

async function refreshComboRules(mainItemCode: string) {
  const combo = await caseCreateApi.getSingleItemComboRules(mainItemCode)
  enabledSubItemCodes.value = combo.enabledSubItemCodes
  const filtered = formState.subItemCodes.filter((code) => combo.enabledSubItemCodes.includes(code))
  if (filtered.length !== formState.subItemCodes.length) {
    setSingleItems(mainItemCode, filtered)
  }
}

function onSelectCaseType(value: 'FULL_PROCESS' | 'SINGLE_MATTER') {
function onSelectCaseType(value: CaseType) {
  if (formState.caseType && formState.caseType !== value) {
    if (window.confirm('变更案件类型将清空后续所有不兼容业务数据，是否确认切换？')) {
      setCaseType(value)
    }
  } else {
    setCaseType(value)
  }
}

function onSelectMainItem(mainItemCode: string) {
  setSingleItems(mainItemCode, [])
  void refreshComboRules(mainItemCode)
}

function getSectionStatus(section: string): 'empty' | 'error' | 'done' {
  const errs = sectionErrors.value[section]
  if (errs && errs.length > 0) return 'error'

  if (section === 'baseInfo') {
    return formState.baseInfo.caseName.trim() ? 'done' : 'empty'
  }
  if (section === 'parties') {
    return formState.parties.length > 0 ? 'done' : 'empty'
  }
  return 'empty'
}

watch(
  () => draftSavedMessage.value,
  (msg) => {
    if (!msg) return
    window.setTimeout(() => clearSavedMessage(), 1500)
  },
)

onMounted(async () => {
  loadingState.pageLoading = true
  try {
    await loadStepOptions()
    const draftId = String(route.query.draftId || '')
    if (draftId) {
      const draft = await loadDraft(draftId)
      updateFormSection('caseType', draft.formState.caseType)
      updateFormSection('baseStatus', draft.formState.baseStatus)
      updateFormSection('agencyStage', draft.formState.agencyStage)
      updateFormSection('processEntryStage', draft.formState.processEntryStage)
      updateFormSection('agencyMatter', draft.formState.agencyMatter)
      updateFormSection('mainItemCode', draft.formState.mainItemCode)
      updateFormSection('subItemCodes', draft.formState.subItemCodes)
      updateFormSection('intakeMode', draft.formState.intakeMode)
      updateFormSection('baseInfo', draft.formState.baseInfo)
      updateFormSection('clientInfo', draft.formState.clientInfo)
      updateFormSection('roleAssignments', draft.formState.roleAssignments)
      updateFormSection('parties', draft.formState.parties)
      updateFormSection('businessData', draft.formState.businessData)
      updateFormSection('clues', draft.formState.clues)
      updateFormSection('assets', draft.formState.assets)
      updateFormSection('claimItems', draft.formState.claimItems)
      updateFormSection('attachments', draft.formState.attachments)

      if (isConfigComplete.value) {
        phase.value = 'WorkspaceCanvas'
      }
    }
  } finally {
    loadingState.pageLoading = false
  }
})
</script>

<template>
  <div class="legalcoop-new-case-engine">

    <!-- Phase 1: Engine Config -->
    <transition name="fade" mode="out-in">
      <div v-if="phase === 'EngineConfig'" class="phase-config" key="config">
        <header class="config-header">
           <div class="header-titles">
             <div class="header-icon">
               <svg viewBox="0 0 24 24" width="32" height="32" stroke="#4f46e5" stroke-width="2" fill="none">
                 <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
               </svg>
             </div>
             <h2>新建案件</h2>
             <p>案件初始化引擎 · 配置建档环境</p>
           </div>
        </header>

        <div v-if="loadingState.pageLoading" class="loading">
          <div class="loading-spinner"></div>
          <span>加载引擎核心数据...</span>
        </div>

        <div v-else class="config-sections">
           <!-- Step 1 -->
           <section class="config-block">
              <div class="step-indicator"><span class="step-num">1</span><h3>确定建档通道</h3></div>
              <CaseTypeStep :model-value="formState.caseType" @update:model-value="onSelectCaseType" />
           </section>

           <!-- Step 2 (Progressive) -->
           <transition name="slide-fade">
             <section class="config-block" v-show="formState.caseType">
                <div class="step-indicator"><span class="step-num">2</span><h3>选取{{ isMatterProcessSelection ? '专项事项' : '介入阶段' }}</h3></div>
                <FullProcessStageStep
                  v-if="!isMatterProcessSelection"
                  :model-value="formState.agencyStage || formState.processEntryStage"
                  :options="stageOptions"
                  @update:model-value="setEntryStage"
                />
                <SingleMatterItemsStep
                  v-else
                  :main-item-code="formState.agencyMatter || formState.mainItemCode"
                  :sub-item-codes="formState.subItemCodes"
                  :main-items="singleMainItems"
                  :sub-items="singleSubItems"
                  :enabled-sub-item-codes="enabledSubItemCodes"
                  @update:main-item-code="onSelectMainItem"
                  @update:sub-item-codes="setSingleItems((formState.agencyMatter || formState.mainItemCode || ''), $event)"
                />
             </section>
           </transition>

           <!-- Step 3 (Progressive) -->
           <transition name="slide-fade">
             <section class="config-block" v-show="agencySelection.stageOrMainItem">
                <div class="step-indicator"><span class="step-num">3</span><h3>指定建档深度</h3></div>
                <IntakeModeStep :model-value="formState.intakeMode" @update:model-value="setIntakeMode" />
             </section>
           </transition>

           <transition name="slide-fade">
             <div class="launch-actions" v-if="isConfigComplete">
                <button class="btn-launch" @click="launchWorkspace">
                  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none">
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
                  </svg>
                  开辟专属工作台，进入填报
                </button>
                <p class="launch-hint">{{ configSummary }}</p>
             </div>
           </transition>
        </div>
      </div>

      <!-- Phase 2: Workspace Canvas -->
      <div v-else class="phase-workspace" key="workspace">
         <aside class="workspace-sidebar">
            <div class="locked-config-vault" @click="unlockConfig" title="点击解锁以修改参数">
               <div class="vault-info">
                 <span class="vault-label">当前引擎参数锁定中</span>
                 <span class="vault-value">{{ configSummary }}</span>
               </div>
               <svg class="vault-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
            </div>

            <nav class="outline-nav">
               <div class="nav-title">填报大纲</div>
               <ul>
                 <li :class="{ active: currentAnchor === 'baseInfo', error: getSectionStatus('baseInfo') === 'error', done: getSectionStatus('baseInfo') === 'done' }" @click="scrollTo('baseInfo')">
                    <div class="li-dot"></div>基础与协作信息
                 </li>
                 <li :class="{ active: currentAnchor === 'parties', done: getSectionStatus('parties') === 'done' }" @click="scrollTo('parties')">
                    <div class="li-dot"></div>主体结构设定
                 </li>
                 <li :class="{ active: currentAnchor === 'business', error: getSectionStatus('business') === 'error' }" @click="scrollTo('business')">
                    <div class="li-dot"></div>动态业务采集
                 </li>
                 <li :class="{ active: currentAnchor === 'support' }" @click="scrollTo('support')">
                    <div class="li-dot"></div>线索与材料支撑
                 </li>
               </ul>
            </nav>
         </aside>

         <main class="workspace-main">
            <div class="canvas-scroll-area" ref="scrollContainer" @scroll="onScroll">
               <header class="canvas-header">
                  <h2>案件全景填报画板</h2>
                  <p>按照当前选定的深度，完成必要信息后即可创建落盘。</p>
               </header>

               <div class="canvas-blocks">
                  <section id="baseInfo" class="anchor-section">
                     <h3 class="section-title">基础与协作信息</h3>
                     <div v-if="sectionErrors.baseInfo?.length" class="section-errors">
                       <p v-for="err in sectionErrors.baseInfo" :key="err">⚠ {{ err }}</p>
                     </div>
                     <BaseInfoStep
                       :base-info="formState.baseInfo"
                       :client-info="formState.clientInfo"
                       :role-assignments="formState.roleAssignments"
                       @update:base-info="updateFormSection('baseInfo', $event)"
                       @update:client-info="updateFormSection('clientInfo', $event)"
                       @update:role-assignments="updateFormSection('roleAssignments', $event)"
                     />
                  </section>
                  <hr class="section-divider" />

                  <section id="parties" class="anchor-section">
                     <h3 class="section-title">主体结构设定</h3>
                     <PartiesStep :model-value="formState.parties" @update:model-value="updateFormSection('parties', $event)" />
                  </section>
                  <hr class="section-divider" />

                  <section id="business" class="anchor-section">
                     <h3 class="section-title">动态业务采集</h3>
                     <div v-if="sectionErrors.business?.length" class="section-errors">
                       <p v-for="err in sectionErrors.business" :key="err">⚠ {{ err }}</p>
                     </div>
                     <BusinessInfoStep
                       :config="dynamicConfig"
                       :model-value="formState.businessData"
                       @update:model-value="updateFormSection('businessData', $event)"
                     />
                  </section>
                  <hr class="section-divider" />

                  <section id="support" class="anchor-section">
                     <h3 class="section-title">线索与材料支撑</h3>
                     <ClueAmountMaterialStep
                       :intake-mode="formState.intakeMode"
                       :clues="formState.clues"
                       :assets="formState.assets"
                       :claim-items="formState.claimItems"
                       :attachments="formState.attachments"
                       @update:clues="updateFormSection('clues', $event)"
                       @update:assets="updateFormSection('assets', $event)"
                       @update:claim-items="updateFormSection('claimItems', $event)"
                       @update:attachments="updateFormSection('attachments', $event)"
                     />
                  </section>
               </div>

               <div class="bottom-spacer"></div>
            </div>

            <footer class="persistent-footer">
               <div class="footer-left">
                  <button class="danger-link" @click="deleteDraft">
                     <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" class="icon"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                     丢弃草稿
                  </button>
                  <span class="draft-msg" v-if="draftSavedMessage">{{ draftSavedMessage }}</span>
               </div>
               <div class="footer-right">
                  <button class="btn-outline" @click="saveDraft" :disabled="loadingState.savingDraft">
                    <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                    保护当前进度
                  </button>
                  <button class="btn-primary" @click="openCheckout" :disabled="loadingState.configLoading">
                    <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                    校验并进入预览
                  </button>
               </div>
            </footer>
         </main>
      </div>
    </transition>

    <!-- Phase 3: Checkout Drawer -->
    <Teleport to="body">
       <div class="checkout-overlay" v-if="showCheckout" @click.self="showCheckout = false">
          <div class="checkout-drawer">
             <div class="drawer-header">
                <div>
                  <h2>终审确认</h2>
                  <p class="drawer-subtitle">请仔细核对以下信息，确认无误后提交创建</p>
                </div>
                <button class="close-btn" @click="showCheckout = false">×</button>
             </div>
             <div class="drawer-body scroll-area">
                <p v-if="submitState.errorMessage" class="err-msg large">{{ submitState.errorMessage }}</p>
                <ConfirmCreateStep :form-state="formState" :loading="loadingState.submitting" @submit="handleSubmit" />
             </div>
          </div>
       </div>
    </Teleport>

    <!-- Milestone Transition -->
    <Teleport to="body">
      <MilestoneTransition
        v-if="showMilestone"
        :case-no="submitState.createdCaseNo || ''"
        :case-name="formState.baseInfo.caseName"
        :config-summary="configSummary"
        :task-count="submitState.taskCount || 0"
        :party-count="submitState.partyCount || 0"
        @complete="onMilestoneComplete"
      />
    </Teleport>
  </div>
</template>

<style scoped>
.legalcoop-new-case-engine {
  width: 100%;
  height: calc(100vh - 80px);
  max-width: 1280px;
  margin: 16px auto;
  overflow: hidden;
  font-family: 'Inter', 'PingFang SC', -apple-system, sans-serif;
}

/* Transitions */
.fade-enter-active, .fade-leave-active { transition: opacity 0.3s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.slide-fade-enter-active { transition: all 0.4s ease; }
.slide-fade-enter-from { opacity: 0; transform: translateY(-20px); }

/* --- PHASE 1: CONFIG --- */
.phase-config {
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 4px 24px rgba(0,0,0,0.06);
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}
.config-header {
  padding: 48px 60px 24px;
  text-align: center;
  border-bottom: 1px solid #f1f5f9;
}
.header-icon { margin-bottom: 12px; }
.header-titles h2 { font-size: 28px; font-weight: 800; color: #0f172a; margin-bottom: 8px; letter-spacing: -0.5px; }
.header-titles p { font-size: 15px; color: #64748b; }

.loading {
  display: flex; align-items: center; justify-content: center; gap: 12px;
  padding: 80px 0; color: #64748b;
}
.loading-spinner {
  width: 20px; height: 20px; border: 2.5px solid #e2e8f0; border-top-color: #4f46e5;
  border-radius: 50%; animation: spin 0.8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

.config-sections {
  flex: 1; padding: 40px 60px 80px; max-width: 900px; margin: 0 auto; width: 100%;
}
.config-block { margin-bottom: 40px; }
.step-indicator { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; }
.step-num {
  display: flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; border-radius: 50%; background: #4f46e5; color: #fff;
  font-size: 13px; font-weight: 700; flex-shrink: 0;
}
.step-indicator h3 {
  font-size: 18px; font-weight: 600; color: #1e293b; margin: 0;
}
.launch-actions { margin-top: 60px; text-align: center; }
.btn-launch {
  display: inline-flex; align-items: center; gap: 10px;
  padding: 16px 48px; font-size: 17px; font-weight: 700; color: #fff;
  background: linear-gradient(135deg, #4f46e5, #7c3aed);
  border: none; border-radius: 12px; cursor: pointer;
  box-shadow: 0 4px 20px rgba(79, 70, 229, 0.35);
  transition: all 0.2s;
}
.btn-launch:hover { transform: translateY(-2px); box-shadow: 0 8px 28px rgba(79, 70, 229, 0.4); }
.launch-hint { margin-top: 12px; font-size: 13px; color: #94a3b8; }

/* --- PHASE 2: WORKSPACE --- */
.phase-workspace {
  background: #fff; border-radius: 16px; box-shadow: 0 4px 24px rgba(0,0,0,0.06);
  height: 100%; display: flex; overflow: hidden;
}
.workspace-sidebar {
  width: 280px; background: #f8fafc; border-right: 1px solid #e2e8f0;
  display: flex; flex-direction: column;
}
.locked-config-vault {
  margin: 24px; padding: 16px; background: linear-gradient(135deg, #e2e8f0, #f1f5f9);
  border-radius: 10px; display: flex; justify-content: space-between; align-items: center;
  cursor: pointer; transition: all 0.2s;
}
.locked-config-vault:hover { background: linear-gradient(135deg, #cbd5e1, #e2e8f0); transform: translateY(-1px); }
.vault-info { display: flex; flex-direction: column; gap: 4px; overflow: hidden; }
.vault-label { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600; }
.vault-value { font-size: 13px; font-weight: 600; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vault-icon { width: 18px; height: 18px; color: #475569; flex-shrink: 0; }

.outline-nav { padding: 0 24px; }
.nav-title {
  font-size: 11px; font-weight: 700; color: #94a3b8; margin-bottom: 12px;
  text-transform: uppercase; letter-spacing: 1.5px;
}
.outline-nav ul { list-style: none; padding: 0; margin: 0; }
.outline-nav li {
  display: flex; align-items: center; padding: 12px 0; color: #64748b;
  font-size: 14px; cursor: pointer; transition: all 0.2s;
}
.outline-nav li:hover { color: #0f172a; }
.outline-nav li.active { color: #4f46e5; font-weight: 600; }
.outline-nav li.error { color: #ef4444; }
.outline-nav li.done { color: #10b981; }
.li-dot {
  width: 8px; height: 8px; border-radius: 50%; background: #cbd5e1; margin-right: 12px;
  transition: all 0.2s;
}
.outline-nav li.active .li-dot { background: #4f46e5; box-shadow: 0 0 0 3px rgba(79,70,229,0.15); }
.outline-nav li.error .li-dot { background: #ef4444; box-shadow: 0 0 0 3px rgba(239,68,68,0.15); }
.outline-nav li.done .li-dot { background: #10b981; box-shadow: 0 0 0 3px rgba(16,185,129,0.15); }

.workspace-main {
  flex: 1; display: flex; flex-direction: column; background: #fff; position: relative;
}
.canvas-scroll-area { flex: 1; overflow-y: auto; scroll-behavior: smooth; padding: 40px 60px 0; }
.canvas-header { margin-bottom: 40px; }
.canvas-header h2 { font-size: 24px; font-weight: 800; color: #0f172a; margin-bottom: 8px; letter-spacing: -0.3px; }
.canvas-header p { font-size: 14px; color: #64748b; }

.anchor-section { padding-top: 20px; }
.section-title {
  font-size: 17px; font-weight: 700; color: #1e293b; margin-bottom: 24px;
  padding-bottom: 12px; border-bottom: 2px solid #e2e8f0;
}
.section-errors {
  background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px;
  padding: 10px 14px; margin-bottom: 16px;
}
.section-errors p { margin: 0; font-size: 13px; color: #dc2626; font-weight: 500; }
.section-divider { border: 0; border-top: 1px dashed #e2e8f0; margin: 48px 0; }
.bottom-spacer { height: 120px; }

.persistent-footer {
  padding: 16px 40px; border-top: 1px solid #e2e8f0; background: #fdfdfd;
  display: flex; justify-content: space-between; align-items: center;
}
.footer-left, .footer-right { display: flex; align-items: center; gap: 12px; }
.danger-link {
  display: flex; align-items: center; gap: 6px; border: 0; background: transparent;
  color: #94a3b8; font-size: 13px; padding: 8px 12px; cursor: pointer; border-radius: 6px;
  transition: all 0.2s;
}
.danger-link:hover { color: #ef4444; background: #fef2f2; }
.draft-msg { font-size: 13px; color: #10b981; font-weight: 500; }

.btn-outline {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 10px 18px; border: 1.5px solid #e2e8f0; color: #475569; background: #fff;
  border-radius: 8px; font-weight: 500; font-size: 13px; cursor: pointer; transition: all 0.2s;
}
.btn-outline:hover { border-color: #4f46e5; color: #4f46e5; background: #f5f3ff; }
.btn-primary {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 10px 22px; border: none; background: #4f46e5; color: #fff;
  border-radius: 8px; font-weight: 600; font-size: 13px; cursor: pointer; transition: all 0.2s;
}
.btn-primary:hover { background: #4338ca; }
.btn-primary:disabled { background: #94a3b8; cursor: not-allowed; }

/* --- CHECKOUT DRAWER --- */
.checkout-overlay {
  position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
  background: rgba(15, 23, 42, 0.4); backdrop-filter: blur(4px); z-index: 1000;
  display: flex; justify-content: flex-end;
}
.checkout-drawer {
  width: 520px; height: 100%; background: #fff;
  box-shadow: -12px 0 40px rgba(0,0,0,0.12);
  display: flex; flex-direction: column; animation: slideInRight 0.3s ease;
}
@keyframes slideInRight { from { transform: translateX(100%); } to { transform: translateX(0); } }
.drawer-header {
  padding: 28px 32px; border-bottom: 1px solid #e2e8f0;
  display: flex; justify-content: space-between; align-items: flex-start;
}
.drawer-header h2 { font-size: 20px; font-weight: 700; color: #0f172a; margin: 0; }
.drawer-subtitle { font-size: 13px; color: #64748b; margin: 4px 0 0; }
.close-btn {
  font-size: 28px; background: transparent; border: 0; color: #64748b;
  cursor: pointer; line-height: 1; padding: 0 4px;
}
.close-btn:hover { color: #0f172a; }
.drawer-body { flex: 1; padding: 28px 32px; overflow-y: auto; }
.err-msg.large {
  color: #dc2626; background: #fef2f2; padding: 12px 16px; border-radius: 8px;
  margin-bottom: 20px; font-weight: 500; font-size: 14px;
  border-left: 4px solid #ef4444;
  animation: shake-in 0.3s ease;
}
@keyframes shake-in {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}
</style>
