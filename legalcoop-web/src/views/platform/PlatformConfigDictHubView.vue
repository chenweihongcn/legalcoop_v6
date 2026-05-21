<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  platformDictConfigApi,
  type PlatformCauseOfActionDictItem,
  type PlatformPrincipalNatureDictItem,
  type PlatformProcedureCategoryDictItem,
} from '../../api/platform'

type DictTab = 'procedure' | 'cause' | 'principal'
type CauseEditRow = PlatformCauseOfActionDictItem & { applicableProcedureCodesText: string }

const activeTab = ref<DictTab>('procedure')
const loading = ref(false)
const saving = ref(false)
const message = ref('')
const error = ref('')

const keyword = ref('')
const statusFilter = ref('')

const procedureList = ref<PlatformProcedureCategoryDictItem[]>([])
const causeList = ref<CauseEditRow[]>([])
const principalList = ref<PlatformPrincipalNatureDictItem[]>([])

const procedureForm = reactive({
  code: '',
  name: '',
  parentCode: '',
  level: 1,
  sortOrder: 100,
  status: 'ENABLED',
  description: '',
})

const causeForm = reactive({
  code: '',
  name: '',
  parentCode: '',
  level: 1,
  category: '',
  applicableProcedureCodesText: '',
  sortOrder: 0,
  status: 'ENABLED',
  description: '',
})

const principalForm = reactive({
  code: '',
  name: '',
  sortOrder: 0,
  status: 'ENABLED',
  description: '',
})

function parseProcedureCodeList(text: string): string[] {
  return String(text || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
}

function setMessage(msg: string) {
  message.value = msg
  setTimeout(() => {
    if (message.value === msg) message.value = ''
  }, 2200)
}

const filteredProcedure = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return procedureList.value.filter((x) => {
    if (statusFilter.value && x.status !== statusFilter.value) return false
    if (!kw) return true
    return (
      String(x.code || '').toLowerCase().includes(kw) ||
      String(x.name || '').toLowerCase().includes(kw) ||
      String(x.parentCode || '').toLowerCase().includes(kw)
    )
  })
})

const filteredCause = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return causeList.value.filter((x) => {
    if (statusFilter.value && x.status !== statusFilter.value) return false
    if (!kw) return true
    return (
      String(x.code || '').toLowerCase().includes(kw) ||
      String(x.name || '').toLowerCase().includes(kw) ||
      String(x.parentCode || '').toLowerCase().includes(kw) ||
      String(x.category || '').toLowerCase().includes(kw) ||
      String(x.applicableProcedureCodesText || '').toLowerCase().includes(kw)
    )
  })
})

const filteredPrincipal = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return principalList.value.filter((x) => {
    if (statusFilter.value && x.status !== statusFilter.value) return false
    if (!kw) return true
    return (
      String(x.code || '').toLowerCase().includes(kw) ||
      String(x.name || '').toLowerCase().includes(kw)
    )
  })
})

async function loadProcedureList() {
  const rows = await platformDictConfigApi.listProcedureCategories()
  procedureList.value = rows
}

async function loadCauseList() {
  const rows = await platformDictConfigApi.listCauseOfActions()
  causeList.value = rows.map((r) => ({
    ...r,
    applicableProcedureCodesText: Array.isArray(r.applicableProcedureCodes) ? r.applicableProcedureCodes.join(',') : '',
  }))
}

async function loadPrincipalList() {
  const rows = await platformDictConfigApi.listPrincipalNatures()
  principalList.value = rows
}

