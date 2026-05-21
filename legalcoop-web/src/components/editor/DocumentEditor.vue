<script setup lang="ts">
import { ref, computed, onBeforeUnmount, watch, nextTick } from 'vue'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table'
import Placeholder from '@tiptap/extension-placeholder'
import { TextStyle, Color } from '@tiptap/extension-text-style'
import { VariableSlot } from './VariableSlot'

/* ── Props / Emits ── */
const props = defineProps<{
  modelValue?: string
  variables?: Array<{ code: string; label: string; value?: string; source?: string }>
  readonly?: boolean
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', val: string): void
  (e: 'save', html: string): void
}>()

/* ── Variable categories (for insert dropdown) ── */
const varCategories = [
  { label: '案件', items: [
    { code: '案件名称', label: '案件名称' }, { code: '内部编号', label: '内部编号' },
    { code: '法院案号', label: '法院案号' }, { code: '标的金额', label: '标的金额' },
    { code: '标的金额大写', label: '标的金额大写' }, { code: '已回款金额', label: '已回款金额' },
    { code: '剩余金额', label: '剩余金额' },
  ]},
  { label: '当事人', items: [
    { code: '申请人姓名', label: '申请人姓名' }, { code: '申请人身份证', label: '申请人身份证' },
    { code: '申请人地址', label: '申请人地址' }, { code: '申请人电话', label: '申请人电话' },
    { code: '被执行人姓名', label: '被执行人姓名' }, { code: '被执行人身份证', label: '被执行人身份证' },
    { code: '被执行人地址', label: '被执行人地址' },
  ]},
  { label: '律师/律所', items: [
    { code: '律师姓名', label: '律师姓名' }, { code: '执业证号', label: '执业证号' },
    { code: '律师电话', label: '律师电话' }, { code: '律所全称', label: '律所全称' },
    { code: '律所地址', label: '律所地址' },
  ]},
  { label: '法院', items: [
    { code: '法院全称', label: '法院全称' }, { code: '承办法官', label: '承办法官' },
  ]},
  { label: '日期', items: [
    { code: '当前日期', label: '当前日期' }, { code: '当前年份', label: '当前年份' },
    { code: '签署日期', label: '签署日期' },
  ]},
]

/* ── TipTap Editor ── */
const editor = useEditor({
  content: props.modelValue || '',
  editable: !props.readonly,
  extensions: [
    StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
    Underline,
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Table.configure({ resizable: true }),
    TableRow, TableHeader, TableCell,
    Placeholder.configure({ placeholder: '开始编辑文书内容…' }),
    TextStyle,
    Color,
    VariableSlot,
  ],
  onUpdate({ editor: ed }) {
    emit('update:modelValue', ed.getHTML())
  },
})

watch(() => props.modelValue, (val) => {
  if (editor.value && val !== editor.value.getHTML()) {
    editor.value.commands.setContent(val || '')
  }
})

onBeforeUnmount(() => editor.value?.destroy())

/* ── Toolbar state ── */
const showVarMenu = ref(false)
const showFontSizeMenu = ref(false)
const fontSizes = ['12px', '14px', '16px', '18px', '22px', '26px']
const currentFontSize = ref('14px')

function setFontSize(size: string) {
  currentFontSize.value = size
  // TipTap font-size via TextStyle + inline style
  editor.value?.chain().focus().setMark('textStyle', { fontSize: size } as any).run()
  showFontSizeMenu.value = false
}

function insertVar(v: { code: string; label: string }) {
  editor.value?.chain().focus().insertVariable({ code: v.code, label: v.label, value: '' }).run()
  showVarMenu.value = false
}

function insertTable() {
  editor.value?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
}

/* ── A4 Preview ── */
const previewHtml = computed(() => {
  if (!editor.value) return ''
  let html = editor.value.getHTML()
  // Replace variable slots with filled values for preview
  if (props.variables?.length) {
    props.variables.forEach(v => {
      const regex = new RegExp(`\\{\\{${v.code}\\}\\}`, 'g')
      html = html.replace(regex, `<span class="var-filled">${v.value || `[${v.label}]`}</span>`)
    })
  }
  return html
})

/* ── Save ── */
function handleSave() {
  if (editor.value) emit('save', editor.value.getHTML())
}

