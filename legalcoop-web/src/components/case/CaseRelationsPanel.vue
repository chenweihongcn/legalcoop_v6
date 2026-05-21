<script setup lang="ts">
/**
 * CaseRelationsPanel — 关联案件管理面板
 * 嵌入案件详情页，展示与当前案件关联的其他案件列表
 * 支持：查看/新建/删除关联关系
 */
import { ref, onMounted, computed } from 'vue'
import { caseRelationApi, type CaseRelationOutgoing, type CaseRelationIncoming, caseApi } from '../../api/cases'
import { RELATED_CASE_TYPES } from '../../config/courtRegistry'
import { extractApiError } from '../../composables/useApiError'

const props = defineProps<{ caseId: string }>()

const loading = ref(false)
const error = ref('')
const outgoing = ref<CaseRelationOutgoing[]>([])
const incoming = ref<CaseRelationIncoming[]>([])
const showForm = ref(false)
const saving = ref(false)
const formError = ref('')

const form = ref({ relatedCaseId: '', relationType: '', description: '' })

// case search
const searchKeyword = ref('')
const searchResults = ref<Array<{ id: string; caseNo: string; caseTitle: string }>>([])
const searching = ref(false)
const selectedCase = ref<{ id: string; caseNo: string; caseTitle: string } | null>(null)

const totalCount = computed(() => outgoing.value.length + incoming.value.length)

function getRelationLabel(type: string): string {
  return RELATED_CASE_TYPES.find(t => t.value === type)?.label || type
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await caseRelationApi.list(props.caseId)
    outgoing.value = data.outgoing || []
    incoming.value = data.incoming || []
  } catch (e: any) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
function onSearchInput() {
  if (searchTimer) clearTimeout(searchTimer)
  selectedCase.value = null
  form.value.relatedCaseId = ''
  if (!searchKeyword.value.trim()) {
    searchResults.value = []
    return
  }
  searchTimer = setTimeout(async () => {
    searching.value = true
    try {
      const res = await caseApi.listCases({ keyword: searchKeyword.value.trim(), pageNo: 1, pageSize: 10 })
      searchResults.value = (res.items || [])
        .filter((c: any) => c.id !== props.caseId)
        .map((c: any) => ({ id: c.id, caseNo: c.caseNo || '', caseTitle: c.caseTitle || c.caseName || '' }))
    } catch {
      searchResults.value = []
    } finally {
      searching.value = false
    }
  }, 300)
}

function selectCase(c: { id: string; caseNo: string; caseTitle: string }) {
  selectedCase.value = c
  form.value.relatedCaseId = c.id
  searchKeyword.value = c.caseNo || c.caseTitle
  searchResults.value = []
}

async function handleCreate() {
  if (!form.value.relatedCaseId || !form.value.relationType) {
    formError.value = '请选择关联案件和关联类型'
    return
  }
  saving.value = true
  formError.value = ''
  try {
    await caseRelationApi.create(props.caseId, {
      relatedCaseId: form.value.relatedCaseId,
      relationType: form.value.relationType,
      description: form.value.description || undefined,
    })
    showForm.value = false
    form.value = { relatedCaseId: '', relationType: '', description: '' }
    selectedCase.value = null
    searchKeyword.value = ''
    await load()
  } catch (e: any) {
    formError.value = extractApiError(e).message
  } finally {
    saving.value = false
  }
}

async function handleDelete(relationId: string) {
  if (!confirm('确认删除此关联关系？')) return
  try {
    await caseRelationApi.remove(props.caseId, relationId)
    await load()
  } catch (e: any) {
    error.value = extractApiError(e).message
  }
}

function resetForm() {
  showForm.value = false
  form.value = { relatedCaseId: '', relationType: '', description: '' }
  selectedCase.value = null
  searchKeyword.value = ''
  formError.value = ''
}

onMounted(load)
</script>

