<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import * as XLSX from 'xlsx'
import {
  userApi,
  type UserImportRequestRow,
  type UserImportResult,
  type UserPermissionOverridePayload,
} from '../../api/users'

type OrgRoleOption = {
  roleCode: string
  roleName: string
  description?: string
}

type PermissionOption = {
  code: string
  label: string
  group?: string
}

type ParsedImportRow = UserImportRequestRow & {
  rowNo: number
  issues: string[]
}

const props = defineProps<{
  modelValue: boolean
  orgRoles: OrgRoleOption[]
  permissionOptions: PermissionOption[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'imported', result: UserImportResult): void
}>()

const TEMPLATE_HEADERS = [
  '姓名',
  '登录名',
  '密码',
  '手机号',
  '邮箱',
  '系统权限组',
  '业务身份',
  '团队层级',
  '团队负责人',
  '成员状态',
  '能力标签',
  '额外授予权限',
  '移除权限',
]

const REQUIRED_TEMPLATE_HEADERS = [
  '姓名',
  '登录名',
  '密码',
  '系统权限组',
  '业务身份',
  '团队层级',
  '团队负责人',
  '成员状态',
  '能力标签',
  '额外授予权限',
  '移除权限',
]

const FIELD_GUIDES = [
  { 字段: '姓名', 是否必填: '必填', 说明: '成员展示姓名。', 示例: '陈六' },
  { 字段: '登录名', 是否必填: '必填', 说明: '用于登录，租户内必须唯一。', 示例: 'chenliu' },
  { 字段: '密码', 是否必填: '必填', 说明: '至少 6 位，导入时会直接写入初始密码。', 示例: 'legal123' },
  { 字段: '手机号', 是否必填: '选填', 说明: '成员手机号；留空则不写入。', 示例: '13800138000' },
  { 字段: '邮箱', 是否必填: '选填', 说明: '成员邮箱；留空则不写入。', 示例: 'chenliu@legalcoop.cn' },
  { 字段: '系统权限组', 是否必填: '建议填写', 说明: '可填系统权限组名称或 roleCode；留空默认执行律师。支持多个值，使用逗号/分号分隔。', 示例: '执行律师' },
  { 字段: '业务身份', 是否必填: '建议填写', 说明: '可填中文或代码；留空默认执业律师。', 示例: '执业律师' },
  { 字段: '团队层级', 是否必填: '建议填写', 说明: '可填团队合伙人 / 团队普通成员；留空默认团队普通成员。', 示例: '团队普通成员' },
  { 字段: '团队负责人', 是否必填: '选填', 说明: '填写 是/否、true/false、1/0。', 示例: '否' },
  { 字段: '成员状态', 是否必填: '建议填写', 说明: '可填正常/禁用/离职或对应代码；留空默认正常。', 示例: '正常' },
  { 字段: '能力标签', 是否必填: '选填', 说明: '可填标签名称或代码，多个值用逗号/分号分隔。', 示例: '文书支持；客户沟通' },
  { 字段: '额外授予权限', 是否必填: '选填', 说明: '在系统权限组之外新增权限，可填权限名称或代码，多个值用逗号/分号分隔。', 示例: '创建项目；编辑项目信息' },
  { 字段: '移除权限', 是否必填: '选填', 说明: '从系统权限组中移除权限，可填权限名称或代码，多个值用逗号/分号分隔。', 示例: '删除草稿' },
]

const SAMPLE_ROW = {
  姓名: '陈六',
  登录名: 'chenliu',
  密码: 'legal123',
  手机号: '13800138000',
  邮箱: 'chenliu@legalcoop.cn',
  系统权限组: '执行律师',
  业务身份: '执业律师',
  团队层级: '团队普通成员',
  团队负责人: '否',
  成员状态: '正常',
  能力标签: '文书支持；客户沟通',
  额外授予权限: '创建项目；编辑项目信息',
  移除权限: '删除草稿',
}

const PROFESSIONAL_IDENTITY_OPTIONS = [
  { value: 'PRACTICING_LAWYER', label: '执业律师' },
  { value: 'INTERN_LAWYER', label: '实习律师' },
  { value: 'LAWYER_ASSISTANT', label: '律师助理' },
  { value: 'SUPPORT_STAFF', label: '其他辅助人员' },
] as const

