<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue'
import { extractApiError } from '../composables/useApiError'

const props = defineProps<{ caseId: string }>()

interface RetrospectiveData {
  id?: string; caseId: string; outcome: string | null; lessonsLearned: string | null
  nextActions: string | null; rating: number; successTags: string[]; improvementTags: string[]
  followupItems: FollowupItem[]; typicalIssues: string; updatedBy: string | null
  createdAt: string | null; updatedAt: string | null
}
interface FollowupItem { title: string; done: boolean }

const loading = ref(false)
const saving = ref(false)
const error = ref('')
const success = ref('')
const editing = ref(false)

const form = ref<RetrospectiveData>({
  caseId: props.caseId, outcome: null, lessonsLearned: null, nextActions: null,
  rating: 0, successTags: [], improvementTags: [], followupItems: [],
  typicalIssues: '', updatedBy: null, createdAt: null, updatedAt: null
})
const hasExisting = ref(false)

const ratingStars = computed(() => {
  return [1, 2, 3, 4, 5].map(n => ({ n, active: n <= form.value.rating }))
})

const completionPercent = computed(() => {
  let filled = 0; let total = 5
  if (form.value.outcome) filled++
  if (form.value.lessonsLearned) filled++
  if (form.value.nextActions) filled++
  if (form.value.rating > 0) filled++
  if (form.value.successTags.length || form.value.improvementTags.length) filled++
  return Math.round(filled / total * 100)
})

// ── Tag presets ──
const successTagPresets = ['策略有效', '执行力强', '沟通顺畅', '证据充分', '时机把握好', '法律适用准确', '效率高', '费用控制好']
const improvementTagPresets = ['沟通不足', '证据遗漏', '拖延', '策略调整晚', '信息获取慢', '风险评估不够', '文档不全', '经验不足']

function toggleTag(list: string[], tag: string) {
  const idx = list.indexOf(tag)
  if (idx >= 0) list.splice(idx, 1)
  else list.push(tag)
}

function addFollowup() {
  form.value.followupItems.push({ title: '', done: false })
}
function removeFollowup(i: number) {
  form.value.followupItems.splice(i, 1)
}

