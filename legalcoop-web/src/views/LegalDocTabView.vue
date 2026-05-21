<script setup lang="ts">
import { onMounted, ref, computed, watch } from 'vue'
import apiClient from '../api/client'
import { documentApi, type DocumentListItem } from '../api/documents'
import DocumentEditor from '../components/editor/DocumentEditor.vue'

interface DocTemplate {
  id: string; name: string; category: string; stages: string[]
  variables: string[]; description: string; scope?: string
}

const props = defineProps<{ caseId: string; stage?: string }>()
const loading = ref(false)
const templates = ref<DocTemplate[]>([])
const documents = ref<DocumentListItem[]>([])
const selectedTpl = ref<DocTemplate | null>(null)
const generating = ref(false)
const activePanel = ref<'templates' | 'documents' | 'editor'>('templates')
const importModalOpen = ref(false)
const importing = ref(false)
const importFile = ref<File | null>(null)
const importPrompt = ref('将文书中的案号、当事人、金额、日期、法院、律师相关字段模板化为变量')
const importTemplateName = ref('')
const importCategory = ref('通用')
const useAiForImport = ref(true)
const importResult = ref<{ variables: string[]; confidence: number; replacedCount: number; contentHtml: string; aiStatus?: string; aiModel?: string | null; suggestedVariables?: string[]; missingVariables?: string[]; qualityIssues?: string[]; rewriteSummary?: string } | null>(null)
const importVariableDraft = ref<string[]>([])
const savingImportedTemplate = ref(false)

/* Editor state */
const editorHtml = ref('')
const editorDocId = ref('')
const editorDocTitle = ref('')
const editorReadonly = ref(false)
const editorVars = ref<{code:string;label:string;value?:string}[]>([])
const saving = ref(false)

const categoryLabels: Record<string, string> = {
  '诉前准备': '诉前准备', '执前审理': '执前审理', '申请执行': '申请执行',
  '首次执行': '首次执行', '续冻续封': '续冻/续封', '恢复执行': '恢复执行',
  '结案': '结案', '通用': '通用',
  APPLICATION: '申请/立案', POWER: '授权委托', LITIGATION: '诉讼文书',
  INVESTIGATION: '调查取证', LETTER: '函件', INTERNAL: '内部报告', AGREEMENT: '协议和解'
}
const statusLabels: Record<string, string> = {
  DRAFT: '草稿', REVIEWING: '审核中', FINALIZED: '定稿', FILED: '已归档', SUPERSEDED: '已替换'
}
const statusColors: Record<string, string> = {
  DRAFT: '#94a3b8', REVIEWING: '#f59e0b', FINALIZED: '#3b82f6', FILED: '#16a34a', SUPERSEDED: '#dc2626'
}

const showAll = ref(false)
const curStage = computed(() => props.stage || '')
const stageLabels: Record<string, string> = {
  PRE_PROCEDURE_NOT_STARTED: '前置程序启动前',
  PRE_PROCEDURE_ONGOING: '前置程序进行中',
  PRE_EXECUTION: '执前准备',
  EXECUTION_APPLICATION: '执行立案中',
  FIRST_ENFORCEMENT: '首次执行中',
  POST_TERMINATION_THIS_TIME_MANAGING: '终本续管中',
  RESTORED_ENFORCEMENT: '恢复执行中',
  POST_TERMINATED_EXECUTION: '执行终结',
}

// Group templates by category
const groupedTemplates = computed(() => {
  const map = new Map<string, DocTemplate[]>()
  templates.value.forEach(t => {
    const arr = map.get(t.category) || []
    arr.push(t)
    map.set(t.category, arr)
  })
  return Array.from(map.entries()).map(([cat, items]) => ({ category: cat, label: categoryLabels[cat] || cat, items }))
})

async function loadTemplates() {
  loading.value = true
  try {
    const params = showAll.value ? {} : { stage: curStage.value }
    const r = await apiClient.get('/api/tenant/doc-templates', { params })
    templates.value = r.data.data || []
  } catch (e) { console.error(e) } finally { loading.value = false }
}

async function loadDocuments() {
  try { documents.value = await documentApi.listDocuments(props.caseId) } catch (e) { console.error(e) }
}