async function loadAll() {
  loading.value = true
  error.value = ''
  try {
    await Promise.all([loadProcedureList(), loadCauseList(), loadPrincipalList()])
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function createProcedure() {
  if (!procedureForm.code.trim() || !procedureForm.name.trim()) {
    error.value = '编码和名称必填'
    return
  }
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.createProcedureCategory({
      code: procedureForm.code.trim(),
      name: procedureForm.name.trim(),
      parentCode: procedureForm.parentCode.trim() || null,
      level: Number(procedureForm.level) || 1,
      sortOrder: Number(procedureForm.sortOrder) || 100,
      status: procedureForm.status,
      description: procedureForm.description.trim() || undefined,
    })
    procedureForm.code = ''
    procedureForm.name = ''
    procedureForm.parentCode = ''
    procedureForm.level = 1
    procedureForm.sortOrder = 100
    procedureForm.status = 'ENABLED'
    procedureForm.description = ''
    await loadProcedureList()
    setMessage('已新增程序分类')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '新增失败'
  } finally {
    saving.value = false
  }
}

async function createCause() {
  if (!causeForm.code.trim() || !causeForm.name.trim()) {
    error.value = '编码和名称必填'
    return
  }
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.createCauseOfAction({
      code: causeForm.code.trim(),
      name: causeForm.name.trim(),
      parentCode: causeForm.parentCode.trim() || null,
      level: Number(causeForm.level) || 1,
      category: causeForm.category.trim() || null,
      applicableProcedureCodes: parseProcedureCodeList(causeForm.applicableProcedureCodesText),
      sortOrder: Number(causeForm.sortOrder) || 0,
      status: causeForm.status,
      description: causeForm.description.trim() || undefined,
    })
    causeForm.code = ''
    causeForm.name = ''
    causeForm.parentCode = ''
    causeForm.level = 1
    causeForm.category = ''
    causeForm.applicableProcedureCodesText = ''
    causeForm.sortOrder = 0
    causeForm.status = 'ENABLED'
    causeForm.description = ''
    await loadCauseList()
    setMessage('已新增案由项')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '新增失败'
  } finally {
    saving.value = false
  }
}

async function createPrincipal() {
  if (!principalForm.code.trim() || !principalForm.name.trim()) {
    error.value = '编码和名称必填'
    return
  }
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.createPrincipalNature({
      code: principalForm.code.trim(),
      name: principalForm.name.trim(),
      sortOrder: Number(principalForm.sortOrder) || 0,
      status: principalForm.status,
      description: principalForm.description.trim() || undefined,
    })
    principalForm.code = ''
    principalForm.name = ''
    principalForm.sortOrder = 0
    principalForm.status = 'ENABLED'
    principalForm.description = ''
    await loadPrincipalList()
    setMessage('已新增本金性质')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '新增失败'
  } finally {
    saving.value = false
  }
}

async function saveProcedureInline(item: PlatformProcedureCategoryDictItem) {
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.updateProcedureCategory(item.code, {
      name: item.name,
      parentCode: item.parentCode || null,
      level: item.level,
      sortOrder: item.sortOrder,
      description: item.description || '',
      status: item.status,
    })
    setMessage('已保存程序分类')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '保存失败'
  } finally {
    saving.value = false
  }
}

async function saveCauseInline(item: CauseEditRow) {
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.updateCauseOfAction(item.code, {
      name: item.name,
      parentCode: item.parentCode || null,
      level: item.level,
      category: item.category || null,
      applicableProcedureCodes: parseProcedureCodeList(item.applicableProcedureCodesText),
      sortOrder: item.sortOrder,
      description: item.description || '',
      status: item.status,
    })
    item.applicableProcedureCodes = parseProcedureCodeList(item.applicableProcedureCodesText)
    setMessage('已保存案由项')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '保存失败'
  } finally {
    saving.value = false
  }
}

async function savePrincipalInline(item: PlatformPrincipalNatureDictItem) {
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.updatePrincipalNature(item.code, {
      name: item.name,
      sortOrder: item.sortOrder,
      description: item.description || '',
      status: item.status,
    })
    setMessage('已保存本金性质')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '保存失败'
  } finally {
    saving.value = false
  }
}

async function toggleProcedureStatus(item: PlatformProcedureCategoryDictItem) {
  const next = item.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.patchProcedureCategoryStatus(item.code, next)
    item.status = next
    setMessage(`程序分类状态已更新为 ${next}`)
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '状态更新失败'
  } finally {
    saving.value = false
  }
}

async function toggleCauseStatus(item: CauseEditRow) {
  const next = item.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.patchCauseOfActionStatus(item.code, next)
    item.status = next
    setMessage(`案由状态已更新为 ${next}`)
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '状态更新失败'
  } finally {
    saving.value = false
  }
}

async function togglePrincipalStatus(item: PlatformPrincipalNatureDictItem) {
  const next = item.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.patchPrincipalNatureStatus(item.code, next)
    item.status = next
    setMessage(`本金性质状态已更新为 ${next}`)
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '状态更新失败'
  } finally {
    saving.value = false
  }
}

async function reorderProcedureBySort() {
  saving.value = true
  error.value = ''
  try {
    const items = [...procedureList.value].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)).map((x) => ({ code: x.code }))
    await platformDictConfigApi.reorderProcedureCategories(items)
    await loadProcedureList()
    setMessage('程序分类排序已重排')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '重排失败'
  } finally {
    saving.value = false
  }
}