async function fetchData() {
  loading.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/retrospective`)
    const d = res.data.data
    if (d && (d.outcome || d.lessonsLearned || d.id)) {
      form.value = { ...form.value, ...d }
      hasExisting.value = true
    }
  } catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

async function save() {
  saving.value = true; error.value = ''; success.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.post(`/api/tenant/cases/${props.caseId}/retrospective`, form.value)
    const d = res.data.data
    if (d) form.value = { ...form.value, ...d }
    hasExisting.value = true
    editing.value = false
    success.value = '保存成功'
    setTimeout(() => { success.value = '' }, 3000)
  } catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { saving.value = false }
}

watch(() => props.caseId, fetchData)
onMounted(fetchData)
</script>

<template>
  <div class="retro-view">
    <!-- Header -->
    <div class="retro-header">
      <div class="title-row">
        <h3>🔁 策略复盘</h3>
        <div class="header-actions">
          <span v-if="completionPercent > 0" class="completion-badge" :class="{ full: completionPercent === 100 }">
            完成度 {{ completionPercent }}%
          </span>
          <button v-if="!editing" class="btn-edit" @click="editing = true">✏️ 编辑</button>
          <button v-if="editing" class="btn-save" @click="save" :disabled="saving">
            {{ saving ? '保存中...' : '💾 保存' }}
          </button>
          <button v-if="editing" class="btn-cancel" @click="editing = false; fetchData()">取消</button>
        </div>
      </div>
      <div v-if="success" class="msg-ok">{{ success }}</div>
      <div v-if="error" class="msg-err">{{ error }}</div>
    </div>

    <div v-if="loading" class="loading-state">加载中...</div>

    <div v-else class="retro-body">
      <!-- Rating -->
      <div class="section">
        <label class="section-label">案件评分</label>
        <div class="stars-row">
          <span v-for="s in ratingStars" :key="s.n" class="star"
                :class="{ active: s.active, clickable: editing }"
                @click="editing && (form.rating = form.rating === s.n ? 0 : s.n)">★</span>
          <span class="rating-text" v-if="form.rating">{{ form.rating }} / 5</span>
        </div>
      </div>

      <!-- Outcome -->
      <div class="section">
        <label class="section-label">案件结果</label>
        <textarea v-if="editing" v-model="form.outcome" rows="3" placeholder="描述案件最终结果..." class="text-input"></textarea>
        <div v-else class="text-display">{{ form.outcome || '—' }}</div>
      </div>

      <!-- Lessons Learned -->
      <div class="section">
        <label class="section-label">经验教训</label>
        <textarea v-if="editing" v-model="form.lessonsLearned" rows="3" placeholder="本案中学到的关键经验..." class="text-input"></textarea>
        <div v-else class="text-display">{{ form.lessonsLearned || '—' }}</div>
      </div>

      <!-- Next Actions -->
      <div class="section">
        <label class="section-label">后续行动</label>
        <textarea v-if="editing" v-model="form.nextActions" rows="2" placeholder="需要跟进的事项..." class="text-input"></textarea>
        <div v-else class="text-display">{{ form.nextActions || '—' }}</div>
      </div>

      <!-- Success Tags -->
      <div class="section">
        <label class="section-label">✅ 亮点标签</label>
        <div class="tags-area">
          <span v-for="tag in successTagPresets" :key="tag" class="tag success"
                :class="{ selected: form.successTags.includes(tag), clickable: editing }"
                @click="editing && toggleTag(form.successTags, tag)">{{ tag }}</span>
        </div>
      </div>

      <!-- Improvement Tags -->
      <div class="section">
        <label class="section-label">⚡ 改进标签</label>
        <div class="tags-area">
          <span v-for="tag in improvementTagPresets" :key="tag" class="tag improve"
                :class="{ selected: form.improvementTags.includes(tag), clickable: editing }"
                @click="editing && toggleTag(form.improvementTags, tag)">{{ tag }}</span>
        </div>
      </div>

      <!-- Typical Issues -->
      <div class="section">
        <label class="section-label">典型问题</label>
        <textarea v-if="editing" v-model="form.typicalIssues" rows="2" placeholder="此类案件常见问题..." class="text-input"></textarea>
        <div v-else class="text-display">{{ form.typicalIssues || '—' }}</div>
      </div>

      <!-- Followup Items -->
      <div class="section">
        <label class="section-label">跟进事项</label>
        <div class="followup-list">
          <div v-for="(item, i) in form.followupItems" :key="i" class="followup-item">
            <input v-if="editing" type="checkbox" v-model="item.done" />
            <span v-else class="check-icon">{{ item.done ? '✅' : '⬜' }}</span>
            <input v-if="editing" v-model="item.title" class="followup-input" placeholder="事项名称..." />
            <span v-else :class="{ done: item.done }">{{ item.title }}</span>
            <button v-if="editing" class="btn-remove" @click="removeFollowup(i)">✕</button>
          </div>
          <button v-if="editing" class="btn-add" @click="addFollowup">+ 添加跟进事项</button>
          <div v-if="!editing && !form.followupItems.length" class="text-display">—</div>
        </div>
      </div>

      <!-- Meta info -->
      <div class="meta-row" v-if="hasExisting">
        <span>更新人: {{ form.updatedBy || '—' }}</span>
        <span>更新时间: {{ form.updatedAt ? form.updatedAt.substring(0, 19).replace('T', ' ') : '—' }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.retro-view { padding: 16px; }
.retro-header { margin-bottom: 16px; }
.title-row { display: flex; align-items: center; justify-content: space-between; }
.title-row h3 { margin: 0; font-size: 16px; }
.header-actions { display: flex; gap: 8px; align-items: center; }
.completion-badge { font-size: 12px; padding: 2px 8px; border-radius: 10px; background: #e8f0fe; color: #1a73e8; }
.completion-badge.full { background: #e6f4ea; color: #137333; }
.btn-edit, .btn-save, .btn-cancel { padding: 4px 12px; border-radius: 6px; border: 1px solid #ddd; background: #fff; cursor: pointer; font-size: 13px; }
.btn-save { background: #1a73e8; color: #fff; border-color: #1a73e8; }
.btn-cancel { color: #666; }
.msg-ok { margin-top: 8px; padding: 6px 12px; background: #e6f4ea; color: #137333; border-radius: 6px; font-size: 13px; }
.msg-err { margin-top: 8px; padding: 6px 12px; background: #fce8e6; color: #c5221f; border-radius: 6px; font-size: 13px; }
.loading-state { padding: 40px; text-align: center; color: #888; }
.retro-body { display: flex; flex-direction: column; gap: 20px; }
.section { }
.section-label { display: block; font-weight: 600; font-size: 13px; color: #444; margin-bottom: 6px; }
.text-input { width: 100%; padding: 8px 10px; border: 1px solid #ddd; border-radius: 6px; font-size: 13px; resize: vertical; box-sizing: border-box; }
.text-display { font-size: 13px; color: #333; white-space: pre-wrap; line-height: 1.6; }
.stars-row { display: flex; align-items: center; gap: 4px; }
.star { font-size: 22px; color: #ddd; transition: color 0.2s; }
.star.active { color: #f5a623; }
.star.clickable { cursor: pointer; }
.star.clickable:hover { color: #f5a623; }
.rating-text { font-size: 13px; color: #666; margin-left: 8px; }
.tags-area { display: flex; flex-wrap: wrap; gap: 6px; }
.tag { padding: 3px 10px; border-radius: 12px; font-size: 12px; border: 1px solid #ddd; background: #f8f8f8; color: #666; transition: all 0.2s; }
.tag.clickable { cursor: pointer; }
.tag.success.selected { background: #e6f4ea; color: #137333; border-color: #34a853; }
.tag.improve.selected { background: #fef7e0; color: #b06000; border-color: #f9ab00; }
.followup-list { display: flex; flex-direction: column; gap: 6px; }
.followup-item { display: flex; align-items: center; gap: 8px; }
.followup-input { flex: 1; padding: 4px 8px; border: 1px solid #ddd; border-radius: 4px; font-size: 13px; }
.followup-item .done { text-decoration: line-through; color: #999; }
.check-icon { font-size: 14px; }
.btn-remove { background: none; border: none; color: #999; cursor: pointer; font-size: 14px; }
.btn-add { align-self: flex-start; padding: 4px 12px; border: 1px dashed #ccc; border-radius: 6px; background: none; cursor: pointer; font-size: 13px; color: #666; }
.btn-add:hover { border-color: #1a73e8; color: #1a73e8; }
.meta-row { display: flex; gap: 24px; font-size: 12px; color: #999; border-top: 1px solid #eee; padding-top: 12px; }
</style>