const TEAM_RANK_OPTIONS = [
  { value: 'PARTNER', label: '团队合伙人' },
  { value: 'MEMBER', label: '团队普通成员' },
] as const

const PROFILE_STATUS_OPTIONS = [
  { value: 'ACTIVE', label: '正常' },
  { value: 'DISABLED', label: '禁用' },
  { value: 'LEFT', label: '离职' },
] as const

const CAPABILITY_TAG_OPTIONS = [
  { value: 'INVESTIGATION_SUPPORT', label: '调查支持' },
  { value: 'FINANCIAL_PROCESSING', label: '财务处理' },
  { value: 'DOCUMENT_SUPPORT', label: '文书支持' },
  { value: 'ARCHIVE_SUPPORT', label: '归档支持' },
  { value: 'CLIENT_COMMUNICATION', label: '客户沟通' },
  { value: 'RISK_SUPPORT', label: '风险支持' },
] as const

const fileMeta = ref<{ name: string; size: number } | null>(null)
const parsedRows = ref<ParsedImportRow[]>([])
const importError = ref('')
const importResult = ref<UserImportResult | null>(null)
const importing = ref(false)
const fileInputKey = ref(0)

const roleAliasMap = computed(() => {
  const map = new Map<string, string>()
  map.set('TENANT_EXEC_LAWYER', 'TENANT_EXEC_LAWYER')
  map.set('执行律师', 'TENANT_EXEC_LAWYER')
  map.set('律师', 'TENANT_EXEC_LAWYER')
  map.set('TENANT_TEAM_LEAD', 'TENANT_TEAM_LEAD')
  map.set('团队主管', 'TENANT_TEAM_LEAD')
  map.set('TENANT_LAWYER_ASSISTANT', 'TENANT_LAWYER_ASSISTANT')
  map.set('律师助理', 'TENANT_LAWYER_ASSISTANT')
  map.set('TENANT_FINANCE_SPECIALIST', 'TENANT_FINANCE_SPECIALIST')
  map.set('财务专员', 'TENANT_FINANCE_SPECIALIST')
  map.set('TENANT_INVESTIGATOR', 'TENANT_INVESTIGATOR')
  map.set('调查员', 'TENANT_INVESTIGATOR')
  for (const role of props.orgRoles || []) {
    const code = String(role.roleCode || '').trim()
    const name = String(role.roleName || '').trim()
    if (!code) continue
    map.set(code, code)
    map.set(code.toUpperCase(), code)
    map.set(code.toLowerCase(), code)
    if (name) map.set(name, code)
  }
  return map
})

const permissionAliasMap = computed(() => {
  const map = new Map<string, string>()
  for (const permission of props.permissionOptions || []) {
    const code = String(permission.code || '').trim()
    const label = String(permission.label || '').trim()
    if (!code) continue
    map.set(code, code)
    map.set(code.toLowerCase(), code)
    map.set(code.toUpperCase(), code)
    if (label) map.set(label, code)
  }
  return map
})

const permissionLabelMap = computed<Record<string, string>>(() => Object.fromEntries(
  (props.permissionOptions || []).map((permission) => [permission.code, permission.label])
))

const localIssues = computed(() => parsedRows.value.flatMap((row) => row.issues.map((issue) => `第 ${row.rowNo} 行：${issue}`)))
const previewRows = computed(() => parsedRows.value.slice(0, 6))
const canImport = computed(() => parsedRows.value.length > 0 && !localIssues.value.length && !importing.value)

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) {
      resetState()
    }
  }
)

function closeDialog() {
  emit('update:modelValue', false)
}

function resetState() {
  fileMeta.value = null
  parsedRows.value = []
  importError.value = ''
  importResult.value = null
  fileInputKey.value += 1
}

function normalizeCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).replace(/\r?\n/g, ' ').trim()
}

function splitMultiValue(value: string): string[] {
  return [...new Set(
    String(value || '')
      .split(/[\n,，;；、|]+/)
      .map((item) => item.trim())
      .filter(Boolean)
  )]
}