async function generateDraft(tpl: DocTemplate) {
  generating.value = true
  try {
    const r = await apiClient.post(`/api/tenant/cases/${props.caseId}/documents/from-template`, {
      templateId: tpl.id, templateName: tpl.name, category: tpl.category,
      documentType: tpl.category, variables: tpl.variables
    })
    const data = r.data?.data || r.data
    /* Open editor with generated content */
    editorDocId.value = data.documentId
    editorDocTitle.value = data.title || tpl.name
    editorHtml.value = data.contentHtml || ''
    editorReadonly.value = false
    editorVars.value = []
    activePanel.value = 'editor'
    selectedTpl.value = null
    await loadDocuments()
  } catch (e: any) { console.error(e); alert(e?.response?.data?.message || '生成失败，请重试') } finally { generating.value = false }
}

function onImportFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0] || null
  importFile.value = f
  if (f && !importTemplateName.value.trim()) {
    importTemplateName.value = f.name.replace(/\.(docx|doc)$/i, '')
  }
}

function openImportModal() {
  importModalOpen.value = true
  importResult.value = null
}

function closeImportModal() {
  importModalOpen.value = false
  importResult.value = null
  importVariableDraft.value = []
  importing.value = false
  savingImportedTemplate.value = false
}

function normalizeVariables(list: string[]) {
  const used = new Set<string>()
  const result: string[] = []
  for (const raw of list || []) {
    const v = String(raw || '').replace(/\{\{|\}\}/g, '').trim().slice(0, 40)
    if (!v || used.has(v)) continue
    used.add(v)
    result.push(v)
  }
  return result
}

async function importDocxTemplate() {
  if (!importFile.value) {
    alert('请先选择文件')
    return
  }
  const lower = importFile.value.name.toLowerCase()
  if (lower.endsWith('.doc')) {
    alert('暂不支持 .doc，请先另存为 .docx')
    return
  }
  if (!lower.endsWith('.docx')) {
    alert('仅支持 .docx 文件')
    return
  }

  importing.value = true
  try {
    const p = await apiClient.post('/api/tenant/files/presign-upload', {
      fileName: importFile.value.name,
      contentType: importFile.value.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: importFile.value.size,
      bizType: 'DOC_TEMPLATE'
    })
    const fileId = p.data?.data?.fileId
    const uploadUrl = p.data?.data?.uploadUrl
    if (!fileId || !uploadUrl) throw new Error('上传初始化失败')

    await apiClient.put(uploadUrl, importFile.value, {
      headers: { 'Content-Type': importFile.value.type || 'application/octet-stream' }
    })
    await apiClient.post('/api/tenant/files/complete', { fileId, etag: '', size: importFile.value.size })

    const r = await apiClient.post('/api/tenant/doc-templates/import-docx', {
      fileId,
      prompt: importPrompt.value,
      templateName: importTemplateName.value || importFile.value.name.replace(/\.(docx|doc)$/i, ''),
      category: importCategory.value || '通用',
      stageTags: curStage.value ? [curStage.value] : [],
      saveAsTemplate: false,
      useAi: useAiForImport.value
    })

    const data = r.data?.data || {}
    importResult.value = {
      variables: data.variables || [],
      confidence: Number(data.confidence || 0),
      replacedCount: Number(data.replacedCount || 0),
      contentHtml: String(data.contentHtml || ''),
      aiStatus: data.aiStatus,
      aiModel: data.aiModel,
      suggestedVariables: data.suggestedVariables || [],
      missingVariables: data.missingVariables || [],
      qualityIssues: data.qualityIssues || [],
      rewriteSummary: String(data.rewriteSummary || '')
    }
    importVariableDraft.value = [...((data.suggestedVariables || data.variables || []))]
  } catch (e: any) {
    console.error(e)
    alert(e?.response?.data?.message || '导入失败，请重试')
  } finally {
    importing.value = false
  }
}

async function saveImportedTemplate() {
  if (!importResult.value || !importResult.value.contentHtml) {
    alert('请先完成模板识别')
    return
  }
  const name = (importTemplateName.value || '').trim()
  if (!name) {
    alert('请填写模板名称')
    return
  }
  const variables = normalizeVariables(importVariableDraft.value)
  savingImportedTemplate.value = true
  try {
    await apiClient.post('/api/tenant/doc-templates', {
      name,
      category: importCategory.value || '通用',
      description: useAiForImport.value ? '由 DOCX 导入并校正变量（AI优化）' : '由 DOCX 导入并校正变量',
      stages: curStage.value ? [curStage.value] : [],
      contentHtml: importResult.value.contentHtml,
      variables
    })
    await loadTemplates()
    alert('模板保存成功')
    closeImportModal()
  } catch (e: any) {
    console.error(e)
    alert(e?.response?.data?.message || '保存模板失败，请重试')
  } finally {
    savingImportedTemplate.value = false
  }
}