<template>
  <div class="cr-panel">
    <div class="cr-panel__header">
      <h3 class="cr-panel__title">关联案件</h3>
      <span class="cr-panel__count" v-if="totalCount">{{ totalCount }} 条关联</span>
      <button class="cr-panel__add" @click="showForm = !showForm">
        {{ showForm ? '取消' : '+ 添加关联' }}
      </button>
    </div>

    <!-- Add Form -->
    <div v-if="showForm" class="cr-form">
      <div class="cr-form__row">
        <label class="cr-form__label">关联案件</label>
        <div class="cr-form__search-wrap">
          <input
            v-model="searchKeyword"
            @input="onSearchInput"
            class="cr-form__input"
            placeholder="输入案号或案件名称搜索..."
          />
          <div v-if="searchResults.length" class="cr-form__dropdown">
            <div
              v-for="c in searchResults" :key="c.id"
              class="cr-form__dropdown-item"
              @click="selectCase(c)"
            >
              <span class="cr-form__dropdown-no">{{ c.caseNo || '—' }}</span>
              <span class="cr-form__dropdown-title">{{ c.caseTitle }}</span>
            </div>
          </div>
          <div v-if="searching" class="cr-form__hint">搜索中...</div>
          <div v-if="selectedCase" class="cr-form__selected">
            已选：{{ selectedCase.caseNo || selectedCase.caseTitle }}
          </div>
        </div>
      </div>
      <div class="cr-form__row">
        <label class="cr-form__label">关联类型</label>
        <select v-model="form.relationType" class="cr-form__select">
          <option value="">请选择</option>
          <option v-for="t in RELATED_CASE_TYPES" :key="t.value" :value="t.value">
            {{ t.label }}
          </option>
        </select>
      </div>
      <div class="cr-form__row">
        <label class="cr-form__label">备注</label>
        <input v-model="form.description" class="cr-form__input" placeholder="可选，简要说明关联关系" />
      </div>
      <div v-if="formError" class="cr-form__error">{{ formError }}</div>
      <div class="cr-form__actions">
        <button class="cr-form__cancel" @click="resetForm">取消</button>
        <button class="cr-form__submit" :disabled="saving" @click="handleCreate">
          {{ saving ? '保存中...' : '确认添加' }}
        </button>
      </div>
    </div>

    <!-- Loading / Error / Empty -->
    <div v-if="loading" class="cr-panel__loading">加载中...</div>
    <div v-else-if="error" class="cr-panel__error">{{ error }}</div>
    <div v-else-if="!totalCount" class="cr-panel__empty">暂无关联案件</div>

    <!-- Relations List -->
    <template v-else>
      <div v-if="outgoing.length" class="cr-section">
        <h4 class="cr-section__title">本案关联 → 其他案件 ({{ outgoing.length }})</h4>
        <div class="cr-list">
          <div v-for="r in outgoing" :key="r.id" class="cr-card">
            <div class="cr-card__top">
              <span class="cr-card__type-badge">{{ getRelationLabel(r.relationType) }}</span>
              <span v-if="r.relatedCaseStatus" class="cr-card__status">{{ r.relatedCaseStatus }}</span>
              <button class="cr-card__remove" title="删除关联" @click="handleDelete(r.id)">×</button>
            </div>
            <div class="cr-card__title">{{ r.relatedCaseTitle || '未命名案件' }}</div>
            <div class="cr-card__meta">
              <span v-if="r.relatedCaseNo" class="cr-card__no">{{ r.relatedCaseNo }}</span>
              <span v-if="r.description" class="cr-card__desc">{{ r.description }}</span>
            </div>
            <div class="cr-card__footer">
              <span class="cr-card__date">{{ r.createdAt?.slice(0, 10) }}</span>
            </div>
          </div>
        </div>
      </div>

      <div v-if="incoming.length" class="cr-section">
        <h4 class="cr-section__title">其他案件 → 关联本案 ({{ incoming.length }})</h4>
        <div class="cr-list">
          <div v-for="r in incoming" :key="r.id" class="cr-card cr-card--incoming">
            <div class="cr-card__top">
              <span class="cr-card__type-badge cr-card__type-badge--incoming">{{ getRelationLabel(r.relationType) }}</span>
              <span v-if="r.sourceCaseStatus" class="cr-card__status">{{ r.sourceCaseStatus }}</span>
            </div>
            <div class="cr-card__title">{{ r.sourceCaseTitle || '未命名案件' }}</div>
            <div class="cr-card__meta">
              <span v-if="r.sourceCaseNo" class="cr-card__no">{{ r.sourceCaseNo }}</span>
              <span v-if="r.description" class="cr-card__desc">{{ r.description }}</span>
            </div>
            <div class="cr-card__footer">
              <span class="cr-card__date">{{ r.createdAt?.slice(0, 10) }}</span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.cr-panel { margin-bottom: 24px; }
