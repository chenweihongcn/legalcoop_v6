<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { platformAuditApi } from '../../api/platform'

const loading = ref(true)
const error = ref('')
const items = ref<any[]>([])
const total = ref(0)
const page = ref(1)
const size = ref(20)

// Filters
const filterAction = ref('')
const filterResult = ref('')
const filterOperator = ref('')

// Detail sidebar
const selectedId = ref<string | null>(null)
const detailLoading = ref(false)
const detailError = ref('')
const detail = ref<any>(null)

async function fetchList() {
  loading.value = true; error.value = ''
  try {
    const params: Record<string, any> = { page: page.value, size: size.value }
    if (filterAction.value) params.actionCode = filterAction.value
    if (filterResult.value) params.resultCode = filterResult.value
    if (filterOperator.value) params.operatorId = filterOperator.value
    const data = await platformAuditApi.listEvents(params)
    items.value = data?.items || []
    total.value = data?.total || 0
  } catch (e: unknown) {
    if ((e as any)?.response?.status === 403) error.value = '无权限查看审计列表 (403)'
    else error.value = e instanceof Error ? e.message : '加载失败'
  } finally { loading.value = false }
}

async function openDetail(auditId: string) {
  selectedId.value = auditId; detailLoading.value = true; detailError.value = ''; detail.value = null
  try { detail.value = await platformAuditApi.getDetail(auditId) }
  catch (e: unknown) {
    if ((e as any)?.response?.status === 403) detailError.value = '无权限查看审计详情 (403 Forbidden)\n需要 platform.audit.view_sensitive 权限'
    else if ((e as any)?.response?.status === 404) detailError.value = '审计记录不存在'
    else detailError.value = e instanceof Error ? e.message : '加载失败'
  } finally { detailLoading.value = false }
}

function closeDetail() { selectedId.value = null; detail.value = null; detailError.value = '' }

function prevPage() { if (page.value > 1) { page.value--; fetchList() } }
function nextPage() { if (page.value * size.value < total.value) { page.value++; fetchList() } }
function applyFilter() { page.value = 1; fetchList() }