async function deleteSelectedTemplate() {
  if (!selectedTpl.value || selectedTpl.value.scope !== 'tenant') return
  if (!confirm(`确认删除模板「${selectedTpl.value.name}」吗？`)) return
  try {
    await apiClient.delete(`/api/tenant/doc-templates/${selectedTpl.value.id}`)
    selectedTpl.value = null
    await loadTemplates()
    alert('模板已删除')
  } catch (e: any) {
    console.error(e)
    alert(e?.response?.data?.message || '删除失败，请重试')
  }
}

async function openEditor(doc: DocumentListItem) {
  try {
    const r = await apiClient.get(`/api/tenant/documents/${doc.documentId}/content`)
    const data = r.data?.data || r.data
    editorDocId.value = data.id || doc.documentId
    editorDocTitle.value = data.title || doc.title
    editorHtml.value = data.contentHtml || ''
    editorReadonly.value = doc.status === 'FILED' || doc.status === 'FINALIZED'
    editorVars.value = []
    activePanel.value = 'editor'
  } catch (e: any) { console.error(e); alert(e?.response?.data?.message || '打开文书失败') }
}

async function saveContent() {
  if (!editorDocId.value) return
  saving.value = true
  try {
    await apiClient.put(`/api/tenant/documents/${editorDocId.value}/content`, { contentHtml: editorHtml.value })
  } catch (e) { console.error(e) } finally { saving.value = false }
}

function closeEditor() {
  activePanel.value = 'documents'
  loadDocuments()
}

function fmtDate(s: string) { return new Date(s).toLocaleDateString('zh-CN') }

onMounted(() => { loadTemplates(); loadDocuments() })
watch(() => props.stage, () => loadTemplates())
</script>

