<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { platformDashboardApi } from '../../api/platform'

const router = useRouter()

const summary = ref<Record<string, any> | null>(null)
const attention = ref<any[]>([])
const recentTickets = ref<any[]>([])
const loading = ref(true)
const error = ref('')

async function fetchDashboard() {
  loading.value = true; error.value = ''
  try {
    const [s, a, t] = await Promise.all([
      platformDashboardApi.getSummary(),
      platformDashboardApi.getAttentionTenants(),
      platformDashboardApi.getRecentTickets(),
    ])
    summary.value = s
    attention.value = a?.items || []
    recentTickets.value = t?.items || []
  } catch (e: unknown) {
    if ((e as any)?.response?.status === 403) error.value = '无权限访问 (403)'
    else error.value = '加载失败'
  }
  finally { loading.value = false }
}

const statusColor = (s: string) => {
  if (s === 'OPEN') return '#f59e0b'
  if (s === 'IN_PROGRESS') return '#3b82f6'
  if (s === 'RESOLVED') return '#22c55e'
  if (s === 'CLOSED') return '#6b7280'
  if (s === 'ACTIVE') return '#22c55e'
  if (s === 'SUSPENDED') return '#ef4444'
  return '#8b8fa3'
}

const reasonIcon = (code: string) => {
  if (code === 'SUSPENDED') return '🚫'
  if (code === 'HIGH_TICKETS') return '🎫'
  if (code === 'STORAGE_HIGH') return '💾'
  return '⚠'
}

const priorityLabel = (p: string) => {
  if (p === 'HIGH') return '🔴'
  if (p === 'LOW') return '🟢'
  return '🟡'
}

function goTenant(id: string) { router.push(`/platform/tenants/${id}`) }
function goTickets() { router.push('/platform/tickets') }

onMounted(fetchDashboard)
</script>

