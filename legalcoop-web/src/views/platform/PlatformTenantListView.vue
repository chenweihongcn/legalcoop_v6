<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { platformTenantApi } from '../../api/platform'
import { pinyin } from 'pinyin-pro'

const router = useRouter()
const loading = ref(true)
const error = ref('')
const searchKeyword = ref('')
const allItems = ref<any[]>([])

const filteredItems = computed(() => {
  if (!searchKeyword.value) return allItems.value
  const kw = searchKeyword.value.toLowerCase()
  return allItems.value.filter((t: any) =>
    t.tenantId?.toLowerCase().includes(kw) || t.tenantName?.toLowerCase().includes(kw)
  )
})

async function fetchTenants() {
  loading.value = true; error.value = ''
  try {
    const data = await platformTenantApi.listTenants()
    allItems.value = data?.items || []
  } catch (e: unknown) {
    if ((e as any)?.response?.status === 403) {
      error.value = '无权限查看租户列表 (403 Forbidden)'
    } else {
      error.value = e instanceof Error ? e.message : '加载失败'
    }
  } finally { loading.value = false }
}

function goDetail(tenantId: string) {
  router.push({ name: 'platform-tenant-detail', params: { tenantId } })
}

// ── Create Tenant ──
const showCreateForm = ref(false)
const createForm = ref({
  tenantName: '',
  slug: '',
  adminLoginName: 'admin',
  adminPassword: 'admin123',
  adminDisplayName: '管理员',
})
const slugTouched = ref(false)
const creating = ref(false)
const createMsg = ref('')
const createResult = ref<any>(null)
const toastVisible = ref(false)
const toastText = ref('')
const toastType = ref<'success' | 'error' | 'info'>('info')
let toastTimer: ReturnType<typeof setTimeout> | null = null

function showToast(message: string, type: 'success' | 'error' | 'info' = 'info', duration = 2600) {
  toastText.value = message
  toastType.value = type
  toastVisible.value = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastVisible.value = false }, duration)
}

function resetCreateForm() {
  createForm.value = {
    tenantName: '', slug: '',
    adminLoginName: 'admin', adminPassword: 'admin123', adminDisplayName: '管理员',
  }
  slugTouched.value = false
  createMsg.value = ''
  createResult.value = null
}

function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
}

function suggestSlugFromTenantName(name: string): string {
  const pinyinText = pinyin(name || '', { toneType: 'none', separator: '' })
  return normalizeSlug(String(pinyinText || ''))
}

function syncSuggestedSlugIfAllowed() {
  if (slugTouched.value) return
  createForm.value.slug = suggestSlugFromTenantName(createForm.value.tenantName)
}

function handleTenantNameInput() {
  syncSuggestedSlugIfAllowed()
}

function handleSlugInput() {
  slugTouched.value = true
  createForm.value.slug = normalizeSlug(createForm.value.slug)
}

function regenerateSlug() {
  slugTouched.value = false
  syncSuggestedSlugIfAllowed()
}

async function createTenant() {
  if (!createForm.value.tenantName.trim() || !createForm.value.slug.trim()) {
    createMsg.value = '团队名称和 slug 不能为空'
    return
  }
  creating.value = true; createMsg.value = ''; createResult.value = null
  try {
    const res = await platformTenantApi.createTenant({
      tenantName: createForm.value.tenantName.trim(),
      slug: createForm.value.slug.trim(),
      adminLoginName: createForm.value.adminLoginName.trim() || undefined,
      adminPassword: createForm.value.adminPassword.trim() || undefined,
      adminDisplayName: createForm.value.adminDisplayName.trim() || undefined,
    })
    if (res.code === 'OK') {
      createResult.value = res.data
      createMsg.value = '创建成功！'
      showToast('团队创建成功', 'success')
      fetchTenants()
    } else {
      createMsg.value = res.message || '创建失败'
      showToast(createMsg.value, 'error')
    }
  } catch (e: unknown) {
    const msg = (e as any)?.response?.data?.message
    if ((e as any)?.response?.status === 403) createMsg.value = '无权限创建团队 (403)'
    else createMsg.value = msg || '创建失败'
    showToast(createMsg.value, 'error')
  } finally { creating.value = false }
}

// ── Delete Tenant ──
const deleting = ref<string | null>(null)
const deleteMsg = ref('')
const pendingDeleteTenant = ref<any | null>(null)
const hardDeleteMode = ref(false)

function requestDeleteTenant(tenant: any) {
  pendingDeleteTenant.value = tenant
  hardDeleteMode.value = false
}

function requestHardDeleteTenant(tenant: any) {
  pendingDeleteTenant.value = tenant
  hardDeleteMode.value = true
}

function cancelDeleteTenant() {
  pendingDeleteTenant.value = null
  hardDeleteMode.value = false
}

