<script setup lang="ts">
/**
 * ProcedureCauseSelector — 三级级联选择器：程序一级分类→二级分类→案由
 * 实现程序识别区的联动选择逻辑
 */
import { ref, computed, watch, onMounted } from 'vue'
import { dictApi } from '../../api/dictionary'
import type { ProcedureCategoryDictItem, CauseOfActionDictItem } from '../../types/dictionary'

const props = defineProps<{
  procedureCategoryL1: string
  procedureCategoryL2: string
  causeCode: string
}>()

const emit = defineEmits<{
  (e: 'update:procedureCategoryL1', value: string): void
  (e: 'update:procedureCategoryL2', value: string): void
  (e: 'update:causeCode', value: string): void
}>()

// ── 数据源 ──
const categoryTree = ref<ProcedureCategoryDictItem[]>([])
const causeItems = ref<CauseOfActionDictItem[]>([])
const causeTree = ref<CauseOfActionDictItem[]>([])
const loading = ref(false)

// ── 选中值（本地副本） ──
const selectedL1 = computed({
  get: () => props.procedureCategoryL1,
  set: (v) => emit('update:procedureCategoryL1', v),
})
const selectedL2 = computed({
  get: () => props.procedureCategoryL2,
  set: (v) => emit('update:procedureCategoryL2', v),
})
const selectedCause = computed({
  get: () => props.causeCode,
  set: (v) => emit('update:causeCode', v),
})

// ── 派生选项 ──
const l1Options = computed(() => categoryTree.value)

const l2Options = computed(() => {
  if (!selectedL1.value) return []
  const parent = categoryTree.value.find(c => c.code === selectedL1.value)
  return parent?.children || []
})

const filteredCauses = computed(() => {
  if (!selectedL2.value) return causeTree.value
  // 过滤适用于当前二级程序分类的案由
  return causeTree.value
    .map(parent => {
      const matchSelf = parent.applicableProcedureCodes?.includes(selectedL2.value) ||
        (parent.applicableProcedureCodes?.length === 0)
      const matchChildren = (parent.children || []).filter(c =>
        c.applicableProcedureCodes?.includes(selectedL2.value) ||
        (c.applicableProcedureCodes?.length === 0)
      )
      if (matchSelf || matchChildren.length > 0) {
        return { ...parent, children: matchChildren }
      }
      return null
    })
    .filter(Boolean) as CauseOfActionDictItem[]
})

const causeDisplayList = computed(() => {
  // 扁平化：如果选了一级案由则显示其二级，否则显示一级
  const result: { code: string; name: string; isChild: boolean }[] = []
  for (const parent of filteredCauses.value) {
    result.push({ code: parent.code, name: parent.name, isChild: false })
    if (parent.children?.length) {
      for (const child of parent.children) {
        result.push({ code: child.code, name: `  ${child.name}`, isChild: true })
      }
    }
  }
  return result
})

// ── 联动 ──
watch(() => selectedL1.value, () => {
  // 一级变化→清空二级和案由
  selectedL2.value = ''
  selectedCause.value = ''
})

watch(() => selectedL2.value, () => {
  // 二级变化→清空案由
  selectedCause.value = ''
  // 重新加载案由（带 procedureCode 过滤）
  if (selectedL2.value) {
    loadCauses(selectedL2.value)
  }
})

async function loadCategories() {
  try {
    const data = await dictApi.listProcedureCategories()
    categoryTree.value = data.tree || []
  } catch {
    categoryTree.value = []
  }
}

async function loadCauses(procedureCode?: string) {
  try {
    const data = await dictApi.listCauseOfActionTree({ procedureCode })
    causeItems.value = data.items || []
    causeTree.value = data.tree || []
  } catch {
    causeItems.value = []
    causeTree.value = []
  }
}

onMounted(async () => {
  loading.value = true
  await Promise.all([loadCategories(), loadCauses()])
  loading.value = false
})

// ── 选中标签（用于展示已选值） ──
const selectedL1Label = computed(() =>
  l1Options.value.find(o => o.code === selectedL1.value)?.name || ''
)
const selectedL2Label = computed(() =>
  l2Options.value.find(o => o.code === selectedL2.value)?.name || ''
)
const selectedCauseLabel = computed(() =>
  causeDisplayList.value.find(o => o.code === selectedCause.value)?.name?.trim() || ''
)
</script>