// CSV Export
const exporting = ref(false)
async function exportCsv() {
  exporting.value = true
  try {
    // Fetch all data (up to 500) for export
    const params: Record<string, any> = { page: 1, size: 500 }
    if (filterAction.value) params.actionCode = filterAction.value
    if (filterResult.value) params.resultCode = filterResult.value
    if (filterOperator.value) params.operatorId = filterOperator.value
    const data = await platformAuditApi.listEvents(params)
    const rows = data?.items || []
    if (!rows.length) { alert('无数据可导出'); return }
    const headers = ['时间', '动作', '操作人', '目标类型', '目标ID', '结果', '摘要']
    const csvRows = [headers.join(',')]
    for (const r of rows) {
      csvRows.push([
        `"${r.createdAt?.substring(0, 19) || ''}"`,
        `"${auditActionLabels[r.actionCode] || r.actionCode}"`,
        `"${r.operatorId}"`,
        `"${targetTypeLabels[r.targetType] || r.targetType}"`,
        `"${r.targetId || ''}"`,
        `"${resultLabels[r.resultCode] || r.resultCode}"`,
        `"${(r.summary || '').replace(/"/g, '""')}"`
      ].join(','))
    }
    const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `审计报告_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  } catch (e: unknown) { alert('导出失败: ' + (e instanceof Error ? e.message : '未知错误')) }
  finally { exporting.value = false }
}

const auditActionLabels: Record<string, string> = {
  PLATFORM_HEALTH_VIEW: '查看平台健康', PLATFORM_TENANT_LIST_VIEW: '查看租户列表',
  PLATFORM_TENANT_DETAIL_VIEW: '查看租户详情', PLATFORM_AUDIT_VIEW: '查看审计',
  PLATFORM_TICKET_VIEW: '查看工单', PLATFORM_TICKET_CREATE: '创建工单',
  PLATFORM_TENANT_CREATE: '创建租户', PLATFORM_TENANT_DELETE: '删除租户',
  PLATFORM_USER_RESET_PASSWORD: '重置密码', PLATFORM_STATUS_UPDATE: '更新状态',
  PLATFORM_ADMIN_CREATE: '创建管理员', PLATFORM_ADMIN_DISABLE: '禁用管理员',
  PLATFORM_ADMIN_ENABLE: '启用管理员', PLATFORM_ADMIN_ROLE_CHANGE: '修改角色',
  PLATFORM_ADMIN_RESET_PWD: '重置管理员密码', PLATFORM_ADMIN_EMAIL_UPDATE: '修改管理员邮箱',
  PLATFORM_TENANT_PURGED: '清除租户', PLATFORM_TENANT_CREATED: '创建租户',
  PLATFORM_DASHBOARD_VIEW: '查看仪表盘', PLATFORM_RECENT_TICKETS_VIEW: '查看最近工单',
  PLATFORM_ATTENTION_TENANTS_VIEW: '查看关注租户',
}

// Action category for coloring
function actionCategory(code: string): string {
  if (code.includes('CREATE') || code.includes('ENABLE')) return 'create'
  if (code.includes('DELETE') || code.includes('DISABLE')) return 'danger'
  if (code.includes('RESET') || code.includes('UPDATE') || code.includes('CHANGE') || code.includes('STATUS')) return 'modify'
  return 'view'
}

const resultLabels: Record<string, string> = { SUCCESS: '成功', OK: '成功', FAILURE: '失败', DENIED: '拒绝', ERROR: '错误' }
const targetTypeLabels: Record<string, string> = { TENANT: '租户', USER: '用户', CASE: '案件', TICKET: '工单', PLATFORM: '平台', SYSTEM: '系统' }

onMounted(fetchList)
</script>

<template>
  <div class="platform-audit">
    <div class="page-header">
      <h1>📋 平台审计台账</h1>
      <button class="btn-export" :disabled="exporting" @click="exportCsv">{{ exporting ? '导出中...' : '📥 导出 CSV' }}</button>
    </div>

    <!-- Filters -->
    <div class="filter-bar">
      <select v-model="filterAction" class="filter-select" @change="applyFilter">
        <option value="">全部动作</option>
        <optgroup label="查看操作">
          <option value="PLATFORM_HEALTH_VIEW">查看平台健康</option>
          <option value="PLATFORM_TENANT_LIST_VIEW">查看租户列表</option>
          <option value="PLATFORM_TENANT_DETAIL_VIEW">查看租户详情</option>
        </optgroup>
        <optgroup label="租户管理">
          <option value="PLATFORM_TENANT_CREATE">创建租户</option>
          <option value="PLATFORM_TENANT_DELETE">删除租户</option>
          <option value="PLATFORM_STATUS_UPDATE">更新状态</option>
          <option value="PLATFORM_USER_RESET_PASSWORD">重置密码</option>
        </optgroup>
        <optgroup label="管理员操作">
          <option value="PLATFORM_ADMIN_CREATE">创建管理员</option>
          <option value="PLATFORM_ADMIN_DISABLE">禁用管理员</option>
          <option value="PLATFORM_ADMIN_ENABLE">启用管理员</option>
          <option value="PLATFORM_ADMIN_ROLE_CHANGE">修改管理员角色</option>
          <option value="PLATFORM_ADMIN_RESET_PWD">重置管理员密码</option>
          <option value="PLATFORM_ADMIN_EMAIL_UPDATE">修改管理员邮箱</option>
        </optgroup>
        <optgroup label="工单">
          <option value="PLATFORM_TICKET_CREATE">创建工单</option>
          <option value="PLATFORM_TICKET_VIEW">查看工单</option>
        </optgroup>
      </select>
      <select v-model="filterResult" class="filter-select" @change="applyFilter">
        <option value="">全部结果</option>
        <option value="SUCCESS">成功</option>
        <option value="FAILURE">失败</option>
        <option value="DENIED">拒绝</option>
      </select>
      <input v-model="filterOperator" class="filter-input" placeholder="操作人ID..." @keyup.enter="applyFilter" />
      <button class="btn-search" @click="applyFilter">查询</button>
      <span class="filter-total">共 {{ total }} 条</span>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-state"><div class="spinner"></div><span>加载中...</span></div>

    <!-- Error -->
    <div v-else-if="error" class="error-state">
      <span class="error-icon">⚠</span><p>{{ error }}</p>
      <button class="btn-retry" @click="fetchList">重试</button>
    </div>

    <!-- List -->
    <template v-else>
      <table class="audit-table">
        <thead>
          <tr><th>时间</th><th>动作</th><th>操作人</th><th>目标</th><th>结果</th><th>摘要</th></tr>
        </thead>
        <tbody>
          <tr v-for="ev in items" :key="ev.auditId" @click="openDetail(ev.auditId)"
              :class="{ clickable: true, selected: selectedId === ev.auditId }">
            <td class="mono">{{ ev.createdAt?.substring(0, 19) }}</td>
            <td><span class="action-badge" :class="actionCategory(ev.actionCode)">{{ auditActionLabels[ev.actionCode] || ev.actionCode }}</span></td>
            <td>{{ ev.operatorId }}</td>
            <td>{{ targetTypeLabels[ev.targetType] || ev.targetType }}{{ ev.targetId ? ':' + ev.targetId : '' }}</td>
            <td><span :class="['result-badge', ev.resultCode === 'SUCCESS' || ev.resultCode === 'OK' ? 'ok' : 'fail']">{{ resultLabels[ev.resultCode] || ev.resultCode }}</span></td>
            <td class="summary-cell">{{ ev.summary }}</td>
          </tr>
          <tr v-if="!items.length"><td colspan="6" class="empty">暂无审计记录</td></tr>
        </tbody>
      </table>

      <div class="pagination">
        <button @click="prevPage" :disabled="page <= 1" class="page-btn">上一页</button>
        <span class="page-info">第 {{ page }} 页 / 共 {{ total }} 条</span>
        <button @click="nextPage" :disabled="page * size >= total" class="page-btn">下一页</button>
      </div>
    </template>

    <!-- Detail Sidebar -->
    <Transition name="slide">
      <div v-if="selectedId" class="detail-sidebar" @click.self="closeDetail">
        <div class="detail-panel">
          <div class="detail-header">
            <h2>审计详情</h2>
            <button class="close-btn" @click="closeDetail">✕</button>
          </div>

          <div v-if="detailLoading" class="loading-state"><div class="spinner"></div><span>加载中...</span></div>

          <div v-else-if="detailError" class="error-state-inline">
            <span class="error-icon">🔒</span>
            <p style="white-space: pre-line;">{{ detailError }}</p>
          </div>

          <div v-else-if="detail" class="detail-body">
            <dl>
              <dt>审计 ID</dt><dd class="mono">{{ detail.auditId }}</dd>
              <dt>动作</dt><dd><span class="action-badge" :class="actionCategory(detail.actionCode)">{{ auditActionLabels[detail.actionCode] || detail.actionCode }}</span></dd>
              <dt>操作人</dt><dd>{{ detail.operatorId }} ({{ detail.operatorRole }})</dd>
              <dt>目标类型</dt><dd>{{ targetTypeLabels[detail.targetType] || detail.targetType }}</dd>
              <dt>目标 ID</dt><dd>{{ detail.targetId || '—' }}</dd>
              <dt>结果</dt><dd><span :class="['result-badge', detail.resultCode === 'SUCCESS' || detail.resultCode === 'OK' ? 'ok' : 'fail']">{{ resultLabels[detail.resultCode] || detail.resultCode }}</span></dd>
              <dt>请求 ID</dt><dd class="mono">{{ detail.requestId }}</dd>
              <dt>时间</dt><dd>{{ detail.createdAt }}</dd>
              <dt>摘要</dt><dd>{{ detail.summary }}</dd>
              <dt>详情 JSON</dt><dd><pre class="json-block">{{ detail.detailJson }}</pre></dd>
            </dl>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.platform-audit h1 { font-size: 18px; font-weight: 600; color: #111111; margin: 0; }
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.btn-export {
  padding: 6px 16px; background: #ffffff; border: 1px solid #dcdfe6;
  border-radius: 2px; color: #333333; cursor: pointer; font-size: 12px; transition: all 0.2s;
}
.btn-export:hover { color: #0064c8; border-color: #0064c8; }
.btn-export:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-export:disabled:hover { border-color: #dcdfe6; color: #333333; }

.filter-bar { display: flex; gap: 12px; margin-bottom: 16px; align-items: center; flex-wrap: wrap; }
.filter-select {
  background: #ffffff; border: 1px solid #dcdfe6; color: #333333;
  border-radius: 2px; padding: 6px 12px; font-size: 12px; min-width: 140px; transition: border-color 0.2s;
}
.filter-select:focus { border-color: #0064c8; outline: none; }
.filter-input {
  background: #ffffff; border: 1px solid #dcdfe6; color: #333333;
  border-radius: 2px; padding: 6px 12px; font-size: 12px; width: 140px; transition: border-color 0.2s;
}
.filter-input:focus { outline: none; border-color: #0064c8; }
.btn-search {
  padding: 6px 16px; background: #0064c8; border: 1px solid #0064c8;
  border-radius: 2px; color: white; font-size: 12px; cursor: pointer; transition: all 0.2s;
}
.btn-search:hover { background: #004ea1; border-color: #004ea1; }
.filter-total { font-size: 12px; color: #888888; margin-left: auto; }

.audit-table { width: 100%; border-collapse: collapse; border: 1px solid #ebeef5; border-bottom: none; }
.audit-table th { text-align: left; padding: 10px 16px; font-size: 12px; color: #73777a; background: #f5f7fa; border-bottom: 1px solid #ebeef5; font-weight: 500; }
.audit-table td { padding: 10px 16px; font-size: 12px; border-bottom: 1px solid #ebeef5; color: #333333; background: #ffffff; }
.clickable { cursor: pointer; transition: background 0.15s; }
.clickable:hover { background: #f5f7fa; }
.clickable.selected { background: #e6f0fa; }
.mono { font-family: monospace; font-size: 12px; color: #888888; }
.empty { text-align: center; color: #888888; padding: 60px !important; }

.action-badge { padding: 2px 6px; border-radius: 2px; font-size: 12px; border: 1px solid currentColor; }
.action-badge.view { background: #e6f0fa; color: #0064c8; border-color: #b3d8ff; }
.action-badge.create { background: #f6ffed; color: #00a700; border-color: #b7eb8f; }
.action-badge.modify { background: #fffbe6; color: #f59e0b; border-color: #ffe58f; }
.action-badge.danger { background: #fff1f0; color: #d93026; border-color: #ffa39e; }
.result-badge { padding: 2px 6px; border-radius: 2px; font-size: 12px; }
.result-badge.ok { color: #00a700; }
.result-badge.fail { color: #d93026; }
.summary-cell { max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #666666; }

.pagination { display: flex; align-items: center; justify-content: center; gap: 16px; margin-top: 16px; }
.page-btn {
  background: #ffffff; color: #333333; border: 1px solid #dcdfe6;
  border-radius: 2px; padding: 6px 12px; cursor: pointer; font-size: 12px; transition: all 0.2s;
}
.page-btn:hover { color: #0064c8; border-color: #0064c8; }
.page-btn:disabled { opacity: 0.5; cursor: not-allowed; border-color: #dcdfe6; color: #333333; }
.page-info { font-size: 12px; color: #666666; }

/* Loading & Error */
.loading-state { display: flex; align-items: center; gap: 8px; padding: 60px; justify-content: center; color: #888888; font-size: 13px; }
.spinner { width: 16px; height: 16px; border: 2px solid #ebeef5; border-top-color: #0064c8; border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.error-state { text-align: center; padding: 40px; background: #fff1f0; border: 1px solid #ffa39e; border-radius: 2px; }
.error-icon { font-size: 24px; color: #d93026; }
.error-state p { color: #d93026; font-size: 13px; margin: 12px 0; }
.btn-retry { background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-retry:hover { border-color: #0064c8; color: #0064c8; }

/* Detail Sidebar */
.detail-sidebar {
  position: fixed; top: 0; right: 0; bottom: 0; left: 0;
  background: rgba(0,0,0,0.4); z-index: 100; display: flex; justify-content: flex-end;
}
.detail-panel {
  width: 560px; background: #ffffff; border-left: 1px solid #dcdfe6;
  padding: 24px; overflow-y: auto; height: 100%; box-shadow: -4px 0 12px rgba(0,0,0,0.05);
}
.detail-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid #f5f7fa; }
.detail-header h2 { font-size: 18px; font-weight: 600; color: #111111; margin: 0; }
.close-btn { background: none; border: none; color: #888888; font-size: 18px; cursor: pointer; transition: color 0.15s; }
.close-btn:hover { color: #333333; }
.detail-body dl { display: grid; grid-template-columns: 90px 1fr; gap: 12px; margin: 0; }
.detail-body dt { font-size: 12px; color: #666666; }
.detail-body dd { font-size: 13px; color: #111111; word-break: break-all; margin: 0; }
.json-block { background: #fafafa; padding: 12px; border: 1px solid #ebeef5; border-radius: 2px; font-size: 12px; font-family: monospace; white-space: pre-wrap; max-height: 300px; overflow-y: auto; color: #333333; margin-top: 8px; }

.error-state-inline { text-align: center; padding: 32px; background: #fff1f0; border: 1px solid #ffa39e; border-radius: 2px; }
.error-state-inline .error-icon { font-size: 24px; color: #d93026; }
.error-state-inline p { color: #d93026; font-size: 13px; margin-top: 12px; }

/* Transition */
.slide-enter-active, .slide-leave-active { transition: opacity 0.2s; }
.slide-enter-active .detail-panel, .slide-leave-active .detail-panel { transition: transform 0.25s ease; }
.slide-enter-from { opacity: 0; }
.slide-enter-from .detail-panel { transform: translateX(100%); }
.slide-leave-to { opacity: 0; }
.slide-leave-to .detail-panel { transform: translateX(100%); }
</style>