async function confirmDeleteTenant() {
  if (!pendingDeleteTenant.value) return
  const tenant = pendingDeleteTenant.value
  deleting.value = tenant.tenantId; deleteMsg.value = ''
  try {
    const res = await platformTenantApi.deleteTenant(tenant.tenantId, { hard: hardDeleteMode.value })
    if (res.code === 'OK') {
      deleteMsg.value = hardDeleteMode.value
        ? `团队 ${tenant.tenantName} 已彻底删除`
        : `团队 ${tenant.tenantName} 已删除`
      showToast(deleteMsg.value, 'success')
      setTimeout(() => { deleteMsg.value = '' }, 3000)
      fetchTenants()
    } else {
      deleteMsg.value = res.code === 'AUDIT_LOG_IMMUTABLE'
        ? '团队删除失败，历史文件审计记录必须保留。'
        : '团队删除失败，请稍后重试或联系管理员。'
      showToast(deleteMsg.value, 'error')
    }
  } catch (e: unknown) {
    const code = (e as any)?.response?.data?.code
    if ((e as any)?.response?.status === 403) deleteMsg.value = '无权限删除团队 (403)'
    else if (code === 'AUDIT_LOG_IMMUTABLE') deleteMsg.value = '团队删除失败，历史文件审计记录必须保留。'
    else deleteMsg.value = '团队删除失败，请稍后重试或联系管理员。'
    showToast(deleteMsg.value, 'error')
  } finally {
    deleting.value = null
    pendingDeleteTenant.value = null
    hardDeleteMode.value = false
  }
}

onMounted(fetchTenants)
</script>