<template>
  <div class="legal-doc">
    <!-- Editor mode -->
    <div v-if="activePanel === 'editor'" class="editor-wrapper">
      <div class="editor-bar">
        <button class="back-btn" @click="closeEditor">← 返回文书列表</button>
        <span class="editor-title">{{ editorDocTitle }}</span>
        <span v-if="saving" class="save-hint">保存中…</span>
      </div>
      <DocumentEditor
        v-model="editorHtml"
        :variables="editorVars"
        :readonly="editorReadonly"
        @save="saveContent"
      />
    </div>

    <!-- List mode -->
    <template v-else>
      <!-- Panel switch -->
      <div class="panel-switch">
        <button :class="{ active: activePanel === 'templates' }" @click="activePanel = 'templates'">
          模板库 <span class="cnt">{{ templates.length }}</span>
        </button>
        <button :class="{ active: activePanel === 'documents' }" @click="activePanel = 'documents'">
          案件文书 <span class="cnt">{{ documents.length }}</span>
        </button>
      </div>

      <!-- Templates panel -->
      <div v-if="activePanel === 'templates'">
        <div v-if="loading" class="loading-state">加载中…</div>
        <template v-else>
          <div class="stage-hint">
            <span v-if="curStage && !showAll">当前阶段：<b>{{ stageLabels[curStage] || curStage }}</b>，显示推荐模板</span>
            <span v-else-if="showAll">显示全部模板</span>
            <button class="import-btn" @click="openImportModal">导入DOCX模板化</button>
            <button class="show-all-btn" @click="showAll = !showAll; loadTemplates()">{{ showAll ? '仅当前阶段' : '查看全部' }}</button>
          </div>
          <div v-for="g in groupedTemplates" :key="g.category" class="tpl-group">
            <h4 class="group-title">{{ g.label }}</h4>
            <div class="tpl-grid">
              <article v-for="t in g.items" :key="t.id" class="tpl-card" :class="{ selected: selectedTpl?.id === t.id }" @click="selectedTpl = t">
                <div class="tpl-name">{{ t.name }}</div>
                <div class="tpl-desc">{{ t.description }}</div>
                <div class="tpl-vars">
                  <span v-for="v in (t.variables || []).slice(0, 4)" :key="v" class="var-tag">{{ v }}</span>
                  <span v-if="(t.variables || []).length > 4" class="var-tag more">+{{ t.variables.length - 4 }}</span>
                </div>
              </article>
            </div>
          </div>
          <div v-if="!groupedTemplates.length" class="empty-state">暂无匹配模板</div>

          <!-- Generate preview -->
          <div v-if="selectedTpl" class="gen-panel">
            <div class="gen-header">
              <h4>{{ selectedTpl.name }}</h4>
              <button class="gen-close" @click="selectedTpl = null">✕</button>
            </div>
            <p class="gen-desc">{{ selectedTpl.description }}</p>
            <div class="gen-vars">
              <span class="gen-vars-label">自动填充字段：</span>
              <span v-for="v in (selectedTpl.variables || [])" :key="v" class="var-tag filled">{{ v }}</span>
            </div>
            <p class="gen-note">将自动从案件信息中提取变量值，生成「草稿」并打开编辑器</p>
            <div class="gen-actions">
              <button class="gen-btn" :disabled="generating" @click="generateDraft(selectedTpl)">
              {{ generating ? '生成中…' : '生成并编辑' }}
              </button>
              <button
                v-if="selectedTpl.scope === 'tenant'"
                class="delete-btn"
                @click="deleteSelectedTemplate"
              >删除模板</button>
            </div>
          </div>
        </template>
      </div>

      <!-- Documents panel -->
      <div v-if="activePanel === 'documents'">
        <div v-if="!documents.length" class="empty-state">暂无案件文书</div>
        <table v-else class="doc-table">
          <thead><tr><th>标题</th><th>类型</th><th>状态</th><th>版本</th><th>创建时间</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="d in documents" :key="d.documentId">
              <td class="doc-title clickable" @click="openEditor(d)">{{ d.title }}</td>
              <td>{{ categoryLabels[d.category] || d.category }}</td>
              <td>
                <span class="status-dot" :style="{ background: statusColors[d.status] || '#94a3b8' }" />
                {{ statusLabels[d.status] || d.status }}
              </td>
              <td>v{{ d.version }}</td>
              <td>{{ fmtDate(d.createdAt) }}</td>
              <td><button class="edit-btn" @click="openEditor(d)">编辑</button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Import DOCX modal -->
      <div v-if="importModalOpen" class="import-mask" @click.self="closeImportModal">
        <div class="import-modal">
          <div class="import-head">
            <h3>导入 DOCX 并模板化</h3>
            <button class="gen-close" @click="closeImportModal">✕</button>
          </div>
          <div class="import-body">
            <label class="row-label">选择 DOCX 文件</label>
            <input type="file" accept=".docx,.doc" @change="onImportFileChange" />

            <label class="row-label">模板名称</label>
            <input v-model="importTemplateName" class="text-input" placeholder="例如：执行申请书（标准版）" />

            <label class="row-label">模板分类</label>
            <select v-model="importCategory" class="text-input">
              <option>诉前准备</option>
              <option>执前审理</option>
              <option>申请执行</option>
              <option>首次执行</option>
              <option>续冻续封</option>
              <option>恢复执行</option>
              <option>结案</option>
              <option>通用</option>
            </select>

            <label class="row-label">提示词（自动识别变量）</label>
            <textarea v-model="importPrompt" class="text-area" rows="3" placeholder="例如：把案号、姓名、身份证号、金额、日期、法院、律师信息模板化" />

            <label class="ai-toggle">
              <input v-model="useAiForImport" type="checkbox" />
              <span>使用 AI 优化本次模板化</span>
            </label>

            <div v-if="importResult" class="import-result">
              <div>识别变量：{{ importResult.variables.length }} 个</div>
              <div>替换次数：{{ importResult.replacedCount }} 次</div>
              <div>置信度：{{ Math.round(importResult.confidence * 100) }}%</div>
              <div v-if="importResult.aiStatus" class="ai-status">
                AI 状态：{{ importResult.aiStatus }}<span v-if="importResult.aiModel"> · {{ importResult.aiModel }}</span>
              </div>
              <div v-if="(importResult.missingVariables || []).length" class="ai-block">
                <div class="row-label">AI 建议补充变量</div>
                <div class="import-vars">
                  <span v-for="v in importResult.missingVariables" :key="`missing-${v}`" class="var-tag">{{ v }}</span>
                </div>
              </div>
              <div v-if="(importResult.qualityIssues || []).length" class="ai-block">
                <div class="row-label">模板质检</div>
                <ul class="ai-list">
                  <li v-for="issue in importResult.qualityIssues" :key="issue">{{ issue }}</li>
                </ul>
              </div>
              <div v-if="importResult.rewriteSummary" class="ai-block">
                <div class="row-label">AI 重写摘要</div>
                <div class="ai-summary">{{ importResult.rewriteSummary }}</div>
              </div>
              <div class="row-label">变量校正</div>
              <div class="variable-editor">
                <div v-for="(_, idx) in importVariableDraft" :key="`var-${idx}`" class="var-edit-row">
                  <input v-model="importVariableDraft[idx]" class="text-input" placeholder="变量名" />
                </div>
              </div>
              <button class="show-all-btn" @click="importVariableDraft.push('')">+ 添加变量</button>
              <div class="import-vars">
                <span v-for="v in normalizeVariables(importVariableDraft)" :key="v" class="var-tag filled">{{ v }}</span>
              </div>
            </div>
          </div>
          <div class="import-foot">
            <button class="back-btn" @click="closeImportModal">取消</button>
            <button class="gen-btn" :disabled="importing || savingImportedTemplate" @click="importResult ? saveImportedTemplate() : importDocxTemplate()">
              {{ importResult ? (savingImportedTemplate ? '保存中…' : '保存模板') : (importing ? '导入中…' : '开始模板化') }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.legal-doc { font-size: 13px; }
.loading-state, .empty-state { text-align: center; padding: 32px 0; color: var(--color-text-secondary, #94a3b8); }

/* Panel switch */
.panel-switch { display: flex; gap: 4px; margin-bottom: 14px; background: rgba(0,0,0,.03); border-radius: 10px; padding: 3px; }
.panel-switch button { flex: 1; padding: 7px 12px; border: none; border-radius: 8px; background: transparent; cursor: pointer; font-size: 13px; transition: all .15s; }
.panel-switch button.active { background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.08); font-weight: 600; }
.panel-switch .cnt { font-size: 11px; color: var(--color-text-secondary, #64748b); margin-left: 4px; }

.stage-hint { font-size: 12px; color: var(--color-text-secondary, #64748b); margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }
.show-all-btn { font-size: 11px; color: #3b82f6; background: none; border: 1px solid #3b82f6; border-radius: 6px; padding: 2px 10px; cursor: pointer; }
.show-all-btn:hover { background: rgba(59,130,246,.06); }
.import-btn { font-size: 11px; color: #065f46; background: rgba(16,185,129,.08); border: 1px solid #10b981; border-radius: 6px; padding: 2px 10px; cursor: pointer; margin-left: auto; }
.import-btn:hover { background: rgba(16,185,129,.16); }

/* Template groups */
.tpl-group { margin-bottom: 16px; }
.group-title { font-size: 12px; font-weight: 700; color: var(--color-text-secondary, #64748b); text-transform: uppercase; margin-bottom: 8px; }
.tpl-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 8px; }

.tpl-card { border: 1px solid var(--color-border, #e2e8f0); border-radius: 10px; padding: 12px; cursor: pointer; transition: all .15s; }
.tpl-card:hover { border-color: #3b82f6; background: rgba(59,130,246,.03); }
.tpl-card.selected { border-color: #3b82f6; box-shadow: 0 0 0 2px rgba(59,130,246,.15); }
.tpl-name { font-weight: 600; margin-bottom: 4px; }
.tpl-desc { font-size: 11px; color: var(--color-text-secondary, #94a3b8); margin-bottom: 8px; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.tpl-vars { display: flex; flex-wrap: wrap; gap: 4px; }
.var-tag { font-size: 10px; padding: 1px 6px; border-radius: 4px; background: rgba(0,0,0,.05); color: var(--color-text-secondary, #64748b); }
.var-tag.filled { background: rgba(59,130,246,.08); color: #3b82f6; }
.var-tag.more { background: transparent; font-style: italic; }

/* Generate panel */
.gen-panel { border: 1px solid #3b82f6; border-radius: 12px; padding: 16px; margin-top: 12px; background: rgba(59,130,246,.02); }
.gen-header { display: flex; justify-content: space-between; align-items: center; }
.gen-header h4 { margin: 0; font-size: 14px; }
.gen-close { border: none; background: none; cursor: pointer; font-size: 16px; color: var(--color-text-secondary, #94a3b8); }
.gen-desc { font-size: 12px; color: var(--color-text-secondary, #64748b); margin: 6px 0 10px; }
.gen-vars { margin-bottom: 8px; }
.gen-vars-label { font-size: 11px; color: var(--color-text-secondary, #94a3b8); margin-right: 6px; }
.gen-note { font-size: 11px; color: var(--color-text-secondary, #94a3b8); margin-bottom: 12px; }
.gen-actions { display: flex; align-items: center; gap: 8px; }
.gen-btn { padding: 8px 24px; border: none; border-radius: 8px; background: #3b82f6; color: #fff; font-weight: 600; cursor: pointer; transition: background .15s; }
.gen-btn:hover:not(:disabled) { background: #2563eb; }
.gen-btn:disabled { opacity: .5; cursor: not-allowed; }
.delete-btn { padding: 8px 16px; border: 1px solid #ef4444; border-radius: 8px; background: rgba(239,68,68,.08); color: #b91c1c; font-weight: 600; cursor: pointer; }
.delete-btn:hover { background: rgba(239,68,68,.16); }

/* Document table */
.doc-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.doc-table th { text-align: left; padding: 8px; font-weight: 600; color: var(--color-text-secondary, #64748b); border-bottom: 1px solid var(--color-border, #e2e8f0); }
.doc-table td { padding: 8px; border-bottom: 1px solid var(--color-border, #e2e8f0); }
.doc-title { font-weight: 500; }
.status-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }

/* Editor wrapper */
.editor-wrapper { display: flex; flex-direction: column; height: 100%; min-height: 600px; }
.editor-bar { display: flex; align-items: center; gap: 12px; padding: 8px 0 12px; border-bottom: 1px solid var(--color-border, #e2e8f0); margin-bottom: 12px; }
.back-btn { font-size: 12px; color: #3b82f6; background: none; border: 1px solid #3b82f6; border-radius: 6px; padding: 4px 12px; cursor: pointer; }
.back-btn:hover { background: rgba(59,130,246,.06); }
.editor-title { font-weight: 600; font-size: 14px; flex: 1; }
.save-hint { font-size: 11px; color: #f59e0b; }
.doc-title.clickable { cursor: pointer; color: #3b82f6; }
.doc-title.clickable:hover { text-decoration: underline; }
.edit-btn { font-size: 11px; color: #3b82f6; background: none; border: 1px solid #3b82f6; border-radius: 6px; padding: 2px 10px; cursor: pointer; }
.edit-btn:hover { background: rgba(59,130,246,.06); }

/* Import modal */
.import-mask { position: fixed; inset: 0; background: rgba(15,23,42,.35); display: flex; align-items: center; justify-content: center; z-index: 999; }
.import-modal { width: min(760px, calc(100vw - 24px)); background: #fff; border-radius: 14px; border: 1px solid #dbeafe; box-shadow: 0 16px 48px rgba(15,23,42,.24); }
.import-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border-bottom: 1px solid #e2e8f0; }
.import-head h3 { margin: 0; font-size: 15px; }
.import-body { padding: 12px 14px; display: grid; gap: 8px; }
.row-label { font-size: 12px; color: #475569; font-weight: 600; }
.text-input { width: 100%; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; font-size: 13px; }
.text-area { width: 100%; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; font-size: 13px; resize: vertical; }
.ai-toggle { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #0f172a; }
.import-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 14px; border-top: 1px solid #e2e8f0; }
.import-result { margin-top: 6px; font-size: 12px; color: #475569; display: grid; gap: 4px; }
.import-vars { display: flex; flex-wrap: wrap; gap: 4px; }
.ai-status { color: #0f766e; font-weight: 600; }
.ai-block { display: grid; gap: 4px; margin-top: 4px; }
.ai-list { margin: 0; padding-left: 18px; color: #475569; }
.ai-summary { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; line-height: 1.5; }
.variable-editor { display: grid; gap: 6px; margin-top: 4px; }
.var-edit-row { display: flex; gap: 6px; }
</style>