<template>
  <div class="platform-dashboard">
    <div class="dash-header">
      <h1>📊 平台运营看板</h1>
      <button class="btn-refresh" @click="fetchDashboard">🔄 刷新</button>
    </div>

    <div v-if="loading" class="loading-state"><div class="spinner"></div><span>加载中...</span></div>
    <div v-else-if="error" class="error-state"><span class="error-icon">⚠</span><p>{{ error }}</p><button class="btn-retry" @click="fetchDashboard">重试</button></div>

    <template v-else-if="summary">
      <!-- Summary Cards -->
      <div class="card-grid">
        <div class="scard"><span class="sc-value">{{ summary.tenantsCount }}</span><span class="sc-label">租户总数</span></div>
        <div class="scard active"><span class="sc-value">{{ summary.activeTenantsCount }}</span><span class="sc-label">活跃租户</span></div>
        <div class="scard warn" v-if="summary.suspendedTenantsCount > 0"><span class="sc-value">{{ summary.suspendedTenantsCount }}</span><span class="sc-label">已暂停</span></div>
        <div class="scard ticket"><span class="sc-value">{{ summary.ticketsOpenCount }}</span><span class="sc-label">待处理工单</span></div>
        <div class="scard progress"><span class="sc-value">{{ summary.ticketsInProgressCount }}</span><span class="sc-label">处理中</span></div>
        <div class="scard resolved"><span class="sc-value">{{ summary.ticketsResolvedCount }}</span><span class="sc-label">已解决</span></div>
        <div class="scard"><span class="sc-value">{{ summary.casesCount }}</span><span class="sc-label">案件总数</span></div>
        <div class="scard"><span class="sc-value">{{ summary.storageUsageMb }} MB</span><span class="sc-label">存储用量</span></div>
        <div class="scard"><span class="sc-value">{{ summary.recentAuditCount }}</span><span class="sc-label">24h审计</span></div>
      </div>

      <div class="two-col">
        <!-- Attention Tenants -->
        <div class="panel">
          <h3>⚠ 需要关注的租户</h3>
          <div v-if="attention.length === 0" class="empty-hint">暂无需关注租户</div>
          <div v-else class="attention-list">
            <div v-for="a in attention" :key="a.tenantId" class="att-item" @click="goTenant(a.tenantId)">
              <div class="att-top">
                <span class="att-icon">{{ reasonIcon(a.reasonCode) }}</span>
                <span class="att-name">{{ a.tenantName }}</span>
                <span class="att-status" :style="{ color: statusColor(a.status) }">{{ a.status === 'ACTIVE' ? '正常' : a.status === 'SUSPENDED' ? '已挂起' : a.status }}</span>
              </div>
              <div class="att-meta">
                <span class="att-reason">{{ a.reasonMessage }}</span>
                <span v-if="a.openTickets > 0" class="att-badge">🎫 {{ a.openTickets }}</span>
                <span class="att-storage">💾 {{ a.storageUsageMb }}/{{ a.storageQuotaMb }} MB</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Recent Tickets -->
        <div class="panel">
          <div class="panel-header">
            <h3>🎫 最近工单</h3>
            <button class="btn-link" @click="goTickets">查看全部 →</button>
          </div>
          <div v-if="recentTickets.length === 0" class="empty-hint">暂无工单</div>
          <div v-else class="ticket-list">
            <div v-for="t in recentTickets" :key="t.ticketId" class="tkt-item" @click="goTickets">
              <div class="tkt-top">
                <span class="tkt-id">{{ t.ticketId }}</span>
                <span class="tkt-status" :style="{ background: statusColor(t.status) + '22', color: statusColor(t.status) }">{{ t.status === 'OPEN' ? '待处理' : t.status === 'IN_PROGRESS' ? '处理中' : t.status === 'RESOLVED' ? '已解决' : t.status === 'CLOSED' ? '已关闭' : t.status }}</span>
                <span class="tkt-pri">{{ priorityLabel(t.priority) }}</span>
              </div>
              <div class="tkt-title">{{ t.title }}</div>
              <div class="tkt-meta">
                <span>{{ t.tenantName }}</span>
                <span v-if="t.assigneeName">→ {{ t.assigneeName }}</span>
                <span class="tkt-time">{{ t.updatedAt?.substring(0, 16) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <p class="gen-time">生成时间: {{ summary.generatedAt?.substring(0, 19) }}</p>
    </template>
  </div>
</template>

<style scoped>
.platform-dashboard { max-width: 1200px; margin: 0 auto; }
.dash-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; }
.dash-header h1 { font-size: 18px; font-weight: 600; color: #111111; margin: 0; }
.btn-refresh { background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 14px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-refresh:hover { color: #0064c8; border-color: #0064c8; }
.gen-time { font-size: 12px; color: #888888; margin-top: 24px; text-align: right; }

/* Cards (Aliyun Data Blocks) */
.card-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 16px; margin-bottom: 24px; }
.scard { background: #ffffff; border: 1px solid #ebeef5; padding: 20px 16px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; transition: all 0.2s; border-radius: 2px; }
.scard:hover { box-shadow: 0 4px 12px rgba(0,0,0,0.05); transform: translateY(-1px); }
.scard.active { border-top: 2px solid #00a700; }
.scard.warn { border-top: 2px solid #d93026; }
.scard.ticket { border-top: 2px solid #f59e0b; }
.scard.progress { border-top: 2px solid #0064c8; }
.scard.resolved { border-top: 2px solid #00a700; }

.sc-value { display: block; font-size: 24px; font-weight: 600; color: #111111; line-height: 1.2; }
.sc-label { display: block; font-size: 12px; color: #666666; margin-top: 8px; }

/* Two-col layout */
.two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px; }
.panel { background: #ffffff; border: 1px solid #ebeef5; padding: 20px; border-radius: 2px; max-height: 480px; overflow-y: auto; }
.panel-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid #f5f7fa; }
.panel-header h3 { font-size: 14px; font-weight: 600; margin: 0; color: #111111; }
.btn-link { background: none; border: none; color: #0064c8; font-size: 12px; cursor: pointer; padding: 0; }
.btn-link:hover { color: #004ea1; text-decoration: underline; }
.empty-hint { font-size: 12px; color: #888888; text-align: center; padding: 30px; }

/* Attention items */
.attention-list { display: flex; flex-direction: column; gap: 8px; }
.att-item { display: flex; flex-direction: column; gap: 6px; padding: 12px; border: 1px solid #ebeef5; border-radius: 2px; background: #fafafa; cursor: pointer; transition: all 0.2s; }
.att-item:hover { border-color: #0064c8; background: #e6f0fa; }
.att-top { display: flex; align-items: center; gap: 8px; }
.att-icon { font-size: 14px; }
.att-name { font-size: 13px; font-weight: 500; color: #333333; flex: 1; }
.att-status { font-size: 12px; font-weight: 500; }
.att-meta { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #666666; margin-top: 4px; }
.att-reason { flex: 1; color: #d93026; }
.att-badge { color: #d93026; background: #fff1f0; padding: 2px 6px; border-radius: 2px; border: 1px solid #ffa39e; }
.att-storage { color: #888888; }

/* Ticket items */
.ticket-list { display: flex; flex-direction: column; gap: 8px; }
.tkt-item { display: flex; flex-direction: column; gap: 6px; padding: 12px; border: 1px solid #ebeef5; border-radius: 2px; background: #ffffff; cursor: pointer; transition: all 0.2s; }
.tkt-item:hover { border-color: #0064c8; background: #e6f0fa; }
.tkt-top { display: flex; align-items: center; gap: 8px; }
.tkt-id { font-size: 12px; color: #888888; font-family: monospace; }
.tkt-status { font-size: 12px; padding: 2px 6px; border-radius: 2px; border: 1px solid currentColor; }
.tkt-pri { font-size: 12px; color: #666666; }
.tkt-title { font-size: 13px; color: #111111; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tkt-meta { display: flex; align-items: center; gap: 12px; font-size: 12px; color: #888888; margin-top: 4px; }
.tkt-time { margin-left: auto; }

/* Loading / Error */
.loading-state { display: flex; align-items: center; gap: 8px; padding: 60px; justify-content: center; color: #666666; font-size: 13px; }
.spinner { width: 16px; height: 16px; border: 2px solid #ebeef5; border-top-color: #0064c8; border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.error-state { text-align: center; padding: 40px; background: #fff1f0; border: 1px solid #ffa39e; border-radius: 2px; margin: 20px 0; }
.error-icon { font-size: 24px; color: #d93026; }
.error-state p { color: #d93026; font-size: 13px; margin: 12px 0; }
.btn-retry { background: #ffffff; border: 1px solid #dcdfe6; color: #333333; padding: 6px 16px; border-radius: 2px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-retry:hover { color: #0064c8; border-color: #0064c8; }
</style>
