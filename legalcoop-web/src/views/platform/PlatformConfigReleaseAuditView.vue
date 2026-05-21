<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  platformConfigOpsApi,
  type PlatformConfigAuditEvent,
  type PlatformConfigReleaseJob,
} from '../../api/platform'

const loading = ref(false)
const actioning = ref(false)
const message = ref('')
const error = ref('')

const filters = reactive({
  status: '',
  objectKey: '',
})

const releases = ref<PlatformConfigReleaseJob[]>([])
const audits = ref<PlatformConfigAuditEvent[]>([])

const scheduledReleases = computed(() => releases.value.filter(r => r.status === 'SCHEDULED'))

function setMessage(msg: string) {
  message.value = msg
  setTimeout(() => {
    if (message.value === msg) message.value = ''
  }, 2400)
}

async function loadAll() {
  loading.value = true
  error.value = ''
  try {
    const [r, a] = await Promise.all([
      platformConfigOpsApi.listReleases({
        domain: 'workflow',
        status: filters.status || undefined,
      }),
      platformConfigOpsApi.listAudits({
        domain: 'workflow',
        objectKey: filters.objectKey || undefined,
      }),
    ])
    releases.value = r.filter((x) => x.domain === 'workflow')
    audits.value = a.filter((x) => x.domain === 'workflow')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function cancelRelease(row: PlatformConfigReleaseJob) {
  if (!confirm(`确认取消任务 ${row.jobId} ?`)) return
  actioning.value = true
  error.value = ''
  try {
    await platformConfigOpsApi.cancelRelease(row.domain, row.jobId)
    await loadAll()
    setMessage('任务已取消')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '取消失败'
  } finally {
    actioning.value = false
  }
}

onMounted(loadAll)
</script>

<template>
  <section class="pca-page">
    <header class="pca-header">
      <div>
        <h1 class="pca-title">发布与审计中心</h1>
        <p class="pca-sub">统一查看工作流模板发布任务与审计事件</p>
      </div>
      <button class="pca-btn pca-btn--secondary" :disabled="loading" @click="loadAll">刷新</button>
    </header>

    <div class="pca-filters">
      <select v-model="filters.status" class="pca-input">
        <option value="">全部状态</option>
        <option value="SCHEDULED">SCHEDULED</option>
        <option value="DONE">DONE</option>
        <option value="FAILED">FAILED</option>
        <option value="CANCELLED">CANCELLED</option>
      </select>
      <input v-model.trim="filters.objectKey" class="pca-input" placeholder="对象键 objectKey" />
      <button class="pca-btn pca-btn--primary" :disabled="loading" @click="loadAll">查询</button>
      <button class="pca-btn pca-btn--tertiary" :disabled="loading" @click="filters.status='';filters.objectKey='';loadAll()">重置</button>
    </div>

    <p v-if="message" class="pca-tip pca-tip--ok">{{ message }}</p>
    <p v-if="error" class="pca-tip pca-tip--err">{{ error }}</p>

    <div class="pca-shell">
      <section class="pca-card">
        <div class="pca-card-head">
          <h3>发布任务（最近 500）</h3>
          <span class="pca-chip">待执行 {{ scheduledReleases.length }}</span>
        </div>

        <div v-if="loading" class="pca-empty">加载中...</div>
        <div v-else-if="!releases.length" class="pca-empty">暂无发布任务</div>
        <div v-else class="pca-table-wrap">
          <table class="pca-table">
            <thead>
              <tr>
                <th>任务ID</th>
                <th>对象</th>
                <th>版本</th>
                <th>状态</th>
                <th>计划执行</th>
                <th>执行时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in releases" :key="row.jobId">
                <td>{{ row.jobId }}</td>
                <td>{{ row.objectKey }}</td>
                <td>{{ row.versionId }}</td>
                <td>{{ row.status }}</td>
                <td>{{ row.runAt?.slice(0, 19).replace('T', ' ') || '-' }}</td>
                <td>{{ row.executedAt?.slice(0, 19).replace('T', ' ') || '-' }}</td>
                <td>
                  <button
                    class="pca-mini"
                    :disabled="actioning || row.status !== 'SCHEDULED'"
                    @click="cancelRelease(row)"
                  >取消</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="pca-card">
        <div class="pca-card-head">
          <h3>审计事件（最近 1000）</h3>
        </div>

        <div v-if="loading" class="pca-empty">加载中...</div>
        <div v-else-if="!audits.length" class="pca-empty">暂无审计事件</div>
        <div v-else class="pca-table-wrap">
          <table class="pca-table">
            <thead>
              <tr>
                <th>对象</th>
                <th>版本</th>
                <th>动作</th>
                <th>操作者</th>
                <th>时间</th>
                <th>备注</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in audits" :key="row.versionId + '-' + row.action + '-' + row.eventAt">
                <td>{{ row.objectKey }}</td>
                <td>v{{ row.versionNo }}</td>
                <td>{{ row.action }}</td>
                <td>{{ row.operator || '-' }}</td>
                <td>{{ row.eventAt?.slice(0, 19).replace('T', ' ') || '-' }}</td>
                <td>{{ row.note || '-' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.pca-page {
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
  background: #f9f9ff;
  color: #111c2d;
  min-height: 100%;
  padding: 12px;
}

.pca-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
}

.pca-title {
  margin: 0;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.1px;
  font-size: 22px;
}

.pca-sub {
  margin: 4px 0 0;
  color: #475569;
  font-size: 13px;
}

.pca-filters {
  display: grid;
  grid-template-columns: 160px 1fr auto auto;
  gap: 8px;
  background: #ffffff;
  padding: 8px;
  border-radius: 6px;
  margin-bottom: 12px;
}

.pca-shell {
  display: grid;
  gap: 12px;
}

.pca-card {
  background: #f0f3ff;
  border-radius: 6px;
  padding: 10px;
}

.pca-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.pca-chip {
  background: #dfe8ff;
  color: #0f172a;
  border-radius: 4px;
  padding: 2px 8px;
  font-size: 12px;
}

.pca-table-wrap {
  overflow: auto;
  background: #ffffff;
  border-radius: 6px;
}

.pca-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.pca-table th,
.pca-table td {
  padding: 8px;
  text-align: left;
  white-space: nowrap;
}

.pca-table thead th {
  background: #f8faff;
  position: sticky;
  top: 0;
  z-index: 1;
}

.pca-table tbody tr:nth-child(even) {
  background: #f9f9ff;
}

.pca-input {
  height: 32px;
  border: 1px solid rgba(196, 197, 217, 0.35);
  border-radius: 4px;
  background: #ffffff;
  padding: 0 10px;
  font-size: 13px;
  outline: none;
}

.pca-input:focus {
  border: 2px solid #0037d0;
}

.pca-btn {
  height: 32px;
  border-radius: 4px;
  border: 0;
  padding: 0 12px;
  cursor: pointer;
}

.pca-btn:disabled,
.pca-mini:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pca-btn--primary {
  color: #fff;
  background: linear-gradient(135deg, #0037d0 0%, #1b4dff 100%);
}

.pca-btn--secondary {
  background: #ffffff;
  border: 1px solid rgba(196, 197, 217, 0.35);
  color: #0f172a;
}

.pca-btn--tertiary {
  background: transparent;
  color: #0032c3;
}

.pca-mini {
  height: 28px;
  border: 1px solid rgba(196, 197, 217, 0.35);
  border-radius: 4px;
  background: #ffffff;
  cursor: pointer;
}

.pca-tip {
  margin: 8px 0;
  font-size: 13px;
}

.pca-tip--ok { color: #1d4ed8; }
.pca-tip--err { color: #b91c1c; }

.pca-empty {
  color: #64748b;
  font-size: 13px;
  padding: 8px;
}

@media (max-width: 1200px) {
  .pca-filters { grid-template-columns: 1fr 1fr; }
}
</style>