<template>
  <div class="platform-tenant-list">
    <div v-if="toastVisible" :class="['op-toast', toastType]">{{ toastText }}</div>
    <div class="page-header">
      <h1>租户管理</h1>
      <button class="btn-create-tenant" @click="showCreateForm = !showCreateForm">
        {{ showCreateForm ? '✕ 关闭' : '➕ 新建团队' }}
      </button>
    </div>

    <!-- Create Tenant Form -->
    <div v-if="showCreateForm" class="create-form-card">
      <h3>🏢 新建团队</h3>
      <div class="create-grid">
        <label>
          团队名称 <span class="required">*</span>
          <input v-model="createForm.tenantName" class="form-input" placeholder="例: 亮剑律师事务所"
                 @input="handleTenantNameInput" />
        </label>
        <label>
          Slug <span class="required">*</span>
          <div class="slug-row">
            <input v-model="createForm.slug" class="form-input mono" placeholder="例: liangjianlaw (仅小写字母/数字，不含-)" @input="handleSlugInput" />
            <button type="button" class="btn-regenerate" @click="regenerateSlug">重新生成</button>
          </div>
          <span class="hint">用于登录 URL: /t/<b>{{ createForm.slug || '...' }}</b>/login</span>
        </label>
        <label>
          管理员登录名
          <input v-model="createForm.adminLoginName" class="form-input" placeholder="admin" />
        </label>
        <label>
          管理员密码
          <input v-model="createForm.adminPassword" class="form-input" type="password" placeholder="留空则不创建管理员" />
        </label>
        <label>
          管理员显示名
          <input v-model="createForm.adminDisplayName" class="form-input" placeholder="管理员" />
        </label>
      </div>
      <div class="create-actions">
        <button @click="createTenant" :disabled="creating" class="btn-submit">
          {{ creating ? '创建中...' : '🚀 创建团队' }}
        </button>
        <button @click="showCreateForm = false; resetCreateForm()" class="btn-cancel">取消</button>
      </div>
      <span v-if="createMsg" :class="['create-msg', createMsg.includes('成功') ? 'ok' : 'err']">{{ createMsg }}</span>

      <!-- Create result -->
      <div v-if="createResult" class="create-result">
        <h4>✅ 团队创建成功</h4>
        <dl>
          <dt>团队 ID</dt><dd class="mono">{{ createResult.tenantId }}</dd>
          <dt>Slug</dt><dd class="mono">{{ createResult.slug }}</dd>
          <dt>名称</dt><dd>{{ createResult.tenantName }}</dd>
          <dt v-if="createResult.adminLoginName">管理员账号</dt>
          <dd v-if="createResult.adminLoginName" class="mono">{{ createResult.adminLoginName }}</dd>
        </dl>
        <p class="result-hint">登录地址: <code>/t/{{ createResult.slug }}/login</code></p>
      </div>
    </div>

    <div v-if="loading" class="loading-state">
      <div class="spinner"></div><span>加载中...</span>
    </div>

    <div v-else-if="error" class="error-state">
      <span class="error-icon">⚠</span>
      <p>{{ error }}</p>
      <button class="btn-retry" @click="fetchTenants">重试</button>
    </div>

    <template v-else>
      <div class="search-bar">
        <input v-model="searchKeyword" type="text" placeholder="搜索租户 ID 或名称..." class="search-input" />
      </div>

      <span v-if="deleteMsg" :class="['delete-msg', deleteMsg.includes('已删除') ? 'ok' : 'err']">{{ deleteMsg }}</span>

      <table class="tenant-table">
        <thead>
          <tr>
            <th>租户 ID</th><th>名称</th><th>状态</th><th>案件总数</th><th>创建时间</th><th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in filteredItems" :key="t.tenantId" @click="goDetail(t.tenantId)" class="clickable">
            <td class="mono">{{ t.tenantId }}</td>
            <td>{{ t.tenantName }}</td>
            <td>
              <span :class="['status-badge', t.status === 'ACTIVE' ? 'active' : t.status === 'DELETED' ? 'deleted' : 'inactive']">
                {{ t.status === 'ACTIVE' ? '正常' : t.status === 'DELETED' ? '已删除' : '已禁用' }}
              </span>
            </td>
            <td>{{ t.casesCount }}</td>
            <td>{{ t.createdAt?.substring(0, 10) }}</td>
            <td @click.stop>
              <button v-if="t.status !== 'DELETED'"
                      class="btn-delete"
                      :disabled="deleting === t.tenantId"
                      @click.stop="requestDeleteTenant(t)">
                {{ deleting === t.tenantId ? '...' : '🗑 删除' }}
              </button>
              <button v-else
                      class="btn-delete hard"
                      :disabled="deleting === t.tenantId"
                      @click.stop="requestHardDeleteTenant(t)">
                {{ deleting === t.tenantId ? '...' : '⚠ 彻底删除' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <p class="total-hint">共 {{ filteredItems.length }} 个租户</p>

      <div v-if="pendingDeleteTenant" class="confirm-overlay" @click.self="cancelDeleteTenant">
        <div class="confirm-card">
          <h4>确认删除团队</h4>
          <p>将删除团队 <b>{{ pendingDeleteTenant.tenantName }}</b>（{{ pendingDeleteTenant.tenantId }}）。</p>
          <p class="confirm-sub" v-if="!hardDeleteMode">此操作会将团队状态标记为已删除，并禁用所有用户。</p>
          <p class="confirm-sub danger" v-else>将物理删除该团队及其关联数据，操作不可恢复。</p>
          <label class="hard-delete-toggle">
            <input type="checkbox" v-model="hardDeleteMode" :disabled="!!deleting" />
            彻底删除（物理删除）
          </label>
          <div class="confirm-actions">
            <button class="btn-cancel" @click="cancelDeleteTenant" :disabled="!!deleting">取消</button>
            <button class="btn-delete" @click="confirmDeleteTenant" :disabled="!!deleting">
              {{ deleting ? '删除中...' : (hardDeleteMode ? '确认彻底删除' : '确认删除') }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.platform-tenant-list h1 { font-size: 18px; font-weight: 600; color: #111111; margin: 0; }
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.btn-create-tenant {
  background: #0064c8; color: #ffffff; border: 1px solid #0064c8;
  border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; font-weight: 400;
  transition: all 0.2s;
}
.btn-create-tenant:hover { background: #004ea1; border-color: #004ea1; }

.confirm-overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.4); z-index: 1100; display: flex; align-items: center; justify-content: center; }
.confirm-card { width: 420px; max-width: 92vw; background: #ffffff; border: 1px solid #dcdfe6; border-radius: 2px; padding: 24px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
.confirm-card h4 { margin: 0 0 16px; color: #111111; font-size: 16px; font-weight: 600; }
.confirm-card p { margin: 8px 0; color: #333333; font-size: 13px; }
.confirm-sub { color: #666666 !important; }
.confirm-sub.danger { color: #d93026 !important; }
.hard-delete-toggle { display: flex; align-items: center; gap: 8px; margin-top: 12px; color: #333333; font-size: 13px; }
.confirm-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 24px; }

.op-toast { position: fixed; top: 24px; right: 24px; z-index: 1200; padding: 10px 16px; border-radius: 2px; font-size: 13px; border: 1px solid; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
.op-toast.success { background: #f6ffed; color: #00a700; border-color: #b7eb8f; }
.op-toast.error { background: #fff1f0; color: #d93026; border-color: #ffa39e; }
.op-toast.info { background: #e6f0fa; color: #0064c8; border-color: #b3d8ff; }

/* Create form */
.create-form-card { background: #fafafa; border: 1px solid #ebeef5; border-radius: 2px; padding: 24px; margin-bottom: 20px; }
.create-form-card h3 { font-size: 14px; font-weight: 600; color: #111111; margin: 0 0 20px 0; }
.create-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.create-grid label { font-size: 12px; color: #666666; display: flex; flex-direction: column; gap: 8px; }
.required { color: #d93026; margin-left: 4px; }
.hint { font-size: 12px; color: #888888; margin-top: 4px; }
.hint b { color: #0064c8; }
.form-input { background: #ffffff; border: 1px solid #dcdfe6; color: #333333; border-radius: 2px; padding: 6px 12px; font-size: 13px; transition: border-color 0.2s; }
.form-input:focus { border-color: #0064c8; outline: none; }
.mono { font-family: Courier, monospace; }
.slug-row {
  display: flex;
  gap: 8px;
}
.slug-row .form-input {
  flex: 1;
}
.btn-regenerate {
  border: 1px solid #dcdfe6;
  border-radius: 2px;
  padding: 6px 10px;
  background: #ffffff;
  color: #333333;
  font-size: 12px;
  cursor: pointer;
}
.btn-regenerate:hover {
  border-color: #0064c8;
  color: #0064c8;
}
.create-actions { display: flex; gap: 8px; margin-top: 24px; }
.btn-submit { background: #0064c8; color: #ffffff; border: 1px solid #0064c8; border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-submit:hover { background: #004ea1; border-color: #004ea1; }
.btn-submit:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-cancel { background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-cancel:hover { color: #0064c8; border-color: #0064c8; }
.create-msg { font-size: 12px; display: block; margin-top: 12px; }
.create-msg.ok { color: #00a700; }
.create-msg.err { color: #d93026; }

/* Create result */
.create-result { margin-top: 20px; background: #e6f0fa; border: 1px solid #b3d8ff; border-radius: 2px; padding: 16px; }
.create-result h4 { font-size: 14px; color: #0064c8; margin: 0 0 12px 0; }
.create-result dl { display: grid; grid-template-columns: 100px 1fr; gap: 8px; font-size: 13px; margin: 0; }
.create-result dt { color: #666666; }
.create-result dd { color: #111111; margin: 0; }
.result-hint { font-size: 12px; color: #888888; margin-top: 16px; }
.result-hint code { background: #ffffff; border: 1px solid #dcdfe6; padding: 2px 6px; border-radius: 2px; color: #111111; }

/* Search */
.search-bar { margin-bottom: 16px; }
.search-input { background: #ffffff; border: 1px solid #dcdfe6; color: #333333; border-radius: 2px; padding: 6px 12px; width: 320px; font-size: 12px; transition: border-color 0.2s; }
.search-input:focus { border-color: #0064c8; outline: none; }

/* Table */
.tenant-table { width: 100%; border-collapse: collapse; border: 1px solid #ebeef5; border-bottom: none; }
.tenant-table th { text-align: left; padding: 10px 16px; font-size: 12px; color: #73777a; background: #f5f7fa; border-bottom: 1px solid #ebeef5; font-weight: 500; }
.tenant-table td { padding: 10px 16px; font-size: 12px; border-bottom: 1px solid #ebeef5; color: #333333; background: #ffffff; }
.clickable { cursor: pointer; transition: background 0.15s; }
.clickable:hover { background: #f5f7fa; }
.status-badge { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #333333; }
.status-badge::before { content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%; }
.status-badge.active::before { background: #00a700; }
.status-badge.inactive::before { background: #f59e0b; }
.status-badge.deleted::before { background: #d93026; }
.total-hint { font-size: 12px; color: #888888; margin-top: 16px; }

/* Delete */
.btn-delete { background: transparent; color: #0064c8; border: none; padding: 0; cursor: pointer; font-size: 12px; transition: color 0.15s; }
.btn-delete:hover { color: #004ea1; text-decoration: underline; }
.btn-delete:disabled { opacity: 0.3; cursor: not-allowed; text-decoration: none; }
.btn-delete.hard { color: #d93026; }
.btn-delete.hard:hover { color: #b02319; }
.deleted-label { font-size: 12px; color: #888888; font-style: italic; }
.delete-msg { font-size: 12px; display: block; margin-bottom: 12px; }
.delete-msg.ok { color: #00a700; }
.delete-msg.err { color: #d93026; }

/* Loading & Error */
.loading-state { display: flex; align-items: center; gap: 8px; padding: 60px; justify-content: center; color: #666666; font-size: 13px; }
.spinner { width: 16px; height: 16px; border: 2px solid #ebeef5; border-top-color: #0064c8; border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.error-state { text-align: center; padding: 32px; background: #fff1f0; border: 1px solid #ffa39e; border-radius: 2px; }
.error-icon { font-size: 24px; color: #d93026; }
.error-state p { color: #d93026; font-size: 13px; margin: 12px 0; }
.btn-retry { background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-retry:hover { border-color: #0064c8; color: #0064c8; }
</style>
