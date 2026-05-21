<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { platformDictConfigApi, type PlatformProcedureCategoryDictItem } from '../../api/platform'

const loading = ref(false)
const saving = ref(false)
const message = ref('')
const error = ref('')

const list = ref<PlatformProcedureCategoryDictItem[]>([])

const filters = reactive({
  keyword: '',
  status: '',
})

const form = reactive({
  code: '',
  name: '',
  parentCode: '',
  level: 1,
  sortOrder: 100,
  status: 'ENABLED',
  description: '',
})

const filtered = computed(() => {
  const kw = filters.keyword.trim().toLowerCase()
  return list.value.filter((x) => {
    if (filters.status && x.status !== filters.status) return false
    if (!kw) return true
    return (
      String(x.code || '').toLowerCase().includes(kw) ||
      String(x.name || '').toLowerCase().includes(kw) ||
      String(x.parentCode || '').toLowerCase().includes(kw)
    )
  })
})

function setMessage(msg: string) {
  message.value = msg
  setTimeout(() => {
    if (message.value === msg) message.value = ''
  }, 2400)
}

async function loadList() {
  loading.value = true
  error.value = ''
  try {
    list.value = await platformDictConfigApi.listProcedureCategories()
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function createItem() {
  if (!form.code.trim() || !form.name.trim()) {
    error.value = '编码和名称必填'
    return
  }
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.createProcedureCategory({
      code: form.code.trim(),
      name: form.name.trim(),
      parentCode: form.parentCode.trim() || null,
      level: Number(form.level) || 1,
      sortOrder: Number(form.sortOrder) || 100,
      status: form.status,
      description: form.description.trim() || undefined,
    })
    form.code = ''
    form.name = ''
    form.parentCode = ''
    form.level = 1
    form.sortOrder = 100
    form.status = 'ENABLED'
    form.description = ''
    await loadList()
    setMessage('已新增字典项')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '新增失败'
  } finally {
    saving.value = false
  }
}

async function toggleStatus(item: PlatformProcedureCategoryDictItem) {
  const next = item.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'
  saving.value = true
  error.value = ''
  try {
    await platformDictConfigApi.patchProcedureCategoryStatus(item.code, next)
    item.status = next
    setMessage(`已切换为 ${next}`)
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '状态更新失败'
  } finally {
    saving.value = false
  }
}

async function saveInline(item: PlatformProcedureCategoryDictItem) {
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
    setMessage('已保存')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '保存失败'
  } finally {
    saving.value = false
  }
}

onMounted(loadList)
</script>

<template>
  <section class="pcd-page">
    <header class="pcd-header">
      <div>
        <h1 class="pcd-title">字典与分类中心</h1>
        <p class="pcd-sub">当前已接入：程序分类字典（platform_app.procedure_category_dict）</p>
      </div>
      <button class="pcd-btn pcd-btn--secondary" :disabled="loading" @click="loadList">刷新</button>
    </header>

    <div class="pcd-panel">
      <h3 class="pcd-panel-title">新增程序分类</h3>
      <div class="pcd-form-grid">
        <input v-model.trim="form.code" class="pcd-input" placeholder="编码（唯一）" />
        <input v-model.trim="form.name" class="pcd-input" placeholder="名称" />
        <input v-model.trim="form.parentCode" class="pcd-input" placeholder="父编码（可选）" />
        <input v-model.number="form.level" type="number" class="pcd-input" placeholder="层级" />
        <input v-model.number="form.sortOrder" type="number" class="pcd-input" placeholder="排序" />
        <select v-model="form.status" class="pcd-input">
          <option value="ENABLED">ENABLED</option>
          <option value="DISABLED">DISABLED</option>
        </select>
        <input v-model.trim="form.description" class="pcd-input pcd-wide" placeholder="说明" />
      </div>
      <div class="pcd-actions">
        <button class="pcd-btn pcd-btn--primary" :disabled="saving" @click="createItem">新增</button>
      </div>
    </div>

    <div class="pcd-panel">
      <h3 class="pcd-panel-title">检索</h3>
      <div class="pcd-filter-grid">
        <input v-model.trim="filters.keyword" class="pcd-input" placeholder="关键词（code/name/parentCode）" />
        <select v-model="filters.status" class="pcd-input">
          <option value="">全部状态</option>
          <option value="ENABLED">ENABLED</option>
          <option value="DISABLED">DISABLED</option>
        </select>
      </div>
    </div>

    <p v-if="message" class="pcd-tip pcd-tip--ok">{{ message }}</p>
    <p v-if="error" class="pcd-tip pcd-tip--err">{{ error }}</p>

    <div class="pcd-table-wrap">
      <table class="pcd-table">
        <thead>
          <tr>
            <th>编码</th>
            <th>名称</th>
            <th>父编码</th>
            <th>层级</th>
            <th>排序</th>
            <th>状态</th>
            <th>说明</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in filtered" :key="row.code">
            <td>{{ row.code }}</td>
            <td><input v-model.trim="row.name" class="pcd-input" /></td>
            <td><input v-model.trim="row.parentCode" class="pcd-input" /></td>
            <td><input v-model.number="row.level" type="number" class="pcd-input" /></td>
            <td><input v-model.number="row.sortOrder" type="number" class="pcd-input" /></td>
            <td>{{ row.status }}</td>
            <td><input v-model.trim="row.description" class="pcd-input" /></td>
            <td class="pcd-op-col">
              <button class="pcd-mini" :disabled="saving" @click="saveInline(row)">保存</button>
              <button class="pcd-mini" :disabled="saving" @click="toggleStatus(row)">{{ row.status === 'ENABLED' ? '停用' : '启用' }}</button>
            </td>
          </tr>
          <tr v-if="!loading && !filtered.length">
            <td colspan="8" class="pcd-empty">暂无数据</td>
          </tr>
        </tbody>
      </table>
    </div>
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

.pcd-wide { grid-column: span 2; }

.pcd-filter-grid {
  display: grid;
  grid-template-columns: 1fr 200px;
  gap: 8px;
}

.pcd-actions {
  margin-top: 8px;
  display: flex;
  justify-content: flex-end;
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

.pcd-tip--ok { color: #1d4ed8; }
.pcd-tip--err { color: #b91c1c; }
.pcd-empty {
  text-align: center;
  color: #64748b;
}

@media (max-width: 1280px) {
  .pcd-form-grid {
    grid-template-columns: 1fr 1fr;
  }
  .pcd-wide { grid-column: auto; }
}
</style>
