<script setup lang="ts">
/**
 * SubjectSharePanel — 主体共享命中面板
 *
 * 嵌入当事人录入区：当用户输入身份证号/统一社会信用代码后，
 * 实时检索团队内主体主档，展示命中结果，允许用户确认引用。
 */
import { ref, watch } from 'vue'
import { subjectApi } from '../../api/subjects'
import {
  SUBJECT_TYPE_LV1_LABELS,
  REPRESENTATIVE_ROLE_LABELS,
  type SubjectProfile,
  type SubjectMatchResult,
} from '../../types/subjects'

const props = defineProps<{
  anchorId: string
  partyName: string
}>()

const emit = defineEmits<{
  (e: 'import', profile: SubjectProfile): void
  (e: 'dismiss'): void
}>()

const loading = ref(false)
const matchResult = ref<SubjectMatchResult | null>(null)
const expanded = ref(false)
const dismissed = ref(false)

let debounceTimer: ReturnType<typeof setTimeout> | null = null

watch(() => props.anchorId, (val) => {
  dismissed.value = false
  matchResult.value = null
  if (debounceTimer) clearTimeout(debounceTimer)
  const trimmed = (val || '').trim()
  if (trimmed.length < 6) return
  debounceTimer = setTimeout(() => doMatch(trimmed), 400)
})

async function doMatch(anchor: string) {
  loading.value = true
  try {
    matchResult.value = await subjectApi.matchByAnchor(anchor)
  } catch {
    matchResult.value = { matched: false, matchType: 'NONE' }
  } finally {
    loading.value = false
  }
}

function doImport(profile: SubjectProfile) {
  emit('import', profile)
}

function dismiss() {
  dismissed.value = true
  emit('dismiss')
}

function formatDate(v?: string) {
  return v ? new Date(v).toLocaleDateString() : '-'
}

function representativeRoleLabel(roleType?: SubjectProfile['representativeRoleType']) {
  return roleType ? REPRESENTATIVE_ROLE_LABELS[roleType] : '代表人'
}
</script>

