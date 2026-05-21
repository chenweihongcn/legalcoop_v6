<template>
  <div ref="rootRef" class="lawyer-selector">
    <!-- 下拉组件 -->
    <div class="dropdown-wrapper" :class="{ 'dropdown-wrapper--open': showDropdown }">
      <div class="dropdown-trigger" @click="toggleDropdown">
        <span v-if="hasSelection" class="selected-display" :class="{ 'selected-display--multi': multiple }">
          <template v-if="multiple">
            <span v-for="user in selectedLawyers" :key="user.userId" class="selected-tag">
              {{ user.displayName }}
            </span>
          </template>
          <template v-else>
            {{ selectedLawyer?.displayName }}
          </template>
        </span>
        <span v-else class="placeholder">{{ placeholder }}</span>
        <span class="dropdown-icon" :class="{ 'dropdown-icon--rotated': showDropdown }">▼</span>
      </div>

      <!-- 搜索框 + 下拉列表 -->
      <div v-if="showDropdown" class="dropdown-menu">
        <div class="dropdown-search">
          <input
            ref="searchInputRef"
            v-model="searchQuery"
            type="text"
            class="search-input"
            placeholder="搜索律师姓名..."
            @keydown.escape="showDropdown = false"
            @input="onSearchInput"
          />
        </div>

        <div class="dropdown-list">
          <div v-if="filteredUsers.length === 0" class="empty-state">
            {{ searchQuery ? '无匹配结果' : '暂无律师可选' }}
          </div>
          <div
            v-for="user in filteredUsers"
            :key="user.userId"
            class="dropdown-item"
            :class="{ 'dropdown-item--selected': isSelected(user.userId) }"
            @click="selectUser(user)"
          >
            <span class="item-name">{{ user.displayName }}</span>
            <span v-if="multiple" class="item-checkmark">{{ isSelected(user.userId) ? '已选' : '' }}</span>
          </div>
        </div>

        <!-- 清空按钮 -->
        <div v-if="hasSelection" class="dropdown-footer">
          <button type="button" class="clear-btn" @click.stop="clearSelection">清空选择</button>
        </div>
      </div>
    </div>

    <!-- 错误提示 -->
    <div v-if="error" class="error-message">
      {{ error }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { UserListItem } from '../api/users'

const props = withDefaults(
  defineProps<{
    modelValue?: string | string[] | null
    users: UserListItem[]
    placeholder?: string
    error?: string
    multiple?: boolean
  }>(),
  {
    modelValue: null,
    placeholder: '请选择律师',
    multiple: false,
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string | string[] | null]
}>()

const showDropdown = ref(false)
const searchQuery = ref('')
const rootRef = ref<HTMLElement | null>(null)
const searchInputRef = ref<HTMLInputElement | null>(null)

function isSelectableUser(user: UserListItem) {
  return !!user.loginEnabled && !!String(user.loginName || '').trim()
}

const multiple = computed(() => !!props.multiple)

function normalizeSelectedIds(value: unknown): string[] {
  if (Array.isArray(value)) {
    return Array.from(new Set(value.map((item) => String(item || '').trim()).filter(Boolean)))
  }

  const normalized = String(value || '').trim()
  return normalized ? [normalized] : []
}

const selectedIds = computed(() => normalizeSelectedIds(props.modelValue))

const selectedLawyers = computed(() => {
  const userMap = new Map(props.users.map((user) => [user.userId, user]))
  return selectedIds.value
    .map((userId) => userMap.get(userId) || null)
    .filter((user): user is UserListItem => !!user)
})

const selectedLawyer = computed(() => selectedLawyers.value[0] || null)
const hasSelection = computed(() => selectedIds.value.length > 0)

const filteredUsers = computed(() => {
  if (!searchQuery.value.trim()) {
    return props.users.filter(isSelectableUser)
  }

  const query = searchQuery.value.toLowerCase()
  return props.users.filter(
    u =>
      isSelectableUser(u) &&
      String(u.displayName || '').toLowerCase().includes(query)
  )
})

function isSelected(userId: string) {
  return selectedIds.value.includes(userId)
}

const toggleDropdown = () => {
  showDropdown.value = !showDropdown.value
  if (showDropdown.value) {
    searchQuery.value = ''
    nextTick(() => searchInputRef.value?.focus())
  }
}

const selectUser = (user: UserListItem) => {
  if (multiple.value) {
    const nextSelection = new Set(selectedIds.value)
    if (nextSelection.has(user.userId)) {
      nextSelection.delete(user.userId)
    } else {
      nextSelection.add(user.userId)
    }
    emit('update:modelValue', Array.from(nextSelection))
    searchQuery.value = ''
    nextTick(() => searchInputRef.value?.focus())
    return
  }

  emit('update:modelValue', user.userId)
  showDropdown.value = false
}

const clearSelection = () => {
  emit('update:modelValue', multiple.value ? [] : null)
  showDropdown.value = false
}

const onSearchInput = () => {
  // 搜索时保持下拉框开启
}

function handleDocumentMouseDown(event: MouseEvent) {
  if (!showDropdown.value) return
  if (rootRef.value && event.target instanceof Node && !rootRef.value.contains(event.target)) {
    showDropdown.value = false
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleDocumentMouseDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleDocumentMouseDown)
})
</script>

