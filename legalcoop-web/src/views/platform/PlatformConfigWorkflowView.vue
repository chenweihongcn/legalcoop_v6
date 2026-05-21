<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  platformWorkflowConfigApi,
  type PlatformWorkflowConfigNode,
  type PlatformWorkflowConfigVersion,
} from '../../api/platform'

type VersionStatus = 'DRAFT' | 'PENDING_REVIEW' | 'ACTIVE' | 'ARCHIVED'

const loading = ref(false)
const saving = ref(false)
const message = ref('')
const error = ref('')

const filters = reactive({
  procedureType: '',
  status: '',
  keyword: '',
})

const list = ref<PlatformWorkflowConfigVersion[]>([])
const selectedObjectKey = ref('')
const versions = ref<PlatformWorkflowConfigVersion[]>([])
const selectedVersionId = ref('')
const publishRunAt = ref('')
const impactText = ref('')

const editForm = reactive({
  procedureType: '',
  templateName: '',
  description: '',
  isDefault: false,
  changeNote: '',
  nodes: [] as PlatformWorkflowConfigNode[],
})

const statusText: Record<VersionStatus, string> = {
  DRAFT: '草稿',
  PENDING_REVIEW: '待审批',
  ACTIVE: '已发布',
  ARCHIVED: '已归档',
}

const selectedVersion = computed(() => versions.value.find(v => v.id === selectedVersionId.value) || null)
const latestVersion = computed(() => versions.value[0] || null)
const canEdit = computed(() => selectedVersion.value?.status === 'DRAFT')
const canSubmit = computed(() => selectedVersion.value?.status === 'DRAFT')
const canPublish = computed(() => selectedVersion.value?.status === 'DRAFT' || selectedVersion.value?.status === 'PENDING_REVIEW')
const canArchive = computed(() => selectedVersion.value?.status === 'DRAFT' || selectedVersion.value?.status === 'PENDING_REVIEW')

function setMessage(msg: string) {
  message.value = msg
  setTimeout(() => {
    if (message.value === msg) message.value = ''
  }, 2400)
}

function nodeTemplate(idx: number): PlatformWorkflowConfigNode {
  return {
    nodeCode: `NODE_${idx + 1}`,
    nodeName: '',
    description: '',
    weight: 10,
    sortOrder: idx + 1,
    gateMode: 'SOFT',
  }
}

function resetEditor() {
  editForm.procedureType = ''
  editForm.templateName = ''
  editForm.description = ''
  editForm.isDefault = false
  editForm.changeNote = ''
  editForm.nodes = [nodeTemplate(0)]
}

function fillEditor(v: PlatformWorkflowConfigVersion) {
  editForm.procedureType = v.procedureType || ''
  editForm.templateName = v.templateName || ''
  editForm.description = v.description || ''
  editForm.isDefault = !!v.isDefault
  editForm.changeNote = v.changeNote || ''
  editForm.nodes = (v.nodes || []).map((n, idx) => ({
    nodeCode: n.nodeCode || `NODE_${idx + 1}`,
    nodeName: n.nodeName || '',
    description: n.description || '',
    weight: n.weight ?? 10,
    sortOrder: n.sortOrder ?? idx + 1,
    gateMode: n.gateMode || 'SOFT',
  }))
  if (!editForm.nodes.length) editForm.nodes = [nodeTemplate(0)]
}