async function reorderCauseBySort() {
  saving.value = true
  error.value = ''
  try {
    const items = [...causeList.value].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)).map((x) => ({ code: x.code }))
    await platformDictConfigApi.reorderCauseOfActions(items)
    await loadCauseList()
    setMessage('案由排序已重排')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '重排失败'
  } finally {
    saving.value = false
  }
}

async function reorderPrincipalBySort() {
  saving.value = true
  error.value = ''
  try {
    const items = [...principalList.value].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)).map((x) => ({ code: x.code }))
    await platformDictConfigApi.reorderPrincipalNatures(items)
    await loadPrincipalList()
    setMessage('本金性质排序已重排')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '重排失败'
  } finally {
    saving.value = false
  }
}

onMounted(loadAll)
</script>

<template>
  <section class="pcd-page">
    <header class="pcd-header">
      <div>
        <h1 class="pcd-title">字典与分类中心</h1>
        <p class="pcd-sub">已接入：程序分类、案由、本金性质（平台级字典）</p>
      </div>
      <button class="pcd-btn pcd-btn--secondary" :disabled="loading || saving" @click="loadAll">刷新全部</button>
    </header>

    <div class="pcd-tabs">
      <button class="pcd-tab" :class="{ 'pcd-tab--active': activeTab === 'procedure' }" @click="activeTab = 'procedure'">程序分类</button>
      <button class="pcd-tab" :class="{ 'pcd-tab--active': activeTab === 'cause' }" @click="activeTab = 'cause'">案由字典</button>
      <button class="pcd-tab" :class="{ 'pcd-tab--active': activeTab === 'principal' }" @click="activeTab = 'principal'">本金性质</button>
    </div>

    <div class="pcd-panel">
      <h3 class="pcd-panel-title">检索</h3>
      <div class="pcd-filter-grid">
        <input v-model.trim="keyword" class="pcd-input" placeholder="关键词（code/name/category/parentCode）" />
        <select v-model="statusFilter" class="pcd-input">
          <option value="">全部状态</option>
          <option value="ENABLED">ENABLED</option>
          <option value="DISABLED">DISABLED</option>
        </select>
      </div>
    </div>

    <p v-if="message" class="pcd-tip pcd-tip--ok">{{ message }}</p>
    <p v-if="error" class="pcd-tip pcd-tip--err">{{ error }}</p>

    <template v-if="activeTab === 'procedure'">
      <div class="pcd-panel">
        <h3 class="pcd-panel-title">新增程序分类</h3>
        <div class="pcd-form-grid">
          <input v-model.trim="procedureForm.code" class="pcd-input" placeholder="编码（唯一）" />
          <input v-model.trim="procedureForm.name" class="pcd-input" placeholder="名称" />
          <input v-model.trim="procedureForm.parentCode" class="pcd-input" placeholder="父编码（可选）" />
          <input v-model.number="procedureForm.level" type="number" class="pcd-input" placeholder="层级" />
          <input v-model.number="procedureForm.sortOrder" type="number" class="pcd-input" placeholder="排序" />
          <select v-model="procedureForm.status" class="pcd-input">
            <option value="ENABLED">ENABLED</option>
            <option value="DISABLED">DISABLED</option>
          </select>
          <input v-model.trim="procedureForm.description" class="pcd-input pcd-wide" placeholder="说明" />
        </div>
        <div class="pcd-actions">
          <button class="pcd-btn pcd-btn--secondary" :disabled="saving" @click="reorderProcedureBySort">按排序值重排</button>
          <button class="pcd-btn pcd-btn--primary" :disabled="saving" @click="createProcedure">新增</button>
        </div>
      </div>

      <div class="pcd-table-wrap">
        <table class="pcd-table">
          <thead>
            <tr>
              <th>编码</th><th>名称</th><th>父编码</th><th>层级</th><th>排序</th><th>状态</th><th>说明</th><th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredProcedure" :key="row.code">
              <td>{{ row.code }}</td>
              <td><input v-model.trim="row.name" class="pcd-input" /></td>
              <td><input v-model.trim="row.parentCode" class="pcd-input" /></td>
              <td><input v-model.number="row.level" type="number" class="pcd-input" /></td>
              <td><input v-model.number="row.sortOrder" type="number" class="pcd-input" /></td>
              <td>{{ row.status }}</td>
              <td><input v-model.trim="row.description" class="pcd-input" /></td>
              <td class="pcd-op-col">
                <button class="pcd-mini" :disabled="saving" @click="saveProcedureInline(row)">保存</button>
                <button class="pcd-mini" :disabled="saving" @click="toggleProcedureStatus(row)">{{ row.status === 'ENABLED' ? '停用' : '启用' }}</button>
              </td>
            </tr>
            <tr v-if="!loading && !filteredProcedure.length"><td colspan="8" class="pcd-empty">暂无数据</td></tr>
          </tbody>
        </table>
      </div>
    </template>

    <template v-else-if="activeTab === 'cause'">
      <div class="pcd-panel">
        <h3 class="pcd-panel-title">新增案由</h3>
        <div class="pcd-form-grid pcd-form-grid--cause">
          <input v-model.trim="causeForm.code" class="pcd-input" placeholder="编码（唯一）" />
          <input v-model.trim="causeForm.name" class="pcd-input" placeholder="名称" />
          <input v-model.trim="causeForm.parentCode" class="pcd-input" placeholder="父编码（可选）" />
          <input v-model.number="causeForm.level" type="number" class="pcd-input" placeholder="层级" />
          <input v-model.trim="causeForm.category" class="pcd-input" placeholder="类别（如 合同）" />
          <input v-model.number="causeForm.sortOrder" type="number" class="pcd-input" placeholder="排序" />
          <select v-model="causeForm.status" class="pcd-input">
            <option value="ENABLED">ENABLED</option>
            <option value="DISABLED">DISABLED</option>
          </select>
          <input v-model.trim="causeForm.applicableProcedureCodesText" class="pcd-input pcd-wide" placeholder="适用程序编码（逗号分隔）" />
          <input v-model.trim="causeForm.description" class="pcd-input pcd-wide" placeholder="说明" />
        </div>
        <div class="pcd-actions">
          <button class="pcd-btn pcd-btn--secondary" :disabled="saving" @click="reorderCauseBySort">按排序值重排</button>
          <button class="pcd-btn pcd-btn--primary" :disabled="saving" @click="createCause">新增</button>
        </div>
      </div>

      <div class="pcd-table-wrap">
        <table class="pcd-table">
          <thead>
            <tr>
              <th>编码</th><th>名称</th><th>父编码</th><th>层级</th><th>类别</th><th>适用程序</th><th>排序</th><th>状态</th><th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredCause" :key="row.code">
              <td>{{ row.code }}</td>
              <td><input v-model.trim="row.name" class="pcd-input" /></td>
              <td><input v-model.trim="row.parentCode" class="pcd-input" /></td>
              <td><input v-model.number="row.level" type="number" class="pcd-input" /></td>
              <td><input v-model.trim="row.category" class="pcd-input" /></td>
              <td><input v-model.trim="row.applicableProcedureCodesText" class="pcd-input" /></td>
              <td><input v-model.number="row.sortOrder" type="number" class="pcd-input" /></td>
              <td>{{ row.status }}</td>
              <td class="pcd-op-col">
                <button class="pcd-mini" :disabled="saving" @click="saveCauseInline(row)">保存</button>
                <button class="pcd-mini" :disabled="saving" @click="toggleCauseStatus(row)">{{ row.status === 'ENABLED' ? '停用' : '启用' }}</button>
              </td>
            </tr>
            <tr v-if="!loading && !filteredCause.length"><td colspan="9" class="pcd-empty">暂无数据</td></tr>
          </tbody>
        </table>
      </div>
    </template>

    <template v-else>
      <div class="pcd-panel">
        <h3 class="pcd-panel-title">新增本金性质</h3>
        <div class="pcd-form-grid pcd-form-grid--principal">
          <input v-model.trim="principalForm.code" class="pcd-input" placeholder="编码（唯一）" />
          <input v-model.trim="principalForm.name" class="pcd-input" placeholder="名称" />
          <input v-model.number="principalForm.sortOrder" type="number" class="pcd-input" placeholder="排序" />
          <select v-model="principalForm.status" class="pcd-input">
            <option value="ENABLED">ENABLED</option>
            <option value="DISABLED">DISABLED</option>
          </select>
          <input v-model.trim="principalForm.description" class="pcd-input pcd-wide" placeholder="说明" />
        </div>
        <div class="pcd-actions">
          <button class="pcd-btn pcd-btn--secondary" :disabled="saving" @click="reorderPrincipalBySort">按排序值重排</button>
          <button class="pcd-btn pcd-btn--primary" :disabled="saving" @click="createPrincipal">新增</button>
        </div>
      </div>

      <div class="pcd-table-wrap">
        <table class="pcd-table">
          <thead>
            <tr>
              <th>编码</th><th>名称</th><th>排序</th><th>状态</th><th>说明</th><th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredPrincipal" :key="row.code">
              <td>{{ row.code }}</td>
              <td><input v-model.trim="row.name" class="pcd-input" /></td>
              <td><input v-model.number="row.sortOrder" type="number" class="pcd-input" /></td>
              <td>{{ row.status }}</td>
              <td><input v-model.trim="row.description" class="pcd-input" /></td>
              <td class="pcd-op-col">
                <button class="pcd-mini" :disabled="saving" @click="savePrincipalInline(row)">保存</button>
                <button class="pcd-mini" :disabled="saving" @click="togglePrincipalStatus(row)">{{ row.status === 'ENABLED' ? '停用' : '启用' }}</button>
              </td>
            </tr>
            <tr v-if="!loading && !filteredPrincipal.length"><td colspan="6" class="pcd-empty">暂无数据</td></tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>

