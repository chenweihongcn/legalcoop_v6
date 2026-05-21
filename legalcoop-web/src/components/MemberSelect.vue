<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'

const props = defineProps<{
  modelValue: string | string[]
  options: { userId: string; displayName: string; roleLabel?: string }[]
  multiple?: boolean
  placeholder?: string
}>()
const emit = defineEmits(['update:modelValue'])

const open = ref(false)
const keyword = ref('')
const containerRef = ref<HTMLElement | null>(null)

const filtered = computed(() => {
  if (!keyword.value) return props.options
  const kw = keyword.value.toLowerCase()
  return props.options.filter(o => o.displayName.toLowerCase().includes(kw))
})

const selectedLabels = computed(() => {
  if (props.multiple) {
    const vals = (props.modelValue as string[]) || []
    return vals.map(v => props.options.find(o => o.userId === v)?.displayName || v)
  } else {
    const val = props.modelValue as string
    if (!val) return ''
    return props.options.find(o => o.userId === val)?.displayName || ''
  }
})

function toggleOpen() {
  open.value = true
  keyword.value = ''
}

function selectOption(opt: any) {
  if (props.multiple) {
    const vals = [...((props.modelValue as string[]) || [])]
    const idx = vals.indexOf(opt.userId)
    if (idx >= 0) vals.splice(idx, 1)
    else vals.push(opt.userId)
    emit('update:modelValue', vals)
  } else {
    emit('update:modelValue', opt.userId)
    open.value = false
  }
}

function removeTag(idx: number) {
  if (props.multiple) {
    const vals = [...((props.modelValue as string[]) || [])]
    vals.splice(idx, 1)
    emit('update:modelValue', vals)
  }
}

function handleClickOutside(e: MouseEvent) {
  if (containerRef.value && !containerRef.value.contains(e.target as Node)) {
    open.value = false
  }
}

onMounted(() => document.addEventListener('mousedown', handleClickOutside))
onUnmounted(() => document.removeEventListener('mousedown', handleClickOutside))
</script>

<template>
  <div class="member-select" ref="containerRef">
    <div class="ms-input-box" @click="toggleOpen">
      <!-- Multi-select Tags -->
      <template v-if="multiple">
        <div class="ms-tags">
          <span v-for="(lbl, i) in selectedLabels" :key="i" class="ms-tag">
            {{ lbl }} <span class="ms-tag-close" @click.stop="removeTag(i)">×</span>
          </span>
          <input v-model="keyword" class="ms-search-input" :placeholder="!selectedLabels.length ? (placeholder || '请选择...') : ''" />
        </div>
      </template>
      <!-- Single select -->
      <template v-else>
        <input v-if="open" v-model="keyword" class="ms-search-input-single" :placeholder="placeholder || '请输入搜索...'" autofocus />
        <div v-else class="ms-single-display" :class="{ empty: !selectedLabels }">{{ selectedLabels || placeholder || '请选择...' }}</div>
      </template>
    </div>

    <!-- Dropdown -->
    <div v-show="open" class="ms-dropdown">
      <div v-for="opt in filtered" :key="opt.userId" class="ms-option" @click.stop="selectOption(opt)">
        <div class="ms-opt-name">{{ opt.displayName }}</div>
        <div v-if="multiple && (modelValue as string[])?.includes(opt.userId)" class="ms-opt-check">✓</div>
        <div v-else-if="!multiple && modelValue === opt.userId" class="ms-opt-check">✓</div>
      </div>
      <div v-if="!filtered.length" class="ms-empty">无匹配结果</div>
    </div>
  </div>
</template>

<style scoped>
.member-select { position: relative; width: 100%; font-size: 14px; text-align: left;}
.ms-input-box {
  min-height: 38px; border: 1px solid #dcdfe6; border-radius: 4px; padding: 4px 8px;
  background: white; cursor: text; transition: border-color 0.2s;
  display: flex; align-items: center; flex-wrap: wrap; gap: 4px; box-sizing: border-box;
}
.ms-input-box:hover { border-color: #c0c4cc; }
.ms-tags { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; width: 100%; }
.ms-tag {
  background: #f4f4f5; border: 1px solid #e9e9eb; color: #909399; font-size: 12px;
  padding: 0 4px 0 8px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px;
}
.ms-tag-close { cursor: pointer; border-radius: 50%; width: 14px; height: 14px; display: inline-flex; align-items: center; justify-content: center; transition: background 0.2s; }
.ms-tag-close:hover { background: #c0c4cc; color: white; }
.ms-search-input, .ms-search-input-single { border: none; outline: none; flex: 1; min-width: 60px; font-size: 14px; background: transparent; padding: 0; margin: 0; box-shadow: none; height: 100%; }
.ms-search-input-single { width: 100%; height: 28px; line-height: 28px;}
.ms-single-display { flex: 1; color: #303133; height: 28px; line-height: 28px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ms-single-display.empty { color: #c0c4cc; }
.ms-dropdown {
  position: absolute; top: calc(100% + 4px); left: 0; width: 100%; max-height: 200px;
  overflow-y: auto; background: white; border: 1px solid #e4e7ed; box-shadow: 0 2px 12px 0 rgba(0,0,0,.1);
  border-radius: 4px; padding: 6px 0; z-index: 100;
}
.ms-option {
  padding: 0 12px; height: 34px; display: flex; align-items: center; justify-content: space-between;
  cursor: pointer; color: #606266;
}
.ms-option:hover { background-color: #f5f7fa; }
.ms-opt-check { color: #409eff; font-weight: bold; }
.ms-empty { padding: 10px; text-align: center; color: #999; }
</style>
