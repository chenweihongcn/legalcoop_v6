<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const searchInput = ref('')
const results = ref<{ slug: string; name: string }[]>([])
const errorMsg = ref('')
const searching = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | null = null

// Debounced fuzzy search
watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer)
  const q = val.trim()
  if (!q) { results.value = []; errorMsg.value = ''; return }
  searchTimer = setTimeout(() => doSearch(q), 300)
})

async function doSearch(q: string) {
  searching.value = true; errorMsg.value = ''
  try {
    const res = await fetch(`/api/public/tenants/check?q=${encodeURIComponent(q)}`)
    const data = await res.json()
    results.value = data.results || []
    if (results.value.length === 0) errorMsg.value = '未找到匹配的团队'
  } catch {
    errorMsg.value = '网络错误，请稍后重试'
  } finally { searching.value = false }
}

function selectTeam(slug: string) {
  router.push(`/t/${slug}/login`)
}
</script>

<template>
  <div class="find-page theme-public-page">
    <div class="find-card">
      <router-link to="/" class="back-link">← 返回首页</router-link>

      <div class="find-logo">
        <span class="logo-icon">⚖</span>
        <h1>律谷 <span>LegalCoop</span></h1>
      </div>

      <h2>进入您的团队</h2>
      <p class="find-desc">输入团队名称或代号进行搜索</p>

      <div class="find-form">
        <label>搜索团队</label>
        <div class="search-box">
          <span class="search-icon">🔍</span>
          <input
            v-model="searchInput"
            placeholder="输入团队名称或代号..."
            autofocus
          />
        </div>

        <!-- Results -->
        <div v-if="results.length" class="result-list">
          <div
            v-for="item in results" :key="item.slug"
            class="result-item"
            @click="selectTeam(item.slug)"
          >
            <div class="result-icon">🏢</div>
            <div class="result-info">
              <span class="result-name">{{ item.name }}</span>
              <span class="result-slug">{{ item.slug }}</span>
            </div>
            <span class="result-arrow">→</span>
          </div>
        </div>

        <p v-if="errorMsg && !searching" class="find-error">{{ errorMsg }}</p>
        <p v-if="searching" class="find-searching">搜索中...</p>
      </div>

      <div class="find-help">
        <p>找不到您的团队？请联系团队管理员确认</p>
        <p>还没有团队？<router-link :to="{ path: '/', hash: '#trial', query: { trial: '1' } }">申请试用</router-link></p>
      </div>
    </div>
  </div>
</template>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap');

.find-page {
  min-height: 100vh; display: flex; align-items: center; justify-content: center;
  background: linear-gradient(165deg, var(--pub-surface, #f9f9ff) 0%, var(--pub-surface-container-low, #f0f3ff) 100%);
  font-family: 'PingFang SC', -apple-system, 'Helvetica Neue', sans-serif;
}
.find-card {
  width: 480px; padding: 48px;
  background: var(--pub-surface-container-lowest, #fff);
  border: 1px solid var(--pub-ghost-border, rgba(196,197,217,0.15));
  border-radius: var(--pub-radius-medium, 6px);
  box-shadow: var(--pub-shadow-composite,
    0 0 8px rgba(0,55,208,0.02),
    0 0 24px rgba(0,55,208,0.04),
    0 4px 8px rgba(0,55,208,0.06));
}
.back-link {
  font-size: 13px;
  color: var(--pub-text-muted, #8592a6);
  text-decoration: none;
}
.back-link:hover { color: var(--pub-primary, #0037d0); }

.find-logo { text-align: center; margin: 24px 0 8px; }
.logo-icon { font-size: 36px; }
.find-logo h1 {
  font-family: 'Manrope', sans-serif;
  font-size: 24px; font-weight: 700;
  color: var(--pub-primary, #0037d0); margin: 8px 0 0;
}
.find-logo h1 span {
  font-size: 14px;
  color: var(--pub-text-muted, #8592a6);
  font-weight: 500;
}

h2 {
  text-align: center; font-size: 20px; font-weight: 600;
  font-family: 'Manrope', sans-serif;
  color: var(--pub-on-surface, #111c2d); margin: 24px 0 8px;
}
.find-desc {
  text-align: center; font-size: 14px;
  color: var(--pub-text-secondary, #586579); margin: 0 0 28px;
}

.find-form { display: flex; flex-direction: column; gap: 8px; }
.find-form label {
  font-size: 13px; font-weight: 500;
  color: var(--pub-text-secondary, #586579);
  letter-spacing: var(--pub-letter-spacing-label, 0.05px);
}

.search-box {
  position: relative; display: flex; align-items: center;
}
.search-icon {
  position: absolute; left: 14px; font-size: 14px; pointer-events: none; z-index: 1;
}
.search-box input {
  width: 100%; padding: 12px 16px 12px 40px;
  border: 1px solid var(--pub-ghost-border, rgba(196,197,217,0.15));
  border-radius: var(--pub-radius-default, 4px);
  font-size: 15px;
  color: var(--pub-on-surface, #111c2d);
  background: var(--pub-surface-container-lowest, #fff);
  box-sizing: border-box; transition: border-color 0.15s;
}
.search-box input:focus {
  outline: none;
  border: 2px solid var(--pub-primary, #0037d0);
  padding: 11px 15px 11px 39px;
}

/* Results List */
.result-list {
  margin-top: 8px;
  border: 1px solid var(--pub-ghost-border);
  border-radius: var(--pub-radius-medium, 6px);
  overflow: hidden;
}
.result-item {
  display: flex; align-items: center; gap: 12px; padding: 14px 16px;
  cursor: pointer; transition: background 0.15s;
}
.result-item + .result-item { margin-top: 1px; }
.result-item:hover {
  background: var(--pub-surface-container-low, #f0f3ff);
}
.result-icon { font-size: 20px; }
.result-info { flex: 1; display: flex; flex-direction: column; }
.result-name { font-size: 15px; font-weight: 600; color: var(--pub-on-surface, #111c2d); }
.result-slug { font-size: 12px; color: var(--pub-text-muted, #8592a6); margin-top: 2px; }
.result-arrow { font-size: 16px; color: var(--pub-text-muted); }
.result-item:hover .result-arrow { color: var(--pub-primary, #0037d0); }

.find-error { color: var(--pub-error, #c51d13); font-size: 13px; margin: 0; }
.find-searching { color: var(--pub-text-secondary, #586579); font-size: 13px; margin: 0; }

.find-help {
  margin-top: 28px; text-align: center;
  font-size: 13px; color: var(--pub-text-muted, #8592a6);
}
.find-help p { margin: 4px 0; }
.find-help a {
  color: var(--pub-on-primary-fixed-variant, #0032c3);
  text-decoration: none; font-weight: 500;
}
.find-help a:hover { text-decoration: underline; }
.find-help a:hover { text-decoration: underline; }
</style>