<template>
  <div class="procedure-cause-selector">
    <!-- 一级：程序分类 -->
    <div class="selector-row">
      <label class="selector-label">前置程序类别</label>
      <div class="selector-chips">
        <button
          v-for="opt in l1Options"
          :key="opt.code"
          :class="['chip', { active: selectedL1 === opt.code }]"
          @click="selectedL1 = opt.code"
        >
          {{ opt.name }}
        </button>
      </div>
    </div>

    <!-- 二级：程序子分类 -->
    <div v-if="l2Options.length > 0" class="selector-row">
      <label class="selector-label">程序细分</label>
      <select
        :value="selectedL2"
        class="selector-select"
        @change="selectedL2 = ($event.target as HTMLSelectElement).value"
      >
        <option value="">请选择...</option>
        <option v-for="opt in l2Options" :key="opt.code" :value="opt.code">
          {{ opt.name }}
        </option>
      </select>
    </div>

    <!-- 三级：案由 -->
    <div v-if="selectedL2" class="selector-row">
      <label class="selector-label">初定案由</label>
      <select
        :value="selectedCause"
        class="selector-select"
        @change="selectedCause = ($event.target as HTMLSelectElement).value"
      >
        <option value="">请选择案由...</option>
        <optgroup
          v-for="parent in filteredCauses"
          :key="parent.code"
          :label="parent.name"
        >
          <option :value="parent.code">{{ parent.name }}（大类）</option>
          <option
            v-for="child in (parent.children || [])"
            :key="child.code"
            :value="child.code"
          >
            {{ child.name }}
          </option>
        </optgroup>
      </select>
    </div>

    <!-- 已选摘要 -->
    <div v-if="selectedCause" class="selection-summary">
      <span class="summary-tag">{{ selectedL1Label }}</span>
      <span class="summary-arrow">›</span>
      <span class="summary-tag">{{ selectedL2Label }}</span>
      <span class="summary-arrow">›</span>
      <span class="summary-tag highlight">{{ selectedCauseLabel }}</span>
    </div>
  </div>
</template>

<style scoped>
.procedure-cause-selector {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.selector-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.selector-label {
  min-width: 100px;
  font-size: 13px;
  color: var(--on-surface, #333);
  font-weight: 500;
  flex-shrink: 0;
}

.selector-chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.chip {
  padding: 6px 16px;
  border-radius: var(--ops-radius-default, 4px);
  border: 1px solid var(--ops-ghost-border, rgba(196, 197, 217, 0.35));
  background: var(--ops-surface-container-lowest, #fff);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.15s ease;
  color: var(--on-surface, #333);
}

.chip:hover {
  border-color: var(--ops-primary, #0a66ff);
  color: var(--ops-primary, #0a66ff);
}

.chip.active {
  background: var(--ops-primary, #0a66ff);
  color: #fff;
  border-color: var(--ops-primary, #0a66ff);
}

.selector-select {
  flex: 1;
  max-width: 360px;
  height: var(--ops-control-height-default, 36px);
  border-radius: var(--ops-radius-default, 4px);
  border: 1px solid var(--ops-ghost-border, rgba(196, 197, 217, 0.35));
  padding: 0 12px;
  font-size: 13px;
  background: var(--ops-surface-container-lowest, #fff);
  color: var(--on-surface, #333);
}

.selector-select:focus {
  outline: none;
  border-color: var(--ops-primary, #0a66ff);
  box-shadow: 0 0 0 2px rgba(10, 102, 255, 0.1);
}

.selection-summary {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: var(--ops-surface-container-low, #eaf1ff);
  border-radius: var(--ops-radius-default, 4px);
  font-size: 12px;
}

.summary-tag {
  padding: 2px 8px;
  border-radius: 3px;
  background: var(--ops-surface-container-lowest, #fff);
  color: var(--on-surface-variant, #666);
}

.summary-tag.highlight {
  background: var(--ops-primary, #0a66ff);
  color: #fff;
  font-weight: 500;
}

.summary-arrow {
  color: var(--on-surface-variant, #999);
}
</style>