function formatFileSize(size: number): string {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(size / 1024, 0.1).toFixed(1)} KB`
}

function resolveAliasValue(aliasMap: Map<string, string>, rawValue: string): string | null {
  if (!rawValue) return null
  return aliasMap.get(rawValue) || aliasMap.get(rawValue.toUpperCase()) || aliasMap.get(rawValue.toLowerCase()) || null
}

function resolveRoleCodes(rawValue: string, issues: string[]): string[] {
  const tokens = splitMultiValue(rawValue)
  if (!tokens.length) return ['TENANT_EXEC_LAWYER']
  const resolved = tokens.map((token) => resolveAliasValue(roleAliasMap.value, token)).filter(Boolean) as string[]
  const unknown = tokens.filter((token) => !resolveAliasValue(roleAliasMap.value, token))
  if (unknown.length) issues.push(`系统权限组无法识别：${unknown.join('、')}`)
  return [...new Set(resolved)]
}

function resolveProfessionalIdentity(rawValue: string, issues: string[]): UserImportRequestRow['professionalIdentity'] {
  if (!rawValue) return 'PRACTICING_LAWYER'
  const aliasMap = new Map<string, UserImportRequestRow['professionalIdentity']>()
  for (const option of PROFESSIONAL_IDENTITY_OPTIONS) {
    aliasMap.set(option.value, option.value)
    aliasMap.set(option.label, option.value)
  }
  const resolved = resolveAliasValue(aliasMap as unknown as Map<string, string>, rawValue) as UserImportRequestRow['professionalIdentity'] | null
  if (!resolved) {
    issues.push(`业务身份无法识别：${rawValue}`)
    return 'PRACTICING_LAWYER'
  }
  return resolved
}

function resolveTeamRank(rawValue: string, issues: string[]): UserImportRequestRow['teamRank'] {
  if (!rawValue) return 'MEMBER'
  const aliasMap = new Map<string, UserImportRequestRow['teamRank']>()
  aliasMap.set('PARTNER', 'PARTNER')
  aliasMap.set('团队合伙人', 'PARTNER')
  aliasMap.set('MEMBER', 'MEMBER')
  aliasMap.set('团队普通成员', 'MEMBER')
  const resolved = resolveAliasValue(aliasMap as unknown as Map<string, string>, rawValue) as UserImportRequestRow['teamRank'] | null
  if (!resolved) {
    issues.push(`团队层级无法识别：${rawValue}`)
    return 'MEMBER'
  }
  return resolved
}

function resolveStatus(rawValue: string, issues: string[]): UserImportRequestRow['status'] {
  if (!rawValue) return 'ACTIVE'
  const aliasMap = new Map<string, UserImportRequestRow['status']>()
  aliasMap.set('ACTIVE', 'ACTIVE')
  aliasMap.set('正常', 'ACTIVE')
  aliasMap.set('DISABLED', 'DISABLED')
  aliasMap.set('禁用', 'DISABLED')
  aliasMap.set('LEFT', 'LEFT')
  aliasMap.set('离职', 'LEFT')
  const resolved = resolveAliasValue(aliasMap as unknown as Map<string, string>, rawValue) as UserImportRequestRow['status'] | null
  if (!resolved) {
    issues.push(`成员状态无法识别：${rawValue}`)
    return 'ACTIVE'
  }
  return resolved
}

function resolveBoolean(rawValue: string, issues: string[]): boolean {
  const normalized = String(rawValue || '').trim()
  if (!normalized) return false
  const upper = normalized.toUpperCase()
  if (['是', 'Y', 'YES', 'TRUE', '1'].includes(upper) || normalized === '是') return true
  if (['否', 'N', 'NO', 'FALSE', '0'].includes(upper) || normalized === '否') return false
  issues.push(`团队负责人填写值无效：${normalized}`)
  return false
}

function resolveCapabilityTags(rawValue: string, issues: string[]): string[] {
  const tokens = splitMultiValue(rawValue)
  if (!tokens.length) return []
  const aliasMap = new Map<string, string>()
  for (const option of CAPABILITY_TAG_OPTIONS) {
    aliasMap.set(option.value, option.value)
    aliasMap.set(option.label, option.value)
  }
  // Backward compatibility: older templates used “风控支持”.
  aliasMap.set('风控支持', 'RISK_SUPPORT')
  const resolved = tokens.map((token) => resolveAliasValue(aliasMap, token)).filter(Boolean) as string[]
  const unknown = tokens.filter((token) => !resolveAliasValue(aliasMap, token))
  if (unknown.length) issues.push(`能力标签无法识别：${unknown.join('、')}`)
  return [...new Set(resolved)]
}

function normalizeMobile(rawValue: string, issues: string[]): string {
  const normalized = String(rawValue || '').trim()
  if (!normalized) return ''
  if (!/^[0-9+()\-\s]{6,24}$/.test(normalized)) {
    issues.push(`手机号格式无效：${normalized}`)
  }
  return normalized
}

function normalizeEmail(rawValue: string, issues: string[]): string {
  const normalized = String(rawValue || '').trim().toLowerCase()
  if (!normalized) return ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    issues.push(`邮箱格式无效：${rawValue}`)
  }
  return normalized
}

function resolvePermissionCodes(rawValue: string, fieldLabel: string, issues: string[]): string[] {
  const tokens = splitMultiValue(rawValue)
  if (!tokens.length) return []
  const resolved = tokens.map((token) => resolveAliasValue(permissionAliasMap.value, token)).filter(Boolean) as string[]
  const unknown = tokens.filter((token) => !resolveAliasValue(permissionAliasMap.value, token))
  if (unknown.length) issues.push(`${fieldLabel}无法识别：${unknown.join('、')}`)
  return [...new Set(resolved)]
}

function buildPermissionOverrides(grantRawValue: string, denyRawValue: string, issues: string[]): UserPermissionOverridePayload[] {
  const grantPermissions = resolvePermissionCodes(grantRawValue, '额外授予权限', issues)
  const denyPermissions = resolvePermissionCodes(denyRawValue, '移除权限', issues)
  const conflictPermissions = grantPermissions.filter((permission) => denyPermissions.includes(permission))
  if (conflictPermissions.length) {
    issues.push(`同一权限不能同时授予和移除：${conflictPermissions.join('、')}`)
  }
  return [
    ...grantPermissions.map((permission) => ({ permission, type: 'GRANT' as const })),
    ...denyPermissions
      .filter((permission) => !grantPermissions.includes(permission))
      .map((permission) => ({ permission, type: 'DENY' as const })),
  ]
}

function buildParsedRow(record: Record<string, string>, rowNo: number): ParsedImportRow {
  const issues: string[] = []
  const displayName = normalizeCell(record['姓名'])
  const loginName = normalizeCell(record['登录名'])
  const password = normalizeCell(record['密码'])
  const mobile = normalizeMobile(normalizeCell(record['手机号']), issues)
  const email = normalizeEmail(normalizeCell(record['邮箱']), issues)
  const roleCodes = resolveRoleCodes(normalizeCell(record['系统权限组']), issues)
  const professionalIdentity = resolveProfessionalIdentity(normalizeCell(record['业务身份']), issues)
  const teamRank = resolveTeamRank(normalizeCell(record['团队层级']), issues)
  const isTeamLead = resolveBoolean(normalizeCell(record['团队负责人']), issues)
  const status = resolveStatus(normalizeCell(record['成员状态']), issues)
  const capabilityTags = resolveCapabilityTags(normalizeCell(record['能力标签']), issues)
  const permissionOverrides = buildPermissionOverrides(
    normalizeCell(record['额外授予权限']),
    normalizeCell(record['移除权限']),
    issues,
  )

  if (!displayName) issues.push('姓名不能为空')
  if (!loginName) issues.push('登录名不能为空')
  if (!password) issues.push('密码不能为空')
  if (password && password.length < 6) issues.push('密码至少 6 位')
  if (!roleCodes.length) issues.push('系统权限组至少保留一个有效值')

  return {
    rowNo,
    displayName,
    loginName,
    password,
    mobile,
    email,
    roleCode: roleCodes[0] || 'TENANT_EXEC_LAWYER',
    orgRoleCode: roleCodes[0] || 'TENANT_EXEC_LAWYER',
    roleCodes,
    orgRoleCodes: roleCodes,
    professionalIdentity,
    teamRank,
    isTeamLead,
    employmentType: 'INTERNAL',
    status,
    capabilityTags,
    permissionOverrides,
    issues,
  }
}

async function downloadTemplate() {
  const workbook = XLSX.utils.book_new()
  const templateSheet = XLSX.utils.aoa_to_sheet([
    TEMPLATE_HEADERS,
    TEMPLATE_HEADERS.map((header) => SAMPLE_ROW[header as keyof typeof SAMPLE_ROW] || ''),
  ])
  templateSheet['!cols'] = [
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 28 },
    { wch: 24 },
    { wch: 16 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 22 },
    { wch: 36 },
    { wch: 36 },
  ]
  XLSX.utils.book_append_sheet(workbook, templateSheet, '成员导入模板')

  const guideSheet = XLSX.utils.json_to_sheet(FIELD_GUIDES)
  guideSheet['!cols'] = [{ wch: 14 }, { wch: 10 }, { wch: 44 }, { wch: 28 }]
  XLSX.utils.book_append_sheet(workbook, guideSheet, '字段说明')

  const roleSheet = XLSX.utils.json_to_sheet((props.orgRoles || []).map((role) => ({
    系统权限组: role.roleName,
    roleCode: role.roleCode,
    说明: role.description || '',
  })))
  roleSheet['!cols'] = [{ wch: 18 }, { wch: 28 }, { wch: 40 }]
  XLSX.utils.book_append_sheet(workbook, roleSheet, '系统权限组')

  const permissionSheet = XLSX.utils.json_to_sheet((props.permissionOptions || []).map((permission) => ({
    权限名称: permission.label,
    权限代码: permission.code,
    分组: permission.group || '',
  })))
  permissionSheet['!cols'] = [{ wch: 28 }, { wch: 28 }, { wch: 18 }]
  XLSX.utils.book_append_sheet(workbook, permissionSheet, '权限代码')

  XLSX.writeFile(workbook, `成员治理导入模板_${Date.now()}.xlsx`)
}

async function handleFileChange(event: Event) {
  const target = event.target as HTMLInputElement | null
  const file = target?.files?.[0]
  importError.value = ''
  importResult.value = null
  parsedRows.value = []
  if (!file) return
  fileMeta.value = { name: file.name, size: file.size }
  const ext = file.name.split('.').pop()?.toLowerCase() || ''
  if (!['xls', 'xlsx'].includes(ext)) {
    importError.value = '仅支持 .xls / .xlsx 文件'
    return
  }
  try {
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: false, cellDates: true })
    const firstSheetName = workbook.SheetNames[0]
    if (!firstSheetName) {
      importError.value = '未找到可读取的工作表'
      return
    }
    const worksheet = workbook.Sheets[firstSheetName]
    if (!worksheet) {
      importError.value = '未找到可读取的工作表'
      return
    }
    const matrix = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' }) as Array<Array<unknown>>
    const headers = (matrix[0] || []).map((cell) => normalizeCell(cell))
    const missingHeaders = REQUIRED_TEMPLATE_HEADERS.filter((header) => !headers.includes(header))
    if (missingHeaders.length) {
      importError.value = `模板表头不匹配，缺少：${missingHeaders.join('、')}`
      return
    }
    const headerIndexMap = Object.fromEntries(headers.map((header, index) => [header, index])) as Record<string, number>
    const rows = matrix
      .slice(1)
      .map((cells, index) => {
        const record = Object.fromEntries(
          TEMPLATE_HEADERS.map((header) => {
            const cellIndex = headerIndexMap[header]
            return [header, normalizeCell(cellIndex === undefined ? '' : cells[cellIndex])]
          })
        ) as Record<string, string>
        return { record, rowNo: index + 2 }
      })
      .filter(({ record }) => TEMPLATE_HEADERS.some((header) => record[header]))

    if (!rows.length) {
      importError.value = '导入文件中没有可用数据行'
      return
    }
    if (rows.length > 200) {
      importError.value = '单次最多导入 200 条成员记录，请拆分后再试'
      return
    }

    parsedRows.value = rows.map(({ record, rowNo }) => buildParsedRow(record, rowNo))
  } catch (error: unknown) {
    importError.value = error instanceof Error ? error.message : '解析导入文件失败'
  }
}

function formatPermissionOverrides(overrides: UserPermissionOverridePayload[]): string {
  if (!overrides.length) return '—'
  return overrides.map((override) => `${override.type === 'GRANT' ? '+' : '-'}${permissionLabelMap.value[override.permission] || override.permission}`).join('；')
}

async function handleImport() {
  if (!canImport.value) return
  importing.value = true
  importError.value = ''
  try {
    const result = await userApi.importUsers(parsedRows.value)
    importResult.value = result
    if (result.successCount > 0) {
      emit('imported', result)
    }
  } catch (error: unknown) {
    importError.value = error instanceof Error ? error.message : '成员导入失败'
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <div v-if="modelValue" class="import-mask" @click.self="closeDialog">
    <div class="import-dialog">
      <div class="import-head">
        <div>
          <h2>成员批量导入</h2>
          <p>按模板一次性导入姓名、登录名、密码、手机号、邮箱、系统权限组、成员档案和权限覆盖。</p>
        </div>
        <button class="btn-ghost" @click="closeDialog">关闭</button>
      </div>

      <div class="import-grid">
        <section class="import-panel">
          <div class="panel-head-inline">
            <h3>1. 下载模板</h3>
            <button class="btn-primary" @click="downloadTemplate">下载模板</button>
          </div>
          <ul class="hint-list">
            <li>首个工作表固定为“成员导入模板”，请勿删除表头。</li>
            <li>新模板支持手机号、邮箱；旧模板没有这两列也仍可导入。</li>
            <li>系统权限组、权限项既支持填写中文名称，也支持填写代码。</li>
            <li>成员档案字段留空时会按默认值导入：执业律师、团队普通成员、正常。</li>
          </ul>
        </section>

        <section class="import-panel">
          <div class="panel-head-inline">
            <h3>2. 上传文件</h3>
            <span v-if="parsedRows.length" class="summary-chip">{{ parsedRows.length }} 行</span>
          </div>
          <label class="upload-box">
            <input :key="fileInputKey" type="file" accept=".xls,.xlsx" @change="handleFileChange" />
            <span>选择 Excel 文件</span>
            <small>仅支持 .xls / .xlsx，单次最多 200 行</small>
          </label>
          <p v-if="fileMeta" class="file-meta">{{ fileMeta.name }} · {{ formatFileSize(fileMeta.size) }}</p>
          <p v-if="importError" class="err-msg">{{ importError }}</p>
          <div v-if="localIssues.length" class="issue-box">
            <strong>上传后发现以下问题：</strong>
            <ul>
              <li v-for="issue in localIssues" :key="issue">{{ issue }}</li>
            </ul>
          </div>
        </section>
      </div>

      <section v-if="parsedRows.length" class="import-panel import-panel-wide">
        <div class="panel-head-inline">
          <h3>3. 导入预览</h3>
          <span class="summary-chip">仅预览前 {{ previewRows.length }} 行</span>
        </div>
        <div class="table-wrap">
          <table class="preview-table">
            <thead>
              <tr>
                <th>行号</th>
                <th>姓名</th>
                <th>登录名</th>
                <th>联系方式</th>
                <th>系统权限组</th>
                <th>成员档案</th>
                <th>权限覆盖</th>
                <th>校验结果</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in previewRows" :key="row.rowNo">
                <td>{{ row.rowNo }}</td>
                <td>{{ row.displayName || '—' }}</td>
                <td>{{ row.loginName || '—' }}</td>
                <td>
                  {{ row.mobile || '—' }}
                  <span class="cell-sub">{{ row.email || '未填写邮箱' }}</span>
                </td>
                <td>{{ (row.orgRoleCodes || []).join('、') || '—' }}</td>
                <td>
                  {{ row.professionalIdentity }}
                  <span class="cell-sub">{{ row.teamRank }} / {{ row.status }}</span>
                </td>
                <td>{{ formatPermissionOverrides(row.permissionOverrides || []) }}</td>
                <td>
                  <span v-if="row.issues.length" class="cell-error">{{ row.issues.join('；') }}</span>
                  <span v-else class="cell-ok">通过</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="importResult" class="import-panel import-panel-wide">
        <div class="panel-head-inline">
          <h3>4. 导入结果</h3>
          <div class="summary-chips">
            <span class="summary-chip">总计 {{ importResult.totalCount }}</span>
            <span class="summary-chip summary-chip-success">成功 {{ importResult.successCount }}</span>
            <span class="summary-chip summary-chip-danger">失败 {{ importResult.failureCount }}</span>
          </div>
        </div>
        <div class="table-wrap">
          <table class="preview-table result-table">
            <thead>
              <tr>
                <th>行号</th>
                <th>姓名</th>
                <th>登录名</th>
                <th>结果</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in importResult.items" :key="`${item.rowNo}-${item.loginName}-${item.status}`">
                <td>{{ item.rowNo }}</td>
                <td>{{ item.displayName || '—' }}</td>
                <td>{{ item.loginName || '—' }}</td>
                <td>
                  <span :class="item.status === 'SUCCESS' ? 'cell-ok' : 'cell-error'">
                    {{ item.status === 'SUCCESS' ? '成功' : '失败' }}
                  </span>
                </td>
                <td>{{ item.message }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="import-foot">
        <button class="btn-ghost" @click="resetState">重置</button>
        <div class="foot-actions">
          <button class="btn-ghost" @click="closeDialog">关闭</button>
          <button class="btn-primary" :disabled="!canImport" @click="handleImport">
            {{ importing ? '导入中…' : '开始导入' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.import-mask {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(17, 28, 45, 0.24);
}

.import-dialog {
  width: min(1120px, calc(100vw - 48px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 20px;
  border-radius: var(--ops-radius-medium, 6px);
  background: var(--surface-container-lowest, #fff);
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
  color: var(--on-surface);
}

.import-head,
.panel-head-inline,
.import-foot,
.foot-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.import-head {
  margin-bottom: 16px;
}

.import-head h2,
.panel-head-inline h3 {
  margin: 0;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
}

.import-head p {
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.import-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.import-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  margin-bottom: 12px;
  border-radius: var(--ops-radius-medium, 6px);
  background: var(--surface, #f9f9ff);
  border: 1px solid rgba(196, 197, 217, 0.18);
}

.import-panel-wide {
  width: 100%;
}

.hint-list,
.issue-box ul {
  margin: 0;
  padding-left: 18px;
  color: var(--text-secondary);
  font-size: 0.8125rem;
  line-height: 1.6;
}

.upload-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
  border-radius: var(--ops-radius-default, 4px);
  background: var(--surface-container-lowest, #fff);
  border: 1px dashed rgba(196, 197, 217, 0.5);
  cursor: pointer;
}

.upload-box input {
  display: none;
}

.upload-box span {
  font-weight: 600;
}

.upload-box small,
.file-meta {
  color: var(--text-secondary);
  font-size: 0.75rem;
}

.issue-box {
  padding: 12px 14px;
  border-radius: var(--ops-radius-default, 4px);
  background: rgba(197, 29, 19, 0.06);
  color: var(--tertiary_container, #c51d13);
}

.issue-box strong {
  display: block;
  margin-bottom: 6px;
}

.table-wrap {
  overflow: auto;
}

.preview-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 0.8125rem;
}

.preview-table th,
.preview-table td {
  padding: 10px 12px;
  vertical-align: top;
  text-align: left;
}

.preview-table thead th {
  position: sticky;
  top: 0;
  background: var(--surface-container-low, #f0f3ff);
  color: var(--text-secondary);
  font-size: 0.6875rem;
  letter-spacing: 0.05px;
}

.preview-table tbody tr:nth-child(odd) {
  background: rgba(255, 255, 255, 0.92);
}

.preview-table tbody tr:nth-child(even) {
  background: rgba(240, 243, 255, 0.72);
}

.cell-sub {
  display: block;
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 0.6875rem;
}

.cell-ok {
  color: var(--on_secondary_container, #586579);
}

.cell-error,
.err-msg {
  color: var(--tertiary_container, #c51d13);
}

.summary-chip,
.summary-chips {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.summary-chip {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--surface-container-low, #f0f3ff);
  font-size: 0.75rem;
  color: var(--on-surface);
}

.summary-chip-success {
  background: rgba(88, 101, 121, 0.12);
  color: var(--on_secondary_container, #586579);
}

.summary-chip-danger {
  background: rgba(197, 29, 19, 0.08);
  color: var(--tertiary_container, #c51d13);
}

.btn-primary,
.btn-ghost {
  min-height: var(--ops-control-height-default, 36px);
  padding: 0 16px;
  border-radius: var(--ops-radius-default, 4px);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary {
  border: none;
  background: var(--button-primary-bg, linear-gradient(135deg, #0a66ff 0%, #39a7ff 100%));
  color: #fff;
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-ghost {
  border: 1px solid rgba(196, 197, 217, 0.24);
  background: var(--surface-container-lowest, #fff);
  color: var(--on-surface);
}

.import-foot {
  margin-top: 8px;
}

@media (max-width: 960px) {
  .import-mask {
    padding: 0;
  }

  .import-dialog {
    width: 100vw;
    max-height: 100vh;
    border-radius: 0;
  }

  .import-grid,
  .import-head,
  .panel-head-inline,
  .import-foot,
  .foot-actions {
    grid-template-columns: 1fr;
    flex-direction: column;
    align-items: stretch;
  }
}
</style>