<style scoped>
.lawyer-selector {
  position: relative;
  width: 100%;
}

.dropdown-wrapper {
  position: relative;
  width: 100%;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  background: white;
  transition: border-color 0.2s;
}

.dropdown-wrapper--open {
  border-color: #1976d2;
  border-bottom: none;
  border-radius: 4px 4px 0 0;
}

.dropdown-wrapper:hover {
  border-color: #bdbdbd;
}

.dropdown-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  cursor: pointer;
  user-select: none;
  min-height: 36px;
  gap: 8px;
}

.selected-display {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #333;
  font-size: 14px;
}

.selected-display--multi {
  flex-wrap: wrap;
  white-space: normal;
}

.selected-tag {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 2px 8px;
  border-radius: 999px;
  background: #e3f2fd;
  color: #0f4c81;
  font-size: 12px;
  font-weight: 600;
}

.placeholder {
  color: #999;
  font-size: 14px;
}

.dropdown-icon {
  flex-shrink: 0;
  font-size: 12px;
  transition: transform 0.2s;
  color: #999;
}

.dropdown-icon--rotated {
  transform: rotate(180deg);
}

.dropdown-menu {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: white;
  border: 1px solid #1976d2;
  border-top: none;
  border-radius: 0 0 4px 4px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
  z-index: 1000;
  max-height: 300px;
  display: flex;
  flex-direction: column;
}

.dropdown-search {
  padding: 8px;
  border-bottom: 1px solid #e0e0e0;
  flex-shrink: 0;
}

.search-input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #ddd;
  border-radius: 3px;
  font-size: 14px;
  outline: none;
  transition: border-color 0.2s;
}

.search-input:focus {
  border-color: #1976d2;
}

.dropdown-list {
  flex: 1;
  overflow-y: auto;
  min-height: 100px;
}

.dropdown-list::-webkit-scrollbar {
  width: 6px;
}

.dropdown-list::-webkit-scrollbar-track {
  background: transparent;
}

.dropdown-list::-webkit-scrollbar-thumb {
  background: #ccc;
  border-radius: 3px;
}

.dropdown-list::-webkit-scrollbar-thumb:hover {
  background: #999;
}

.dropdown-item {
  padding: 10px 12px;
  cursor: pointer;
  transition: background-color 0.2s;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dropdown-item:hover {
  background: #f5f5f5;
}

.dropdown-item--selected {
  background: #e3f2fd;
  font-weight: 600;
}

.dropdown-item--selected:hover {
  background: #bbdefb;
}

.item-name {
  font-size: 14px;
  font-weight: 500;
  color: #333;
}

.item-checkmark {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: #1976d2;
}

.empty-state {
  padding: 20px 12px;
  text-align: center;
  color: #999;
  font-size: 14px;
}

.dropdown-footer {
  padding: 8px;
  border-top: 1px solid #e0e0e0;
  flex-shrink: 0;
  text-align: center;
}

.clear-btn {
  padding: 6px 12px;
  background: #f5f5f5;
  border: 1px solid #ddd;
  border-radius: 3px;
  cursor: pointer;
  font-size: 13px;
  color: #666;
  transition: all 0.2s;
}

.clear-btn:hover {
  background: #eeeeee;
  border-color: #bbb;
  color: #333;
}

.error-message {
  margin-top: 6px;
  padding: 6px 8px;
  background: #ffebee;
  border-left: 3px solid #f44336;
  font-size: 12px;
  color: #c62828;
  border-radius: 2px;
}
</style>
