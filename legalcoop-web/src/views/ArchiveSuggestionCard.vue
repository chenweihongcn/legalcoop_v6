<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { archiveApi, type ArchiveSuggestion } from '../api/archive'

const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{ (e: 'create', suggestion: ArchiveSuggestion): void }>()

const suggestion = ref<ArchiveSuggestion | null>(null)
const loading = ref(false)
const dismissed = ref(false)

async function fetchSuggestion() {
  loading.value = true
  try {
    suggestion.value = await archiveApi.getSuggestion(props.caseId)
  } catch { suggestion.value = null }
  finally { loading.value = false }
}

function dismiss() { dismissed.value = true }
function accept() { if (suggestion.value) emit('create', suggestion.value) }

watch(() => props.caseId, () => { dismissed.value = false; fetchSuggestion() })
onMounted(fetchSuggestion)
</script>

<template>
  <div v-if="suggestion?.shouldArchive && !dismissed" class="suggestion-card">
    <div class="sc-header">
      <span class="sc-icon">💡</span>
      <span class="sc-title">归档建议</span>
      <button class="sc-dismiss" @click="dismiss">✕</button>
    </div>
    <p class="sc-reason">{{ suggestion.reason }}</p>
    <div class="sc-meta">
      <span v-if="suggestion.suggestedType" class="sc-badge">
        {{ suggestion.suggestedType === 'FINAL' ? '终局归档' : '阶段归档' }}
      </span>
      <span v-if="suggestion.candidateDocIds.length">{{ suggestion.candidateDocIds.length }} 份候选文档</span>
    </div>
    <button class="sc-action" @click="accept">📁 立即创建归档</button>
  </div>
</template>

<style scoped>
.suggestion-card {
  background: linear-gradient(135deg, rgba(255,149,0,0.06), rgba(88,86,214,0.06));
  border: 1px solid rgba(255,149,0,0.2); border-radius: 10px; padding: 14px 16px;
}
.sc-header { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.sc-icon { font-size: 18px; }
.sc-title { font-size: 13px; font-weight: 700; flex: 1; }
.sc-dismiss { background: none; border: none; color: var(--color-text-secondary, #aaa); cursor: pointer; font-size: 14px; padding: 2px 4px; }
.sc-reason { font-size: 12px; color: var(--color-text-secondary, #ccc); margin: 0 0 8px; line-height: 1.5; }
.sc-meta { display: flex; gap: 10px; align-items: center; font-size: 11px; color: var(--color-text-secondary, #aaa); margin-bottom: 10px; }
.sc-badge { padding: 2px 8px; border-radius: 4px; background: rgba(255,149,0,0.12); color: #ff9500; font-weight: 600; }
.sc-action {
  padding: 6px 14px; border: 1px solid rgba(88,86,214,0.3); border-radius: 6px;
  background: rgba(88,86,214,0.08); color: var(--color-primary, #5856d6);
  font-size: 12px; font-weight: 600; cursor: pointer;
}
.sc-action:hover { background: rgba(88,86,214,0.15); }
</style>