.cr-panel__header { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.cr-panel__title { font-size: 1rem; font-weight: 600; color: #1e293b; margin: 0; }
.cr-panel__count { font-size: 0.8125rem; color: #64748b; }
.cr-panel__add {
  margin-left: auto;
  background: linear-gradient(135deg, #0037d0, #1b4dff);
  color: #fff; border: none; border-radius: 4px;
  padding: 6px 14px; font-size: 0.8125rem; cursor: pointer;
}
.cr-panel__add:hover { opacity: 0.9; }

.cr-panel__loading, .cr-panel__error, .cr-panel__empty {
  text-align: center; padding: 24px; color: #64748b; font-size: 0.875rem;
}
.cr-panel__error { color: #dc2626; }

/* Form */
.cr-form {
  background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;
  padding: 16px; margin-bottom: 16px;
}
.cr-form__row { margin-bottom: 12px; }
.cr-form__label { display: block; font-size: 0.8125rem; color: #475569; margin-bottom: 4px; font-weight: 500; }
.cr-form__input, .cr-form__select {
  width: 100%; padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 4px;
  font-size: 0.875rem; background: #fff; box-sizing: border-box;
}
.cr-form__input:focus, .cr-form__select:focus { outline: none; border-color: #3b82f6; }
.cr-form__search-wrap { position: relative; }
.cr-form__dropdown {
  position: absolute; top: 100%; left: 0; right: 0; z-index: 10;
  background: #fff; border: 1px solid #e2e8f0; border-radius: 4px;
  max-height: 200px; overflow-y: auto; box-shadow: 0 4px 16px rgba(10,85,255,0.08);
}
.cr-form__dropdown-item {
  padding: 8px 10px; cursor: pointer; display: flex; gap: 8px;
  font-size: 0.8125rem; border-bottom: 1px solid #f1f5f9;
}
.cr-form__dropdown-item:hover { background: #eff6ff; }
.cr-form__dropdown-no { font-family: 'Inter', monospace; color: #0037d0; white-space: nowrap; }
.cr-form__dropdown-title { color: #1e293b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cr-form__hint { font-size: 0.75rem; color: #94a3b8; margin-top: 4px; }
.cr-form__selected { font-size: 0.75rem; color: #16a34a; margin-top: 4px; }
.cr-form__error { color: #dc2626; font-size: 0.8125rem; margin-bottom: 8px; }
.cr-form__actions { display: flex; gap: 8px; justify-content: flex-end; }
.cr-form__cancel {
  background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 4px;
  padding: 6px 14px; font-size: 0.8125rem; cursor: pointer; color: #64748b;
}
.cr-form__submit {
  background: linear-gradient(135deg, #0037d0, #1b4dff);
  color: #fff; border: none; border-radius: 4px;
  padding: 6px 14px; font-size: 0.8125rem; cursor: pointer;
}
.cr-form__submit:disabled { opacity: 0.5; cursor: not-allowed; }

/* Sections */
.cr-section { margin-bottom: 16px; }
.cr-section__title { font-size: 0.875rem; font-weight: 500; color: #64748b; margin: 0 0 8px; }

/* Cards */
.cr-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px; }
.cr-card {
  background: #fff; border-radius: 8px; padding: 12px 14px;
  border: 1px solid #e2e8f0; transition: box-shadow 0.15s;
}
.cr-card:hover { box-shadow: 0 2px 12px rgba(10,85,255,0.08); }
.cr-card--incoming { border-left: 3px solid #94a3b8; }

.cr-card__top { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.cr-card__type-badge {
  background: #dbeafe; color: #1e40af; font-size: 0.6875rem;
  padding: 1px 6px; border-radius: 3px; font-weight: 500;
}
.cr-card__type-badge--incoming { background: #f1f5f9; color: #64748b; }
.cr-card__status { font-size: 0.75rem; color: #64748b; }
.cr-card__remove {
  margin-left: auto; background: none; border: none;
  color: #94a3b8; font-size: 1.1rem; cursor: pointer; padding: 0 4px; line-height: 1;
}
.cr-card__remove:hover { color: #dc2626; }

.cr-card__title { font-size: 0.9375rem; font-weight: 600; color: #1e293b; margin-bottom: 4px; }
.cr-card__meta { display: flex; gap: 8px; font-size: 0.8125rem; color: #64748b; }
.cr-card__no { font-family: 'Inter', monospace; color: #0037d0; }
.cr-card__desc { color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cr-card__footer { margin-top: 6px; }
.cr-card__date { font-size: 0.6875rem; color: #94a3b8; }
</style>