<style scoped>
.pcd-page {
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
  background: #f9f9ff;
  color: #111c2d;
  min-height: 100%;
  padding: 12px;
}

.pcd-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
}

.pcd-title {
  margin: 0;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.1px;
  font-size: 22px;
}

.pcd-sub {
  margin: 4px 0 0;
  color: #475569;
  font-size: 13px;
}

.pcd-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.pcd-tab {
  height: 32px;
  border: 1px solid rgba(196, 197, 217, 0.15);
  border-radius: 4px;
  background: #ffffff;
  padding: 0 12px;
  font-size: 13px;
  cursor: pointer;
  color: #0f172a;
}

.pcd-tab--active {
  color: #ffffff;
  border: 0;
  background: linear-gradient(135deg, #0037d0 0%, #1b4dff 100%);
}

.pcd-panel {
  background: #f0f3ff;
  border-radius: 6px;
  padding: 10px;
  margin-bottom: 10px;
}

.pcd-panel-title {
  margin: 0 0 8px;
  font-size: 14px;
}

.pcd-form-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(120px, 1fr));
  gap: 8px;
}

.pcd-form-grid--cause {
  grid-template-columns: repeat(7, minmax(120px, 1fr));
}

.pcd-form-grid--principal {
  grid-template-columns: repeat(5, minmax(120px, 1fr));
}