/* ── Export ── */
function exportWord() {
  const html = buildExportHtml()
  const blob = new Blob(['\ufeff' + html], { type: 'application/msword' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = '文书.doc'; a.click()
  URL.revokeObjectURL(url)
}

function exportPdf() {
  const win = window.open('', '_blank')
  if (!win) return
  win.document.write(buildExportHtml())
  win.document.close()
  setTimeout(() => { win.print() }, 300)
}

function buildExportHtml() {
  const body = previewHtml.value
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
@page { size: A4; margin: 2.8cm 2.5cm 2.5cm 2.5cm; }
body { font-family: FangSong, 仿宋, serif; font-size: 14pt; line-height: 28pt; color: #000; }
h1, h2 { font-family: 'FZXiaoBiaoSong-B05S', 方正小标宋简体, SimSun, serif; }
h1 { font-size: 22pt; text-align: center; }
h2 { font-size: 18pt; }
table { border-collapse: collapse; width: 100%; }
td, th { border: 1px solid #000; padding: 4px 8px; }
.var-filled { color: #000; }
.signature-zone { border: 1px dashed #999; padding: 20px; margin-top: 40px; text-align: right; min-height: 60px; }
@media print { .no-print { display: none; } }
</style></head><body>${body}</body></html>`
}
</script>

<template>
  <div class="doc-editor-wrap">
    <!-- Toolbar -->
    <div v-if="!readonly" class="editor-toolbar">
      <button :class="{ active: editor?.isActive('bold') }" @click="editor?.chain().focus().toggleBold().run()" title="加粗"><b>B</b></button>
      <button :class="{ active: editor?.isActive('italic') }" @click="editor?.chain().focus().toggleItalic().run()" title="斜体"><i>I</i></button>
      <button :class="{ active: editor?.isActive('underline') }" @click="editor?.chain().focus().toggleUnderline().run()" title="下划线"><u>U</u></button>
      <span class="tb-sep" />

      <!-- Font size -->
      <div class="tb-dropdown-wrap">
        <button @click="showFontSizeMenu = !showFontSizeMenu" title="字号">{{ currentFontSize }} ▾</button>
        <div v-if="showFontSizeMenu" class="tb-dropdown">
          <button v-for="s in fontSizes" :key="s" @click="setFontSize(s)">{{ s }}</button>
        </div>
      </div>
      <span class="tb-sep" />

      <!-- Alignment -->
      <button :class="{ active: editor?.isActive({ textAlign: 'left' }) }" @click="editor?.chain().focus().setTextAlign('left').run()" title="左对齐">≡</button>
      <button :class="{ active: editor?.isActive({ textAlign: 'center' }) }" @click="editor?.chain().focus().setTextAlign('center').run()" title="居中">☰</button>
      <button :class="{ active: editor?.isActive({ textAlign: 'right' }) }" @click="editor?.chain().focus().setTextAlign('right').run()" title="右对齐">≡</button>
      <span class="tb-sep" />

      <!-- Headings -->
      <button :class="{ active: editor?.isActive('heading', { level: 1 }) }" @click="editor?.chain().focus().toggleHeading({ level: 1 }).run()">H1</button>
      <button :class="{ active: editor?.isActive('heading', { level: 2 }) }" @click="editor?.chain().focus().toggleHeading({ level: 2 }).run()">H2</button>
      <span class="tb-sep" />

      <!-- Table -->
      <button @click="insertTable" title="插入表格">表格</button>
      <span class="tb-sep" />

      <!-- Variable insert -->
      <div class="tb-dropdown-wrap">
        <button class="tb-var-btn" @click="showVarMenu = !showVarMenu">变量 ▾</button>
        <div v-if="showVarMenu" class="tb-dropdown var-menu">
          <div v-for="cat in varCategories" :key="cat.label" class="var-cat">
            <div class="var-cat-label">{{ cat.label }}</div>
            <button v-for="v in cat.items" :key="v.code" @click="insertVar(v)" class="var-item">
              {{ v.label }}
            </button>
          </div>
        </div>
      </div>
      <span class="tb-sep" />

      <!-- Export -->
      <button @click="exportWord" title="导出Word">📄 Word</button>
      <button @click="exportPdf" title="打印/PDF">🖨 PDF</button>

      <button class="tb-save" @click="handleSave">💾 保存</button>
    </div>

    <!-- Main layout: editor + A4 preview -->
    <div class="editor-layout">
      <div class="editor-pane">
        <EditorContent :editor="editor" class="tiptap-content" />
      </div>
      <div class="preview-pane">
        <div class="a4-page" v-html="previewHtml" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.doc-editor-wrap {
  --lc-surface: var(--surface, #f9f9ff);
  --lc-surface-low: var(--surface-container-low, #f0f3ff);
  --lc-surface-lowest: var(--surface-container-lowest, #ffffff);
  --lc-surface-high: var(--surface-container-high, #dfe8ff);
  --lc-primary: var(--primary, #0037d0);
  --lc-primary-container: var(--primary_container, #1b4dff);
  --lc-on-surface: var(--on_surface, #111c2d);
  --lc-on-secondary: var(--on_secondary_container, #586579);
  --lc-link: var(--on_primary_fixed_variant, #0032c3);
  --lc-ghost-border: var(--border-default, rgba(196, 197, 217, 0.15));
  --lc-ambient-shadow: var(--ops-ambient-shadow, 0 0 24px rgba(17, 28, 45, 0.04));

  display: flex;
  flex-direction: column;
  height: 100%;
}

/* ── Toolbar ── */
.editor-toolbar {
  display: flex; align-items: center; gap: 2px; padding: 6px 10px;
  border: 1px solid var(--lc-ghost-border); border-radius: 6px 6px 0 0;
  background: var(--lc-surface-low); flex-wrap: wrap;
}
.editor-toolbar button {
  padding: 4px 8px; border: 1px solid transparent; border-radius: 6px;
  background: none; cursor: pointer; font-size: 0.75rem; color: var(--lc-on-surface);
  transition: all .12s;
}
.editor-toolbar button:hover { background: var(--lc-surface-high); }
.editor-toolbar button.active { background: var(--lc-surface-high); color: var(--lc-primary); border-color: var(--lc-ghost-border); }
.tb-sep { width: 1px; height: 20px; background: var(--lc-ghost-border); margin: 0 4px; }
.tb-save {
  margin-left: auto;
  background: linear-gradient(135deg, var(--lc-primary) 0%, var(--lc-primary-container) 100%) !important;
  color: var(--lc-surface-lowest) !important;
  font-weight: 600;
  border-radius: 4px !important;
  padding: 4px 14px !important;
}
.tb-var-btn { color: var(--lc-link) !important; font-weight: 600; }

/* Dropdown */
.tb-dropdown-wrap { position: relative; }
.tb-dropdown {
  position: absolute; top: calc(100% + 4px); left: 0; z-index: 50;
  background: var(--lc-surface-lowest); border: 1px solid var(--lc-ghost-border); border-radius: 6px;
  box-shadow: var(--lc-ambient-shadow); padding: 4px; min-width: 80px;
}
.tb-dropdown button { display: block; width: 100%; text-align: left; padding: 4px 10px; border: none; border-radius: 4px; }
.tb-dropdown button:hover { background: var(--lc-surface-high); }

/* Variable menu */
.var-menu { min-width: 200px; max-height: 320px; overflow-y: auto; }
.var-cat { margin-bottom: 4px; }
.var-cat-label { font-size: 0.6875rem; font-weight: 700; color: var(--lc-on-secondary); text-transform: uppercase; padding: 4px 10px 2px; }
.var-item { font-size: 12px; }

/* ── Layout ── */
.editor-layout {
  display: grid; grid-template-columns: 1fr 1fr; gap: 0;
  border: 1px solid var(--lc-ghost-border); border-top: none;
  border-radius: 0 0 6px 6px; overflow: hidden; min-height: 600px;
}

/* Editor pane */
.editor-pane {
  padding: 16px; overflow-y: auto; background: var(--lc-surface-lowest);
}

/* Preview pane */
.preview-pane {
  padding: 20px; overflow-y: auto; background: var(--lc-surface-low);
  display: flex; justify-content: center;
}
.a4-page {
  width: 210mm; min-height: 297mm; padding: 2.8cm 2.5cm 2.5cm 2.5cm;
  background: var(--lc-surface-lowest); box-shadow: var(--lc-ambient-shadow);
  font-family: FangSong, 仿宋, serif; font-size: 14pt; line-height: 28pt;
  color: #000;
}
.a4-page :deep(h1) {
  font-family: 'FZXiaoBiaoSong-B05S', 方正小标宋简体, SimSun, serif;
  font-size: 22pt; text-align: center; margin-bottom: 20pt;
}
.a4-page :deep(h2) {
  font-family: 'FZXiaoBiaoSong-B05S', 方正小标宋简体, SimSun, serif;
  font-size: 18pt;
}
.a4-page :deep(table) { border-collapse: collapse; width: 100%; }
.a4-page :deep(td), .a4-page :deep(th) { border: 1px solid #000; padding: 4px 8px; }
.a4-page :deep(.var-filled) { color: var(--lc-link); text-decoration: underline; text-decoration-style: dotted; }
</style>

<style>
/* Global TipTap styles (unscoped) */
.tiptap-content .tiptap { outline: none; min-height: 400px; }
.tiptap-content .tiptap p.is-editor-empty:first-child::before {
  content: attr(data-placeholder); float: left; color: var(--on_secondary_container, #586579);
  pointer-events: none; height: 0;
}
.tiptap-content .tiptap table { border-collapse: collapse; width: 100%; margin: 8px 0; }
.tiptap-content .tiptap td, .tiptap-content .tiptap th {
  border: 1px solid var(--border-default, rgba(196, 197, 217, 0.15)); padding: 6px 10px; min-width: 60px;
}
.tiptap-content .tiptap th { background: var(--surface-container-low, #f0f3ff); font-weight: 600; }
</style>