async function loadList() {
  loading.value = true
  error.value = ''
  try {
    list.value = await platformWorkflowConfigApi.list({
      procedureType: filters.procedureType || undefined,
      status: filters.status || undefined,
      keyword: filters.keyword || undefined,
    })
    if (list.value.length && !selectedObjectKey.value) {
      await selectObject(list.value[0]!.objectKey)
    }
    if (!list.value.length) {
      selectedObjectKey.value = ''
      versions.value = []
      selectedVersionId.value = ''
      resetEditor()
    }
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function selectObject(objectKey: string) {
  selectedObjectKey.value = objectKey
  await loadVersions(objectKey)
}

async function loadVersions(objectKey: string) {
  loading.value = true
  error.value = ''
  try {
    versions.value = await platformWorkflowConfigApi.listVersions(objectKey)
    selectedVersionId.value = versions.value[0]?.id || ''
    if (selectedVersion.value) fillEditor(selectedVersion.value)
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '加载版本失败'
  } finally {
    loading.value = false
  }
}

function onSelectVersion(id: string) {
  selectedVersionId.value = id
  if (selectedVersion.value) fillEditor(selectedVersion.value)
}

function addNode() {
  editForm.nodes.push(nodeTemplate(editForm.nodes.length))
}

function removeNode(idx: number) {
  editForm.nodes.splice(idx, 1)
  if (!editForm.nodes.length) editForm.nodes.push(nodeTemplate(0))
  editForm.nodes.forEach((n, i) => { n.sortOrder = i + 1 })
}

async function createDraft() {
  saving.value = true
  error.value = ''
  try {
    const created = await platformWorkflowConfigApi.createDraft({
      procedureType: editForm.procedureType,
      templateName: editForm.templateName,
      description: editForm.description,
      isDefault: editForm.isDefault,
      changeNote: editForm.changeNote,
      nodes: editForm.nodes,
    })
    await loadList()
    await selectObject(created.objectKey)
    setMessage('已创建草稿版本')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '创建失败'
  } finally {
    saving.value = false
  }
}

async function saveDraft() {
  if (!selectedVersion.value) return
  saving.value = true
  error.value = ''
  try {
    await platformWorkflowConfigApi.updateDraft(selectedVersion.value.id, {
      procedureType: editForm.procedureType,
      templateName: editForm.templateName,
      description: editForm.description,
      isDefault: editForm.isDefault,
      changeNote: editForm.changeNote,
      nodes: editForm.nodes,
    })
    await loadVersions(selectedObjectKey.value)
    setMessage('草稿已保存')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '保存失败'
  } finally {
    saving.value = false
  }
}

async function submitDraft() {
  if (!selectedVersion.value) return
  saving.value = true
  error.value = ''
  try {
    await platformWorkflowConfigApi.submit(selectedVersion.value.id)
    await loadVersions(selectedObjectKey.value)
    setMessage('已提交审批')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '提交失败'
  } finally {
    saving.value = false
  }
}

async function publishVersion() {
  if (!selectedVersion.value) return
  saving.value = true
  error.value = ''
  try {
    await platformWorkflowConfigApi.publish(selectedVersion.value.id, {
      runAt: publishRunAt.value || undefined,
    })
    publishRunAt.value = ''
    await loadList()
    if (selectedObjectKey.value) await loadVersions(selectedObjectKey.value)
    setMessage('发布请求已完成')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '发布失败'
  } finally {
    saving.value = false
  }
}

async function archiveVersion() {
  if (!selectedVersion.value) return
  if (!confirm('确认废弃当前草稿/待审版本？该版本会归档，不再参与待处理统计。')) return
  saving.value = true
  error.value = ''
  try {
    await platformWorkflowConfigApi.archive(selectedVersion.value.id)
    await loadList()
    if (selectedObjectKey.value) await loadVersions(selectedObjectKey.value)
    setMessage('已废弃当前版本')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '废弃失败'
  } finally {
    saving.value = false
  }
}

async function rollbackTo(targetVersionId: string) {
  const base = latestVersion.value
  if (!base) return
  if (!confirm('确认基于当前对象创建回滚版本并立即发布？')) return
  saving.value = true
  error.value = ''
  try {
    await platformWorkflowConfigApi.rollback(base.id, targetVersionId)
    await loadList()
    if (selectedObjectKey.value) await loadVersions(selectedObjectKey.value)
    setMessage('回滚已发布')
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '回滚失败'
  } finally {
    saving.value = false
  }
}

async function checkImpact() {
  if (!selectedVersion.value) return
  saving.value = true
  error.value = ''
  try {
    const impact = await platformWorkflowConfigApi.impact(selectedVersion.value.id)
    impactText.value = `程序类型: ${impact.procedureType}\n运行实例: ${impact.activeInstanceCount}\n租户Fork数: ${impact.tenantForkCount}`
  } catch (e: any) {
    error.value = e?.response?.data?.message || e.message || '影响评估失败'
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  resetEditor()
  await loadList()
})
</script>

<template>
  <section class="pcw-page">
    <header class="pcw-header">
      <div>
        <h1 class="pcw-title">平台工作流模板中心</h1>
        <p class="pcw-sub">支持草稿、提审、发布、定时发布、回滚与影响评估</p>
      </div>
      <button class="pcw-btn pcw-btn--primary" :disabled="saving" @click="createDraft">新建草稿</button>
    </header>

    <div class="pcw-filters">
      <input v-model.trim="filters.procedureType" class="pcw-input" placeholder="程序类型" />
      <select v-model="filters.status" class="pcw-input">
        <option value="">全部状态</option>
        <option value="DRAFT">草稿</option>
        <option value="PENDING_REVIEW">待审批</option>
        <option value="ACTIVE">已发布</option>
        <option value="ARCHIVED">已归档</option>
      </select>
      <input v-model.trim="filters.keyword" class="pcw-input" placeholder="关键词" />
      <button class="pcw-btn pcw-btn--secondary" :disabled="loading" @click="loadList">查询</button>
      <button class="pcw-btn pcw-btn--tertiary" :disabled="loading" @click="filters.procedureType='';filters.status='';filters.keyword='';loadList()">重置</button>
    </div>

    <p v-if="message" class="pcw-tip pcw-tip--ok">{{ message }}</p>
    <p v-if="error" class="pcw-tip pcw-tip--err">{{ error }}</p>

    <div class="pcw-shell">
      <aside class="pcw-list">
        <h3 class="pcw-pane-title">模板对象</h3>
        <div v-if="loading" class="pcw-empty">加载中...</div>
        <button
          v-for="row in list"
          :key="row.id"
          class="pcw-row"
          :class="{ 'is-active': row.objectKey === selectedObjectKey }"
          @click="selectObject(row.objectKey)"
        >
          <div class="pcw-row__name">{{ row.templateName }}</div>
          <div class="pcw-row__meta">
            <span>{{ row.procedureType }}</span>
            <span>{{ statusText[row.status] }}</span>
            <span>v{{ row.versionNo }}</span>
          </div>
        </button>
        <div v-if="!loading && !list.length" class="pcw-empty">暂无模板对象</div>
      </aside>

      <section class="pcw-main">
        <div class="pcw-main-top">
          <h3 class="pcw-pane-title">版本列表</h3>
          <div class="pcw-main-actions">
            <button class="pcw-btn pcw-btn--secondary" :disabled="!selectedVersion || saving" @click="checkImpact">影响评估</button>
            <button class="pcw-btn pcw-btn--tertiary" :disabled="!canArchive || saving" @click="archiveVersion">废弃版本</button>
            <button class="pcw-btn pcw-btn--secondary" :disabled="!canSubmit || saving" @click="submitDraft">提交审批</button>
            <button class="pcw-btn pcw-btn--primary" :disabled="!canPublish || saving" @click="publishVersion">发布</button>
          </div>
        </div>

        <div class="pcw-runat">
          <label>定时发布（可选）</label>
          <input v-model="publishRunAt" type="datetime-local" class="pcw-input" />
        </div>

        <div class="pcw-versions">
          <button
            v-for="v in versions"
            :key="v.id"
            class="pcw-ver"
            :class="{ 'is-active': v.id === selectedVersionId }"
            @click="onSelectVersion(v.id)"
          >
            <span>v{{ v.versionNo }} {{ statusText[v.status] }}</span>
            <span>{{ v.updatedAt?.slice(0, 19).replace('T', ' ') || '-' }}</span>
            <button
              v-if="latestVersion && latestVersion.id !== v.id"
              class="pcw-mini"
              type="button"
              @click.stop="rollbackTo(v.id)"
            >回滚到此版本</button>
          </button>
          <div v-if="!versions.length" class="pcw-empty">请先选择模板对象</div>
        </div>

        <div class="pcw-editor">
          <h3 class="pcw-pane-title">编辑区（仅草稿可编辑）</h3>
          <div class="pcw-grid">
            <label>
              模板名称
              <input v-model.trim="editForm.templateName" class="pcw-input" :disabled="!canEdit" />
            </label>
            <label>
              程序类型
              <input v-model.trim="editForm.procedureType" class="pcw-input" :disabled="!canEdit" />
            </label>
            <label class="pcw-wide">
              说明
              <input v-model.trim="editForm.description" class="pcw-input" :disabled="!canEdit" />
            </label>
            <label class="pcw-wide">
              变更说明
              <input v-model.trim="editForm.changeNote" class="pcw-input" :disabled="!canEdit" />
            </label>
            <label class="pcw-checkbox">
              <input v-model="editForm.isDefault" type="checkbox" :disabled="!canEdit" /> 设为默认模板
            </label>
          </div>

          <div class="pcw-nodes">
            <div class="pcw-nodes-head">
              <h4>节点配置</h4>
              <button class="pcw-btn pcw-btn--secondary" :disabled="!canEdit" @click="addNode">新增节点</button>
            </div>
            <div v-for="(n, idx) in editForm.nodes" :key="idx" class="pcw-node-row">
              <input v-model.trim="n.nodeCode" class="pcw-input" placeholder="节点编码" :disabled="!canEdit" />
              <input v-model.trim="n.nodeName" class="pcw-input" placeholder="节点名称" :disabled="!canEdit" />
              <input v-model.number="n.weight" type="number" class="pcw-input" placeholder="权重" :disabled="!canEdit" />
              <select v-model="n.gateMode" class="pcw-input" :disabled="!canEdit">
                <option value="NONE">NONE</option>
                <option value="SOFT">SOFT</option>
                <option value="HARD">HARD</option>
              </select>
              <button class="pcw-mini" :disabled="!canEdit" @click="removeNode(idx)">删除</button>
            </div>
          </div>

          <div class="pcw-bottom-actions">
            <button class="pcw-btn pcw-btn--secondary" :disabled="!canEdit || saving" @click="saveDraft">保存草稿</button>
          </div>
        </div>

        <pre v-if="impactText" class="pcw-impact">{{ impactText }}</pre>
      </section>
    </div>
  </section>
</template>

<style scoped>
.pcw-page {
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
  background: #f9f9ff;
  color: #111c2d;
  min-height: 100%;
  padding: 12px;
}

.pcw-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
}

.pcw-title {
  margin: 0;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.1px;
  font-size: 22px;
}

.pcw-sub {
  margin: 4px 0 0;
  color: #475569;
  font-size: 13px;
}

.pcw-filters {
  display: grid;
  grid-template-columns: 160px 140px 1fr auto auto;
  gap: 8px;
  background: #ffffff;
  padding: 8px;
  border-radius: 6px;
  margin-bottom: 12px;
}

.pcw-shell {
  display: grid;
  grid-template-columns: 300px 1fr;
  gap: 12px;
}

.pcw-list,
.pcw-main {
  background: #f0f3ff;
  border-radius: 6px;
  padding: 10px;
}

.pcw-pane-title {
  margin: 0 0 8px;
  font-size: 14px;
}

.pcw-row {
  width: 100%;
  text-align: left;
  margin-bottom: 8px;
  padding: 8px;
  border: 0;
  border-radius: 4px;
  background: #ffffff;
  cursor: pointer;
}

.pcw-row.is-active,
.pcw-ver.is-active {
  background: #dfe8ff;
}

.pcw-row__name {
  font-size: 14px;
  font-weight: 600;
}

.pcw-row__meta {
  margin-top: 4px;
  display: flex;
  gap: 8px;
  font-size: 12px;
  color: #475569;
}

.pcw-main-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.pcw-main-actions {
  display: flex;
  gap: 8px;
}

.pcw-runat {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.pcw-versions {
  display: grid;
  gap: 8px;
  margin-bottom: 12px;
}

.pcw-ver {
  display: grid;
  grid-template-columns: 1fr 170px auto;
  align-items: center;
  gap: 8px;
  border: 0;
  border-radius: 4px;
  background: #ffffff;
  padding: 8px;
  text-align: left;
}

.pcw-editor {
  background: #ffffff;
  border-radius: 6px;
  padding: 10px;
}

.pcw-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.pcw-wide {
  grid-column: 1 / span 2;
}

.pcw-checkbox {
  grid-column: 1 / span 2;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.pcw-nodes {
  margin-top: 10px;
}

.pcw-nodes-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.pcw-node-row {
  display: grid;
  grid-template-columns: 1fr 1fr 100px 110px 60px;
  gap: 8px;
  margin-bottom: 8px;
}

.pcw-bottom-actions {
  margin-top: 8px;
  display: flex;
  justify-content: flex-end;
}

.pcw-input {
  height: 32px;
  border: 1px solid rgba(196, 197, 217, 0.35);
  border-radius: 4px;
  background: #ffffff;
  padding: 0 10px;
  font-size: 13px;
  outline: none;
}

.pcw-input:focus {
  border: 2px solid #0037d0;
}

.pcw-btn {
  height: 32px;
  border-radius: 4px;
  border: 0;
  padding: 0 12px;
  cursor: pointer;
}

.pcw-btn:disabled,
.pcw-mini:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pcw-btn--primary {
  color: #fff;
  background: linear-gradient(135deg, #0037d0 0%, #1b4dff 100%);
}

.pcw-btn--secondary {
  background: #ffffff;
  border: 1px solid rgba(196, 197, 217, 0.35);
  color: #0f172a;
}

.pcw-btn--tertiary {
  background: transparent;
  color: #0032c3;
}

.pcw-mini {
  height: 28px;
  border: 1px solid rgba(196, 197, 217, 0.35);
  border-radius: 4px;
  background: #ffffff;
  cursor: pointer;
}

.pcw-tip {
  margin: 8px 0;
  font-size: 13px;
}

.pcw-tip--ok { color: #1d4ed8; }
.pcw-tip--err { color: #b91c1c; }

.pcw-empty {
  color: #64748b;
  font-size: 13px;
  padding: 8px;
}

.pcw-impact {
  margin-top: 10px;
  background: #ffffff;
  border-radius: 6px;
  padding: 10px;
  font-size: 12px;
  color: #334155;
  white-space: pre-wrap;
}

@media (max-width: 1200px) {
  .pcw-shell { grid-template-columns: 1fr; }
  .pcw-filters { grid-template-columns: 1fr 1fr; }
  .pcw-node-row { grid-template-columns: 1fr 1fr; }
}
</style>