.pcd-wide {
  grid-column: span 2;
}

.pcd-filter-grid {
  display: grid;
  grid-template-columns: 1fr 220px;
  gap: 8px;
}

.pcd-actions {
  margin-top: 8px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.pcd-table-wrap {
  background: #f0f3ff;
  border-radius: 6px;
  padding: 10px;
}

.pcd-table {
  width: 100%;
  border-collapse: collapse;
  background: #ffffff;
  border-radius: 6px;
  overflow: hidden;
}

.pcd-table th,
.pcd-table td {
  padding: 8px;
  text-align: left;
  font-size: 13px;
}

.pcd-table thead th {
  background: #f8faff;
  position: sticky;
  top: 0;
  z-index: 1;
}

.pcd-table tbody tr:nth-child(even) {
  background: #f9f9ff;
}

.pcd-input {
  height: 32px;
  border: 1px solid rgba(196, 197, 217, 0.15);
  border-radius: 4px;
  background: #ffffff;
  padding: 0 10px;
  font-size: 13px;
  outline: none;
  width: 100%;
  box-sizing: border-box;
}

.pcd-input:focus {
  border: 2px solid #0037d0;
}

.pcd-btn {
  height: 32px;
  border-radius: 4px;
  border: 0;
  padding: 0 12px;
  cursor: pointer;
}

.pcd-btn:disabled,
.pcd-mini:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pcd-btn--primary {
  color: #fff;
  background: linear-gradient(135deg, #0037d0 0%, #1b4dff 100%);
}

.pcd-btn--secondary {
  background: #ffffff;
  border: 1px solid rgba(196, 197, 217, 0.15);
  color: #0f172a;
}

.pcd-mini {
  height: 28px;
  border: 1px solid rgba(196, 197, 217, 0.15);
  border-radius: 4px;
  background: #ffffff;
  cursor: pointer;
}

.pcd-op-col {
  display: flex;
  gap: 6px;
}

.pcd-tip {
  margin: 8px 0;
  font-size: 13px;
}

.pcd-tip--ok {
  color: #1d4ed8;
}

.pcd-tip--err {
  color: #b91c1c;
}

.pcd-empty {
  text-align: center;
  color: #64748b;
}

@media (max-width: 1360px) {
  .pcd-form-grid,
  .pcd-form-grid--cause,
  .pcd-form-grid--principal {
    grid-template-columns: 1fr 1fr;
  }

  .pcd-wide {
    grid-column: auto;
  }
}
</style>