<template>
  <div v-if="loading" class="ssp-loading">
    <span class="ssp-spinner" /> 检索团队主体库...
  </div>

  <template v-else-if="matchResult && !dismissed">
    <!-- ═══ 强命中 ═══ -->
    <div v-if="matchResult.matched && matchResult.profile" class="ssp-panel ssp-matched">
      <div class="ssp-head">
        <span class="ssp-badge exact">🔗 命中团队已有主体</span>
        <button class="ssp-dismiss" @click="dismiss">忽略</button>
      </div>

      <div class="ssp-profile-summary">
        <div class="ssp-row">
          <strong>{{ matchResult.profile.name }}</strong>
          <span class="ssp-type">{{ SUBJECT_TYPE_LV1_LABELS[matchResult.profile.subjectType] || matchResult.profile.subjectType }}</span>
        </div>
        <div class="ssp-row sub">
          <span>锚点：{{ matchResult.profile.anchorId }}
            <em v-if="matchResult.profile.identityAnchorLevel" style="font-size:11px;opacity:.7">[{{ matchResult.profile.identityAnchorLevel }}]</em>
          </span>
          <span>关联案件：{{ matchResult.profile.caseCount }} 件</span>
        </div>

        <!-- 案件角色摘要 -->
        <div v-if="matchResult.profile.caseRoles?.length" class="ssp-roles">
          <div v-for="cr in matchResult.profile.caseRoles.slice(0, 3)" :key="cr.caseId" class="ssp-role-item">
            <span class="ssp-case-name">{{ cr.caseName || cr.caseNo }}</span>
            <span class="ssp-role-tag">{{ cr.roleLabel }}</span>
          </div>
          <p v-if="(matchResult.profile.caseRoles?.length || 0) > 3" class="ssp-more">
            ...还有 {{ (matchResult.profile.caseRoles?.length || 0) - 3 }} 件案件
          </p>
        </div>

        <!-- 展开详情 -->
        <button class="ssp-toggle" @click="expanded = !expanded">
          {{ expanded ? '收起详情' : '查看已有信息' }}
        </button>

        <div v-if="expanded" class="ssp-details">
          <!-- 联系方式（主档扁平字段） -->
          <div v-if="matchResult.profile.contactMobile || matchResult.profile.contactEmail" class="ssp-detail-group">
            <h4>联系方式</h4>
            <div v-if="matchResult.profile.contactMobile" class="ssp-detail-item">
              <span>📱 {{ matchResult.profile.contactMobile }}</span>
            </div>
            <div v-if="matchResult.profile.contactEmail" class="ssp-detail-item">
              <span>📧 {{ matchResult.profile.contactEmail }}</span>
            </div>
            <div v-if="matchResult.profile.contactAddress" class="ssp-detail-item">
              <span>📍 {{ matchResult.profile.contactAddress }}</span>
            </div>
          </div>

          <!-- 地址 -->
          <div v-if="matchResult.profile.addresses?.length" class="ssp-detail-group">
            <h4>地址</h4>
            <div v-for="a in matchResult.profile.addresses" :key="a.value" class="ssp-detail-item">
              <span>{{ a.value }}</span>
              <em v-if="a.label">（{{ a.label }}）</em>
            </div>
          </div>

          <!-- 别名 -->
          <div v-if="matchResult.profile.aliases?.length" class="ssp-detail-group">
            <h4>历史名称/别名</h4>
            <span v-for="al in matchResult.profile.aliases" :key="al.name" class="ssp-alias">{{ al.name }}</span>
          </div>

          <!-- 法人/非法人特有 -->
          <div v-if="matchResult.profile.subjectType === 'LEGAL_PERSON' || matchResult.profile.subjectType === 'UNINCORPORATED_ORG'" class="ssp-detail-group">
            <h4>{{ matchResult.profile.subjectType === 'UNINCORPORATED_ORG' ? '组织信息' : '法人信息' }}</h4>
            <p v-if="matchResult.profile.representativeName">
              {{ representativeRoleLabel(matchResult.profile.representativeRoleType) }}：{{ matchResult.profile.representativeName }}
            </p>
            <p v-if="matchResult.profile.registeredCapital">注册资本：{{ matchResult.profile.registeredCapital }}</p>
            <p v-if="matchResult.profile.establishmentDate">成立日期：{{ formatDate(matchResult.profile.establishmentDate) }}</p>
            <p v-if="matchResult.profile.businessStatus">经营状态：{{ matchResult.profile.businessStatus }}</p>
          </div>

          <!-- 标签 -->
          <div v-if="matchResult.profile.tags?.length" class="ssp-tags">
            <span v-for="tag in matchResult.profile.tags" :key="tag" class="ssp-tag">{{ tag }}</span>
          </div>
        </div>

        <div class="ssp-action-row">
          <button class="ssp-btn-import" @click="doImport(matchResult.profile!)">
            引用此主体 — 带入已有信息
          </button>
        </div>
      </div>
    </div>

    <!-- ═══ 弱匹配候选 ═══ -->
    <div v-else-if="matchResult.weakCandidates?.length" class="ssp-panel ssp-weak">
      <div class="ssp-head">
        <span class="ssp-badge weak">⚠️ 发现名称近似主体（未确认一致）</span>
        <button class="ssp-dismiss" @click="dismiss">忽略</button>
      </div>
      <div class="ssp-weak-list">
        <div v-for="wp in matchResult.weakCandidates" :key="wp.subjectId" class="ssp-weak-item">
          <div class="ssp-row">
            <strong>{{ wp.name }}</strong>
            <span class="ssp-type">{{ SUBJECT_TYPE_LV1_LABELS[wp.subjectType] || wp.subjectType }}</span>
            <span class="ssp-anchor">{{ wp.anchorId }}</span>
          </div>
          <div class="ssp-row sub">
            <span>关联 {{ wp.caseCount }} 件案件</span>
          </div>
        </div>
      </div>
      <p class="ssp-weak-note">名称相似仅供参考，需核实身份证号/统一信用代码后才能确认共享。</p>
    </div>
  </template>
</template>

<style scoped>
.ssp-loading { padding: 8px 12px; font-size: 13px; color: var(--color-text-secondary); display: flex; align-items: center; gap: 8px; }
.ssp-spinner { width: 14px; height: 14px; border: 2px solid var(--color-border); border-top-color: #2563eb; border-radius: 50%; animation: spin .6s linear infinite; display: inline-block; }
@keyframes spin { to { transform: rotate(360deg); } }

.ssp-panel { border-radius: 10px; padding: 12px; margin-top: 8px; }
.ssp-matched { border: 1px solid rgba(37, 99, 235, .35); background: rgba(37, 99, 235, .04); }
.ssp-weak { border: 1px solid rgba(245, 158, 11, .35); background: rgba(245, 158, 11, .04); }

.ssp-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.ssp-badge { font-size: 13px; font-weight: 600; }
.ssp-badge.exact { color: #2563eb; }
.ssp-badge.weak { color: #d97706; }
.ssp-dismiss { border: none; background: none; color: var(--color-text-secondary); cursor: pointer; font-size: 12px; }
.ssp-dismiss:hover { color: var(--color-text); }

.ssp-profile-summary { display: flex; flex-direction: column; gap: 6px; }
.ssp-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ssp-row.sub { font-size: 12px; color: var(--color-text-secondary); }
.ssp-type { font-size: 11px; padding: 1px 6px; background: var(--color-bg); border-radius: 6px; color: var(--color-text-secondary); }
.ssp-anchor { font-size: 11px; color: var(--color-text-secondary); font-family: monospace; }

.ssp-roles { display: flex; flex-direction: column; gap: 4px; margin-top: 4px; }
.ssp-role-item { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.ssp-case-name { color: var(--color-text-secondary); max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ssp-role-tag { background: rgba(37, 99, 235, .08); color: #2563eb; padding: 1px 6px; border-radius: 6px; font-size: 11px; }
.ssp-more { font-size: 11px; color: var(--color-text-secondary); margin: 0; }

.ssp-toggle { border: none; background: none; color: #2563eb; cursor: pointer; font-size: 12px; padding: 2px 0; text-align: left; }
.ssp-toggle:hover { text-decoration: underline; }

.ssp-details { border-top: 1px solid var(--color-border); padding-top: 8px; margin-top: 4px; display: flex; flex-direction: column; gap: 8px; }
.ssp-detail-group h4 { margin: 0 0 4px; font-size: 13px; font-weight: 600; }
.ssp-detail-item { display: flex; align-items: center; gap: 6px; font-size: 12px; flex-wrap: wrap; }
.ssp-detail-item em { font-style: normal; color: var(--color-text-secondary); }
.ssp-source { font-size: 11px; color: var(--color-text-secondary); }
.ssp-source-case { font-size: 11px; color: #2563eb; }

.ssp-alias { font-size: 12px; background: var(--color-bg); padding: 2px 8px; border-radius: 6px; margin-right: 4px; }

.ssp-tags { display: flex; gap: 4px; flex-wrap: wrap; }
.ssp-tag { font-size: 11px; background: var(--color-bg); padding: 2px 8px; border-radius: 10px; color: var(--color-text-secondary); }

.ssp-action-row { margin-top: 8px; }
.ssp-btn-import { border: 1px solid #2563eb; border-radius: 8px; background: rgba(37, 99, 235, .08); color: #2563eb; padding: 6px 16px; cursor: pointer; font-size: 13px; font-weight: 500; transition: all .12s; }
.ssp-btn-import:hover { background: #2563eb; color: #fff; }

.ssp-weak-list { display: flex; flex-direction: column; gap: 6px; }
.ssp-weak-item { padding: 6px 8px; border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-surface); }
.ssp-weak-note { font-size: 11px; color: var(--color-text-secondary); margin: 6px 0 0; font-style: italic; }
</style>
