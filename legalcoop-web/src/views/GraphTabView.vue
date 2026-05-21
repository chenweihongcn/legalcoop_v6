<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, nextTick, computed, watch } from 'vue'
import { Graph } from '@antv/g6'
import { graphApi } from '../api/graph'
import type { NodeDTO, EdgeDTO, RelationTypeDictEntry, PatchEdgeRequest } from '../types/graph'
import { ASSET_RELATION_TYPES } from '../types/graph'

const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

// ── Template refs ────────────────────────────────────────────────
const canvasWrap = ref<HTMLDivElement>()
let g6: Graph | null = null

// ── Raw data ─────────────────────────────────────────────────────
const rawNodes = ref<NodeDTO[]>([])
const rawEdges = ref<EdgeDTO[]>([])
const dictRelations = ref<RelationTypeDictEntry[]>([])

// ── UI state ─────────────────────────────────────────────────────
const loading = ref(false)
const errorMsg = ref('')
const selectedNode = ref<NodeDTO | null>(null)
const loadingDetail = ref(false)
const nodeDetail = ref<any>(null)
const showAddEdge = ref(false)
const filterAssets = ref(false)
const filterVerified = ref(false)
const showRelationPanel = ref(true)
const isFullscreen = ref(false)
let _savedRelPanel = true
const relationKeyword = ref('')
const relationTypeFilter = ref('')
const relationDirectionFilter = ref('')
const relationVerifiedFilter = ref('')
const relationSourceFilter = ref('')
const relationSortKey = ref('verified_first')
const selectedRelationId = ref('')
const selectedSubsetNodeIds = ref<string[]>([])
const subsetOnly = ref(false)
const toastMsg = ref('')
const toastVisible = ref(false)

// ── Dimension filters ──
const nodeTypeFilter = ref<string>('ALL')
const edgeTypeFilter = ref<string>('ALL')

// ── Timeline filter state ──
const timelineFrom = ref('')
const timelineTo = ref('')

// ── Asset-edge dialog state ──
const showAddAssetEdge = ref(false)
const assetEdgeForm = ref({
  sourceAssetId: '', targetAssetId: '', relationType: 'ASSET_TRANSFER',
  rightsType: '', happenedAt: '', expiryAt: '', documentRef: '', legalBasis: '',
  transferPrice: null as number | null, transferCurrency: 'CNY',
  notes: '',
})

// Penetration depth tracking
const depthMap = new Map<string, number>()
let prevSelId = ''
// Click-focus: track highlighted neighborhood
let focusHighlightIds = new Set<string>()
// Quick filter chips
const quickFilterRole = ref<string>('')  // '', 'DEBTOR', 'APPLICANT', 'GUARANTOR', 'ASSET'

// ── Visual constants (办案导向统一规范) ─────────────────────────
const NODE_PALETTE: Record<string, { fill: string; stroke: string }> = {
  PERSON:      { fill: '#4B7BE5', stroke: '#2052CC' },
  COMPANY:     { fill: '#2BB5A0', stroke: '#1A8A79' },
  BANK:        { fill: '#28A745', stroke: '#1C7A32' },
  REAL_ESTATE: { fill: '#FF8C00', stroke: '#CC7000' },
  VEHICLE:     { fill: '#FFC107', stroke: '#B38600' },
  STOCK:       { fill: '#9C27B0', stroke: '#7B1FA2' },
  FUND:        { fill: '#9C27B0', stroke: '#7B1FA2' },
  INSURANCE:   { fill: '#607D8B', stroke: '#455A64' },
  PROPERTY:    { fill: '#FF8C00', stroke: '#CC7000' },
  ASSET:       { fill: '#6C757D', stroke: '#49525B' },
  MOVABLE:         { fill: '#FFC107', stroke: '#B38600' },
  PROPERTY_RIGHTS: { fill: '#9C27B0', stroke: '#7B1FA2' },
  OTHER_PROPERTY:  { fill: '#6C757D', stroke: '#49525B' },
}
// Role-based override palette (highest priority)
const ROLE_PALETTE: Record<string, { fill: string; stroke: string }> = {
  DEBTOR:    { fill: '#E54B4B', stroke: '#B33030' },
  APPLICANT: { fill: '#1890FF', stroke: '#0050B3' },
  GUARANTOR: { fill: '#8896A8', stroke: '#5F6B7A' },
  THIRD_PARTY: { fill: '#8896A8', stroke: '#5F6B7A' },
  ASSISTANT: { fill: '#8896A8', stroke: '#5F6B7A' },
}

const NODE_TYPE_LABEL: Record<string, string> = {
  PERSON: '自然人', COMPANY: '企业', BANK: '银行账户',
  REAL_ESTATE: '不动产', VEHICLE: '车辆', STOCK: '股权',
  FUND: '基金', INSURANCE: '保险', PROPERTY: '财产', ASSET: '财产线索',
  MOVABLE: '动产', PROPERTY_RIGHTS: '财产性权益', OTHER_PROPERTY: '其他财产',
}

const DEFAULT_NODE_PALETTE = { fill: '#6C757D', stroke: '#49525B' }

function nodeTypeFill(nodeType?: string): string {
  return (NODE_PALETTE[nodeType || ''] ?? DEFAULT_NODE_PALETTE).fill
}

function nodeTypeLabel(nodeType?: string): string {
  return NODE_TYPE_LABEL[nodeType || ''] ?? '?'
}

const REL_FALLBACK: Record<string, string> = {
  REL_CONTROLS: '实际控制', REL_SHAREHOLDING: '股权持有',
  REL_LEGAL_REP: '法代', REL_SPOUSE: '配偶',
  REL_PARENT_CHILD: '亲子', REL_SIBLING: '兄弟姐妹',
  REL_GUARANTOR: '担保', REL_AFFILIATE: '关联企业',
  REL_NOMINEE: '代持', REL_DEBTOR_OF: '债务',
  REL_EMPLOYED_BY: '雇佣', REL_PARTNER: '合伙人',
  OWNERSHIP: '持有', AFFILIATED: '关联',
  // ── 财产权属类型 ──
  OWN_REGISTERED: '登记所有', OWN_BENEFICIAL: '受益所有',
  OWN_NOMINEE: '代持', OWN_CUSTODIAL: '托管',
  OWN_TRUST: '信托持有', OWN_JOINT: '共同所有',
  OWN_COMMON: '共有', OWN_LEASE: '租赁',
  OWN_MORTGAGE: '抵押', OWN_PLEDGE: '质押',
  OWN_SEIZED: '查封', OWN_FROZEN: '冻结',
}

const UNDIRECTED_TYPES = new Set([
  'REL_SPOUSE', 'REL_SIBLING', 'REL_AFFILIATE', 'REL_PARTNER',
])

// ── Node shape per type (办案导向：人=圆, 公司=方, 担保/银行=菱, 财产=六边/星/三角) ──
const NODE_SHAPE_MAP: Record<string, string> = {
  PERSON: 'circle', COMPANY: 'rect', BANK: 'diamond',
  REAL_ESTATE: 'hexagon', VEHICLE: 'triangle', STOCK: 'star',
  FUND: 'star', INSURANCE: 'diamond', PROPERTY: 'hexagon', ASSET: 'circle',
  MOVABLE: 'triangle', PROPERTY_RIGHTS: 'star', OTHER_PROPERTY: 'hexagon',
}
// Guarantor/third-party override shape to diamond
const ROLE_SHAPE_MAP: Record<string, string> = {
  GUARANTOR: 'diamond', THIRD_PARTY: 'diamond', ASSISTANT: 'diamond',
}

// ── Edge visual: 3-category system (权属=蓝实线, 债务/担保=红虚线, 查封/冻结=橙点划线) ──
const EDGE_CATEGORY: Record<string, 'ownership' | 'debt' | 'seizure' | 'family' | 'control'> = {
  REL_SHAREHOLDING: 'ownership', REL_NOMINEE: 'ownership', OWNERSHIP: 'ownership',
  OWN_REGISTERED: 'ownership', OWN_BENEFICIAL: 'ownership', OWN_NOMINEE: 'ownership',
  OWN_CUSTODIAL: 'ownership', OWN_TRUST: 'ownership', OWN_JOINT: 'ownership',
  OWN_COMMON: 'ownership', OWN_LEASE: 'ownership',
  OWN_MORTGAGE: 'seizure', OWN_PLEDGE: 'seizure', OWN_SEIZED: 'seizure', OWN_FROZEN: 'seizure',
  REL_DEBTOR_OF: 'debt', REL_GUARANTOR: 'debt',
  ASSET_MORTGAGE: 'seizure', ASSET_COLLATERAL: 'seizure', ASSET_PLEDGE: 'seizure',
  ASSET_TRANSFER: 'seizure', ASSET_DERIVATIVE: 'seizure', ASSET_COMMINGLED: 'seizure',
  REL_SPOUSE: 'family', REL_PARENT_CHILD: 'family', REL_SIBLING: 'family',
  REL_CONTROLS: 'control',
}
const EDGE_CAT_STYLE: Record<string, { stroke: string; lineWidth: number; lineDash?: number[] }> = {
  ownership: { stroke: '#4B7BE5', lineWidth: 2 },
  debt:      { stroke: '#E54B4B', lineWidth: 2.5, lineDash: [8, 4] },
  seizure:   { stroke: '#FF8C00', lineWidth: 2.5, lineDash: [8, 3, 2, 3] },
  family:    { stroke: '#E91E63', lineWidth: 2 },
  control:   { stroke: '#FF5722', lineWidth: 2.5 },
}
function getEdgeStyle(e: EdgeDTO) {
  const cat = EDGE_CATEGORY[e.type]
  if (cat) {
    const base = { ...EDGE_CAT_STYLE[cat] }
    // Dynamic width: ownership by share%, debt/seizure by value
    if (cat === 'ownership' && e.sharePercentage) {
      base.lineWidth = 1.5 + Math.min(e.sharePercentage / 50, 1.5)
    }
    return base
  }
  // Fallback: verified=blue solid, unverified=gray dashed
  const verified = e.isVerified ?? false
  return verified
    ? { stroke: '#5B8FF9', lineWidth: 1.5 }
    : { stroke: '#AAB2C0', lineWidth: 1.5, lineDash: [5, 3] }
}
// Simplified edge label: type + key number only (no dates)
function buildEdgeLabel(e: EdgeDTO): string {
  const verified = e.isVerified ?? false
  let label = relLabel(e.type, e.sharePercentage)
  if (!verified) label = label ? `⚠ ${label}` : ''
  return label
}

// ── Risk level labels ──
const RISK_LABELS: Record<string, { color: string; label: string }> = {
  HIGH: { color: '#E54B4B', label: '高风险' },
  SUSPICIOUS: { color: '#FF8C00', label: '可疑' },
  NORMAL: { color: '#28A745', label: '正常' },
}

// ── Role labels ──
const ROLE_LABELS: Record<string, string> = {
  DEBTOR: '被执行人', APPLICANT: '申请执行人', GUARANTOR: '担保人',
  THIRD_PARTY: '案外人', ASSISTANT: '协助义务人', SHAREHOLDER: '股东',
  NOMINEE: '代持人',
}

// Asset-to-asset relation label fallback
const ASSET_REL_FALLBACK: Record<string, string> = {
  ASSET_TRANSFER: '流转', ASSET_COLLATERAL: '担保', ASSET_PLEDGE: '质押',
  ASSET_MORTGAGE: '抵押', ASSET_DERIVATIVE: '衍生', ASSET_COMMINGLED: '混同',
}

function relLabel(code: string, pct?: number | null): string {
  const d = dictRelations.value.find(r => r.code === code)
  const name = d?.name ?? REL_FALLBACK[code] ?? ASSET_REL_FALLBACK[code] ?? code
  return pct != null ? `${name} ${pct}%` : name
}

function isAssetType(type: string): boolean {
  return !['PERSON', 'COMPANY'].includes(type)
}

const nodeLabelMap = computed(() => {
  const m = new Map<string, string>()
  for (const n of rawNodes.value) m.set(n.id, n.label)
  return m
})

const relationRows = computed(() => {
  const subsetSet = new Set(selectedSubsetNodeIds.value)
  const kw = relationKeyword.value.trim().toLowerCase()
  const rows = rawEdges.value
    .map(e => {
      const sourceLabel = nodeLabelMap.value.get(e.source) ?? e.source
      const targetLabel = nodeLabelMap.value.get(e.target) ?? e.target
      const directed = (e.directionType ?? 'DIRECTED') !== 'UNDIRECTED'
      const rel = relLabel(e.type, e.sharePercentage)
      return {
        ...e,
        sourceLabel,
        targetLabel,
        rel,
        directed,
      }
    })
    .filter(row => {
      if (subsetOnly.value && subsetSet.size > 0 && (!subsetSet.has(row.source) || !subsetSet.has(row.target))) return false
      if (relationTypeFilter.value && row.type !== relationTypeFilter.value) return false
      if (relationDirectionFilter.value === 'DIRECTED' && !row.directed) return false
      if (relationDirectionFilter.value === 'UNDIRECTED' && row.directed) return false
      if (relationVerifiedFilter.value === 'VERIFIED' && !row.isVerified) return false
      if (relationVerifiedFilter.value === 'UNVERIFIED' && row.isVerified) return false
      if (relationSourceFilter.value && (row.dataSource || row.sourceType || '') !== relationSourceFilter.value) return false
      if (!kw) return true
      const text = `${row.sourceLabel} ${row.targetLabel} ${row.rel} ${row.type}`.toLowerCase()
      return text.includes(kw)
    })

  rows.sort((a, b) => {
    switch (relationSortKey.value) {
      case 'source_asc':
        return a.sourceLabel.localeCompare(b.sourceLabel, 'zh-Hans-CN')
      case 'target_asc':
        return a.targetLabel.localeCompare(b.targetLabel, 'zh-Hans-CN')
      case 'type_asc':
        return a.rel.localeCompare(b.rel, 'zh-Hans-CN')
      case 'verified_first':
      default:
        if (a.isVerified === b.isVerified) return a.rel.localeCompare(b.rel, 'zh-Hans-CN')
        return a.isVerified ? -1 : 1
    }
  })

  return rows
})

// ── Pagination ───────────────────────────────────────────────────
const pageSize = ref(25)
const currentPage = ref(1)
const totalPages = computed(() => Math.max(1, Math.ceil(relationRows.value.length / pageSize.value)))
const paginatedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return relationRows.value.slice(start, start + pageSize.value)
})
function setPageSize(n: number) { pageSize.value = n; currentPage.value = 1 }
function gotoPage(p: number) { currentPage.value = Math.max(1, Math.min(p, totalPages.value)) }

const relationSourceOptions = computed(() => {
  const set = new Set<string>()
  for (const e of rawEdges.value) {
    const v = (e.dataSource || e.sourceType || '').trim()
    if (v) set.add(v)
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
})

function focusNodeById(nodeId: string) {
  if (!nodeId || !g6) return
  if (prevSelId && prevSelId !== nodeId) g6?.setElementState(prevSelId, 'selected', false)
  g6?.setElementState(nodeId, 'selected', true)
  prevSelId = nodeId
  selectedNode.value = rawNodes.value.find(n => n.id === nodeId) ?? null
  ;(g6 as any)?.focusElement?.(nodeId, true)
}

async function loadNodeDetail(nodeId: string) {
  const node = rawNodes.value.find(n => n.id === nodeId) ?? null
  selectedNode.value = node
  if (!node) {
    nodeDetail.value = null
    return
  }
  loadingDetail.value = true
  nodeDetail.value = null
  try {
    nodeDetail.value = await graphApi.getNodeDetail(props.caseId, nodeId)
  } catch {
    // ignore detail failures to keep graph interaction smooth
  } finally {
    loadingDetail.value = false
  }
}

async function focusRelation(edgeId: string) {
  if (!edgeId || !g6) return
  const edge = rawEdges.value.find(e => e.id === edgeId)
  if (!edge) return
  if (selectedRelationId.value && selectedRelationId.value !== edgeId) {
    ;(g6 as any)?.setElementState?.(selectedRelationId.value, 'selected', false)
  }
  selectedRelationId.value = edgeId
  ;(g6 as any)?.setElementState?.(edgeId, 'selected', true)
  focusNodeById(edge.source)
  await loadNodeDetail(edge.source)
  ;(g6 as any)?.focusElement?.(edge.source, true)
}

// Find the debtor node ID (core anchor for radial layout)
function findDebtorId(): string | null {
  const debtor = rawNodes.value.find(n =>
    n.roleInCase === 'DEBTOR' ||
    n.tags?.includes('被执行人') || n.tags?.includes('DEBTOR')
  )
  return debtor?.id ?? null
}

/** Returns a scale factor based on current canvas size vs reference (900×560) */
function getCanvasScale() {
  if (!canvasWrap.value) return 1
  const { width, height } = canvasWrap.value.getBoundingClientRect()
  const refArea = 900 * 560
  const actualArea = (width || 900) * (height || 560)
  return Math.max(1, Math.sqrt(actualArea / refArea))
}

function getLayoutConfig() {
  const nodeCount = rawNodes.value.length
  const edgeCount = rawEdges.value.length
  if (edgeCount === 0) {
    return {
      type: 'grid',
      preventOverlap: true,
      nodeSize: 100,
      sortBy: 'id',
      cols: nodeCount <= 4 ? nodeCount : 4,
      rows: Math.ceil(nodeCount / 4),
      animation: true,
      animationDuration: 280,
    } as any
  }
  // ── Radial layout: debtor-centered (办案核心锚定) ──
  const debtorId = findDebtorId()
  if (debtorId && edgeCount > 0) {
    return {
      type: 'radial',
      focusNode: debtorId,
      unitRadius: Math.max(180, 120 + nodeCount * 12),
      linkDistance: Math.max(220, 160 + nodeCount * 4),
      preventOverlap: true,
      strictRadial: false,
      maxPreventOverlapIteration: 400,
      nodeSize: 100,
      sortBy: 'id',
      animation: true,
    } as any
  }
  // Fallback: concentric for sparse, force for dense
  const sparseGraph = edgeCount <= Math.max(1, Math.floor(nodeCount / 3))
  if (sparseGraph) {
    return {
      type: 'concentric',
      preventOverlap: true,
      minNodeSpacing: 60,
      equidistant: true,
      startAngle: -Math.PI / 2,
      clockwise: true,
      nodeSize: 100,
      maxLevelDiff: 1,
      animation: true,
      animationDuration: 360,
    } as any
  }
  return {
    type: 'force',
    linkDistance: 240,
    nodeStrength: -600,
    edgeStrength: 0.3,
    gravity: 0.08,
    preventOverlap: true,
    nodeSize: 100,
    alphaDecay: 0.04,
    alphaMin: 0.002,
  } as any
}

function shouldAutoFitView() {
  return rawEdges.value.length > 0 || rawNodes.value.length >= 8
}

function applyViewportAfterRender() {
  if (!g6) return
  const padding = isFullscreen.value ? 24 : 56
  if (shouldAutoFitView()) {
    ;(g6 as any)?.fitView?.({ padding })
    return
  }
  ;(g6 as any)?.fitCenter?.()
  ;(g6 as any)?.zoomTo?.(1)
}

// ── Build G6 data ────────────────────────────────────────────────
function buildG6Data() {
  const subsetSet = new Set(selectedSubsetNodeIds.value)
  const hasSubset = subsetOnly.value && subsetSet.size > 0
  let filteredNodes = rawNodes.value.filter(n =>
    filterAssets.value ? !isAssetType(n.type) : true
  )
  // Dimension filter: node type
  if (nodeTypeFilter.value !== 'ALL') {
    const isSubjectFilter = ['PERSON', 'COMPANY'].includes(nodeTypeFilter.value)
    if (isSubjectFilter) {
      filteredNodes = filteredNodes.filter(n => n.type === nodeTypeFilter.value || n.sourceTable !== 'subject')
    } else {
      filteredNodes = filteredNodes.filter(n => n.type === nodeTypeFilter.value || n.sourceTable === 'subject')
    }
  }
  // Quick filter chips: role-based
  if (quickFilterRole.value) {
    const qr = quickFilterRole.value
    if (qr === 'ASSET') {
      // Show only asset nodes + their connected subjects
      const assetNodeIds = new Set(filteredNodes.filter(n => isAssetType(n.type)).map(n => n.id))
      const connectedSubjectIds = new Set<string>()
      for (const e of rawEdges.value) {
        if (assetNodeIds.has(e.source)) connectedSubjectIds.add(e.target)
        if (assetNodeIds.has(e.target)) connectedSubjectIds.add(e.source)
      }
      filteredNodes = filteredNodes.filter(n => assetNodeIds.has(n.id) || connectedSubjectIds.has(n.id))
    } else {
      // Show nodes with matching role + their 1-hop neighbors
      const roleNodeIds = new Set(filteredNodes.filter(n => {
        const role = n.roleInCase || ''
        if (qr === 'DEBTOR') return role === 'DEBTOR' || n.tags?.includes('被执行人') || n.tags?.includes('DEBTOR')
        if (qr === 'APPLICANT') return role === 'APPLICANT' || n.tags?.includes('申请执行人') || n.tags?.includes('APPLICANT')
        if (qr === 'GUARANTOR') return role === 'GUARANTOR' || n.tags?.includes('担保人')
        return false
      }).map(n => n.id))
      const neighborIds = new Set<string>()
      for (const e of rawEdges.value) {
        if (roleNodeIds.has(e.source)) neighborIds.add(e.target)
        if (roleNodeIds.has(e.target)) neighborIds.add(e.source)
      }
      filteredNodes = filteredNodes.filter(n => roleNodeIds.has(n.id) || neighborIds.has(n.id))
    }
  }
  const filteredNodeIds = new Set(filteredNodes.map(n => n.id))

  const nodes = filteredNodes.map(n => {
    const role = n.roleInCase || ''
    const isDebtor = role === 'DEBTOR' || n.tags?.includes('被执行人') || n.tags?.includes('DEBTOR')
    const isApplicant = role === 'APPLICANT' || n.tags?.includes('申请执行人') || n.tags?.includes('APPLICANT')
    const isGuarantor = role === 'GUARANTOR' || n.tags?.includes('担保人')
    const riskLevel = (n as any).riskLevel || 'NORMAL'
    const isFrozen = n.execStatus === 'FROZEN' || n.execStatus === 'SEIZED'
    // ── Color: role > risk > type ──
    const col = isDebtor ? ROLE_PALETTE.DEBTOR
      : isApplicant ? ROLE_PALETTE.APPLICANT
      : (isGuarantor && ROLE_PALETTE[role]) ? ROLE_PALETTE[role]
      : riskLevel === 'HIGH' ? { fill: '#FF4D4F', stroke: '#CF1322' }
      : riskLevel === 'SUSPICIOUS' ? { fill: '#FF8C00', stroke: '#D46B08' }
      : (NODE_PALETTE[n.type] ?? { fill: '#6C757D', stroke: '#49525B' })
    const palette = col ?? DEFAULT_NODE_PALETTE
    const depth = depthMap.get(n.id) ?? 0
    const noEdgeScene = rawEdges.value.length === 0
    // ── Size: role-based base + value-based scaling ──
    const val = Number(n.estimatedValue) || 0
    const valueBonus = val > 0 ? Math.min(Math.log10(val / 10000) * 4, 14) : 0
    const baseSize = noEdgeScene ? 22 : (
      isDebtor ? 52 : isApplicant ? 44 :
      isGuarantor ? 32 :
      riskLevel === 'HIGH' ? 38 : riskLevel === 'SUSPICIOUS' ? 36 :
      n.sourceTable === 'subject' ? 34 : (26 + Math.max(0, valueBonus))
    )
    const size = baseSize
    const src = (n as any).sourceTable as string | null
    const isClue = src === 'clue'
    const isLedger = src === 'ledger'
    const borderDash = isClue ? [4, 3] : undefined
    const badgeText = isLedger ? '台' : isClue ? '索' : ''
    // ── Shape: role override > type ──
    const nodeShape = (role && ROLE_SHAPE_MAP[role]) || NODE_SHAPE_MAP[n.type] || 'circle'
    // ── Label: name only on canvas (value in tooltip) ──
    const labelBase = badgeText ? `[${badgeText}] ${n.label}` : n.label
    return {
      id: n.id,
      data: n,
      style: {
        type: nodeShape,
        size,
        fill: palette.fill,
        stroke: isFrozen ? '#FF8C00' : palette.stroke,
        lineWidth: isDebtor ? 3.5 : isFrozen ? 3 : riskLevel === 'HIGH' ? 3 : isLedger ? 2.5 : 2,
        lineDash: borderDash,
        opacity: depth >= 3 ? 0.55 : depth >= 2 ? 0.75 : 1,
        cursor: 'pointer',
        labelText: labelBase,
        labelFill: isDebtor ? '#A61D24' : depth >= 2 ? '#8896a8' : '#111C2D',
        labelFontSize: isDebtor ? 14 : isApplicant ? 12 : n.sourceTable === 'subject' ? 11 : 10,
        labelFontWeight: isDebtor ? '700' : isApplicant ? '600' : '500',
        labelPlacement: 'bottom' as const,
        labelPadding: [2, 0, 0, 0] as [number, number, number, number],
        labelMaxWidth: 160,
        labelWordWrap: true,
        labelWordWrapWidth: 140,
        // ── Halo: debtor, applicant, high-risk, frozen ──
        ...(isDebtor ? { haloFill: '#E54B4B', haloOpacity: 0.18, haloLineWidth: 20 }
          : isApplicant ? { haloFill: '#1890FF', haloOpacity: 0.12, haloLineWidth: 14 }
          : isFrozen ? { haloFill: '#FF8C00', haloOpacity: 0.16, haloLineWidth: 14 }
          : riskLevel === 'HIGH' ? { haloFill: '#FF4D4F', haloOpacity: 0.12, haloLineWidth: 12 }
          : {}),
      },
    }
  })

  const edges = rawEdges.value
    .filter(e => {
      if (!filteredNodeIds.has(e.source) || !filteredNodeIds.has(e.target)) return false
      if (hasSubset && (!subsetSet.has(e.source) || !subsetSet.has(e.target))) return false
      if (filterVerified.value && !e.isVerified) return false
      // Dimension filter: edge type
      if (edgeTypeFilter.value !== 'ALL' && e.type !== edgeTypeFilter.value) return false
      // Timeline filter: if happenedAt exists, check range
      if (timelineFrom.value && e.happenedAt && e.happenedAt < timelineFrom.value) return false
      if (timelineTo.value && e.happenedAt && e.happenedAt > timelineTo.value) return false
      return true
    })
    .map(e => {
      const directed = (e.directionType ?? 'DIRECTED') !== 'UNDIRECTED'
      // ── 3-category edge styling ──
      const typeStyle = getEdgeStyle(e)
      const label = buildEdgeLabel(e)
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        data: e,
        style: {
          stroke: typeStyle.stroke,
          lineWidth: typeStyle.lineWidth,
          lineDash: typeStyle.lineDash,
          endArrow: directed,
          endArrowFill: typeStyle.stroke,
          endArrowSize: 8,
          cursor: 'pointer',
          labelText: label,
          labelFontSize: 10,
          labelFill: '#4F6382',
          labelAutoRotate: true,
          labelBackground: true,
          labelBackgroundFill: 'rgba(255,255,255,0.96)',
          labelBackgroundRadius: 3,
          labelBackgroundPadding: [2, 6, 2, 6] as [number, number, number, number],
        },
      }
    })

  // ── Handle parallel edges: spread overlapping edges with quadratic curves ──
  const pairCount = new Map<string, number>()
  const pairIndex = new Map<string, number>()
  for (const edge of edges) {
    const key = [edge.source, edge.target].sort().join('|||')
    pairCount.set(key, (pairCount.get(key) || 0) + 1)
  }
  for (const edge of edges) {
    const key = [edge.source, edge.target].sort().join('|||')
    const total = pairCount.get(key) || 1
    if (total > 1) {
      const idx = pairIndex.get(key) || 0
      pairIndex.set(key, idx + 1)
      const offset = (idx - (total - 1) / 2) * 35
      ;(edge.style as any).type = 'quadratic'
      ;(edge.style as any).curveOffset = offset
    }
  }

  return { nodes, edges }
}

// ── Graph init ───────────────────────────────────────────────────
async function mountGraph() {
  if (!canvasWrap.value) return
  g6?.destroy()
  g6 = null
  const { width, height } = canvasWrap.value.getBoundingClientRect()
  g6 = new Graph({
    container: canvasWrap.value,
    width: width || 900,
    height: height || 560,
    autoFit: false,
    zoomRange: [0.15, 3],
    data: buildG6Data(),
    node: {
      type: (d: any) => d?.style?.type || 'circle',
      state: {
        selected: {
          haloFill: '#0072EF',
          haloOpacity: 0.18,
          haloLineWidth: 16,
          stroke: '#0072EF',
          lineWidth: 3.5,
        },
        active: {
          haloFill: '#0072EF',
          haloOpacity: 0.12,
          haloLineWidth: 12,
        },
        inactive: {
          opacity: 0.42,
        },
      },
    },
    edge: {
      type: (d: any) => d?.style?.type || 'line',
      state: {
        selected: {
          stroke: '#0072EF',
          lineWidth: 3,
        },
        active: {
          lineWidth: 3,
        },
        inactive: {
          opacity: 0.28,
        },
      },
    },
    layout: getLayoutByMode(),
    behaviors: [
      { type: 'drag-canvas', enableOptimize: true },
      'zoom-canvas',
      // Keep hover highlight but do not globally dim all non-neighbor edges.
      { type: 'hover-activate', degree: 1, state: 'active' },
    ],
    plugins: [
      { type: 'minimap', size: [160, 100], padding: 8 },
      {
        type: 'tooltip',
        getContent(_e: any, items: any) {
          if (!items) return ''
          const item = Array.isArray(items) ? items[0] : items
          const d: any = item?.data
          if (!d) return ''
          // ── Rich judicial tooltip ──
          const lines: string[] = []
          // Header
          const typeLbl = NODE_TYPE_LABEL[d.type] || d.type || ''
          lines.push(`<div style="font-weight:700;font-size:14px;margin-bottom:4px">${d.label ?? ''}</div>`)
          if (typeLbl) lines.push(`<div style="color:#8896a8;font-size:11px;margin-bottom:4px">${typeLbl}</div>`)
          // Role in case
          if (d.roleInCase) {
            const roleLbl = ROLE_LABELS[d.roleInCase] || d.roleInCase
            lines.push(`<div>📋 案件角色: <b>${roleLbl}</b></div>`)
          }
          // Risk level
          if (d.riskLevel && d.riskLevel !== 'NORMAL') {
            const risk = RISK_LABELS[d.riskLevel] || { color: '#888', label: d.riskLevel }
            lines.push(`<div>⚠️ 风险等级: <span style="color:${risk.color};font-weight:600">${risk.label}</span></div>`)
          }
          // ID info
          if (d.idNo) lines.push(`<div>🪪 证件: ${d.idNo}</div>`)
          // Subject kind
          if (d.subjectKind === 'NATURAL_PERSON') lines.push(`<div>👤 自然人</div>`)
          else if (d.subjectKind === 'LEGAL_PERSON') lines.push(`<div>🏢 法人</div>`)
          // Asset info
          if (d.estimatedValue && Number(d.estimatedValue) > 0) {
            const v = Number(d.estimatedValue)
            const formatted = v >= 10000 ? `¥${(v / 10000).toFixed(2)}万` : `¥${v.toLocaleString()}`
            lines.push(`<div>💰 估值: <b style="color:#E54B4B">${formatted}</b></div>`)
          }
          if (d.execStatus) {
            const execLabels: Record<string, string> = { PENDING: '待处置', FROZEN: '🧊 已冻结', AUCTION: '🔨 拍卖中', DISPOSED: '✅ 已处置', SEIZED: '🔒 已查封' }
            lines.push(`<div>📌 执行状态: ${execLabels[d.execStatus] || d.execStatus}</div>`)
          }
          if (d.propertyDescription) lines.push(`<div style="color:#666;font-size:11px;margin-top:2px">📝 ${d.propertyDescription}</div>`)
          if (d.dataSource) lines.push(`<div style="color:#999;font-size:10px">来源: ${d.dataSource}</div>`)
          // Tags
          if (d.tags?.filter(Boolean).length) {
            lines.push(`<div style="margin-top:3px">${d.tags.filter(Boolean).map((t: string) => `<span style="display:inline-block;background:#f0f5ff;border:1px solid #d6e4ff;border-radius:3px;padding:0 4px;margin-right:4px;font-size:10px">${t}</span>`).join('')}</div>`)
          }
          if (d.summary && !d.propertyDescription) lines.push(`<div style="color:#8896a8;font-size:11px">${d.summary}</div>`)
          return `<div style="line-height:1.8;font-size:12px;padding:6px 4px;max-width:320px">${lines.join('')}</div>`
        },
      },
    ] as any[],
    animation: { duration: 250 },
  } as any)

  g6.on('node:click', async (e: any) => {
    const id: string = e.itemId ?? e.target?.id ?? e.targetId ?? ''
    if (!id) return
    selectedRelationId.value = ''
    focusNodeById(id)
    prevSelId = id
    applyClickFocus(id)
    await loadNodeDetail(id)
  })

  g6.on('node:dblclick', async (e: any) => {
    const id: string = e.itemId ?? e.target?.id ?? e.targetId ?? ''
    if (id) await expandNode(id)
  })

  g6.on('canvas:click', () => {
    clearClickFocus()
    if (prevSelId) { g6?.setElementState(prevSelId, 'selected', false); prevSelId = '' }
    if (selectedRelationId.value) {
      ;(g6 as any)?.setElementState?.(selectedRelationId.value, 'selected', false)
    }
    selectedNode.value = null
    selectedRelationId.value = ''
    nodeDetail.value = null
  })

  g6.on('edge:click', async (e: any) => {
    const edgeId: string = e.itemId ?? e.target?.id ?? e.targetId ?? ''
    if (!edgeId) return
    await focusRelation(edgeId)
  })

  g6.on('selectionchange', async (e: any) => {
    const selected = e?.selected ?? e?.data?.selected ?? []
    const nodeIds = selected
      .filter((it: any) => (it?.type ?? it?.itemType) === 'node')
      .map((it: any) => it?.id ?? it?.itemId)
      .filter(Boolean)
    selectedSubsetNodeIds.value = Array.from(new Set(nodeIds))
    if (selectedSubsetNodeIds.value.length >= 2) {
      subsetOnly.value = true
      await refreshGraph()
    }
  })

  try {
    await (g6 as any).render()
  } catch (e) {
    console.warn('[GraphTabView] G6 initial render warning:', e)
  }
  applyViewportAfterRender()
}

async function refreshGraph() {
  if (!g6) return
  try {
    ;(g6 as any)?.setOptions?.({ layout: getLayoutByMode() })
    if (typeof (g6 as any)?.changeData === 'function') {
      await (g6 as any).changeData(buildG6Data())
    } else {
      ;(g6 as any)?.setData?.(buildG6Data())
      await (g6 as any)?.render?.()
    }
  } catch (e) {
    console.warn('[GraphTabView] G6 render warning:', e)
  }
  if (selectedRelationId.value) {
    ;(g6 as any)?.setElementState?.(selectedRelationId.value, 'selected', true)
  }
  applyViewportAfterRender()
}

// ── Data loading ─────────────────────────────────────────────────
async function loadGraph() {
  loading.value = true
  errorMsg.value = ''
  try {
    const data = await graphApi.getGraph(props.caseId)
    rawNodes.value = data.nodes ?? []
    rawEdges.value = data.edges ?? []
    depthMap.clear()
    for (const n of rawNodes.value) depthMap.set(n.id, 0)
  } catch (e: any) {
    errorMsg.value = e.message ?? '加载图谱失败'
  } finally { loading.value = false }
}

async function loadDicts() {
  try {
    const d = await graphApi.getDicts(props.caseId)
    dictRelations.value = d?.subjectRelations ?? []
  } catch { /* optional */ }
}

// ── Penetration expand ───────────────────────────────────────────
async function expandNode(nodeId: string) {
  const depth = depthMap.get(nodeId) ?? 0
  if (depth >= 4) { toast('已达最大穿透深度（4层）'); return }
  try {
    const delta = await graphApi.expandGraph(props.caseId, { nodeId, depth: 1 })
    let added = 0
    for (const n of delta.deltaNodes ?? []) {
      if (!rawNodes.value.find(x => x.id === n.id)) {
        rawNodes.value.push(n); depthMap.set(n.id, depth + 1); added++
      }
    }
    for (const e of delta.deltaEdges ?? []) {
      if (!rawEdges.value.find(x => x.id === e.id)) rawEdges.value.push(e)
    }
    await refreshGraph()
    if (added === 0) toast('无更多关联主体')
  } catch (e: any) { toast('穿透展开失败：' + e.message) }
}

// ── Expand all nodes (batch penetration) ─────────────────────────
async function expandAll() {
  const subjectNodes = rawNodes.value.filter(n => n.sourceTable === 'subject')
  let totalAdded = 0
  for (const n of subjectNodes) {
    const depth = depthMap.get(n.id) ?? 0
    if (depth >= 2) continue
    try {
      const delta = await graphApi.expandGraph(props.caseId, { nodeId: n.id, depth: 1 })
      for (const nn of delta.deltaNodes ?? []) {
        if (!rawNodes.value.find(x => x.id === nn.id)) {
          rawNodes.value.push(nn); depthMap.set(nn.id, depth + 1); totalAdded++
        }
      }
      for (const e of delta.deltaEdges ?? []) {
        if (!rawEdges.value.find(x => x.id === e.id)) rawEdges.value.push(e)
      }
    } catch { /* continue on error */ }
  }
  await refreshGraph()
  toast(totalAdded > 0 ? `展开完成，新增 ${totalAdded} 个节点` : '无更多关联节点')
}

// ── Toolbar actions ──────────────────────────────────────────────
function zoomIn()  { (g6 as any)?.zoomBy(1.25) }
function zoomOut() { (g6 as any)?.zoomBy(0.8) }
function fitView() {
  if (!g6) return
  const padding = isFullscreen.value ? 24 : 56
  ;(g6 as any).fitView({ padding })
}
function resetView() {
  if (!g6) return
  const padding = isFullscreen.value ? 24 : 56
  ;(g6 as any).zoomTo?.(1)
  ;(g6 as any).fitView?.({ padding })
}

function toggleFullscreen() {
  const entering = !isFullscreen.value
  if (entering) {
    _savedRelPanel = showRelationPanel.value
  } else {
    showRelationPanel.value = _savedRelPanel
  }
  isFullscreen.value = entering
  // Rebuild graph so layout recalculates with new canvas dimensions
  nextTick(() => {
    requestAnimationFrame(() => {
      mountGraph()
      // Delayed fitView to catch post-animation layout positions
      setTimeout(() => {
        if (g6) {
          const padding = isFullscreen.value ? 24 : 56
          ;(g6 as any)?.fitView?.({ padding })
        }
      }, 500)
    })
  })
}
async function applyFilters() { await refreshGraph() }

// Re-mount graph when relation panel toggles so canvas picks up new container size
// (G6 v5.1.0 setSize has a bug that only partially updates internal canvases)
watch(showRelationPanel, () => {
  setTimeout(() => {
    mountGraph()
  }, 280)
})

// ── Layout switching ─────────────────────────────────────────────
const layoutMode = ref<'auto' | 'radial' | 'force' | 'concentric' | 'grid'>('auto')

function getLayoutByMode() {
  if (layoutMode.value === 'auto') return getLayoutConfig()
  if (layoutMode.value === 'radial') {
    const debtorId = findDebtorId()
    const nc = rawNodes.value.length
    return {
      type: 'radial',
      focusNode: debtorId || undefined,
      unitRadius: Math.max(180, 120 + nc * 12),
      linkDistance: Math.max(220, 160 + nc * 4),
      preventOverlap: true,
      strictRadial: false,
      maxPreventOverlapIteration: 400,
      nodeSize: 100,
      animation: true,
    } as any
  }
  if (layoutMode.value === 'grid') {
    const n = rawNodes.value.length
    return { type: 'grid', preventOverlap: true, nodeSize: 100, cols: n <= 4 ? n : 4, rows: Math.ceil(n / 4), animation: true, animationDuration: 280 } as any
  }
  if (layoutMode.value === 'concentric') {
    return { type: 'concentric', preventOverlap: true, minNodeSpacing: 60, equidistant: true, nodeSize: 100, animation: true, animationDuration: 360 } as any
  }
  return { type: 'force', linkDistance: 240, nodeStrength: -600, edgeStrength: 0.3, gravity: 0.08, preventOverlap: true, nodeSize: 100, maxIteration: 300, animation: true } as any
}

async function switchLayout() {
  if (!g6) return
  await mountGraph()
}

// ── Node search ──────────────────────────────────────────────────
const nodeSearchQuery = ref('')
const nodeSearchResults = computed(() => {
  const q = nodeSearchQuery.value.trim().toLowerCase()
  if (!q) return [] as NodeDTO[]
  return rawNodes.value.filter(n => n.label?.toLowerCase().includes(q)).slice(0, 8)
})
const showNodeSearchDropdown = computed(() => nodeSearchQuery.value.trim().length > 0 && nodeSearchResults.value.length > 0)

function selectSearchNode(node: NodeDTO) {
  nodeSearchQuery.value = ''
  selectedNode.value = node
  focusNodeById(node.id)
  prevSelId = node.id
  applyClickFocus(node.id)
  loadNodeDetail(node.id)
}

// ── Click-focus: deep neighbor highlighting ──────────────────────
function getNeighborIds(nodeId: string): { nodeIds: Set<string>; edgeIds: Set<string> } {
  const nodeIds = new Set<string>([nodeId])
  const edgeIds = new Set<string>()
  for (const e of rawEdges.value) {
    if (e.source === nodeId || e.target === nodeId) {
      edgeIds.add(e.id)
      nodeIds.add(e.source)
      nodeIds.add(e.target)
    }
  }
  return { nodeIds, edgeIds }
}

function applyClickFocus(nodeId: string) {
  if (!g6) return
  clearClickFocus()
  const { nodeIds, edgeIds } = getNeighborIds(nodeId)
  const allNodeIds = rawNodes.value.map(n => n.id)
  const allEdgeIds = rawEdges.value.map(e => e.id)
  // Dim non-neighbor nodes
  for (const nid of allNodeIds) {
    if (!nodeIds.has(nid)) {
      try { g6.setElementState(nid, 'inactive', true) } catch {}
      focusHighlightIds.add(nid)
    }
  }
  // Dim non-neighbor edges
  for (const eid of allEdgeIds) {
    if (!edgeIds.has(eid)) {
      try { (g6 as any).setElementState(eid, 'inactive', true) } catch {}
      focusHighlightIds.add(eid)
    }
  }
  // Highlight neighbor edges
  for (const eid of edgeIds) {
    try { (g6 as any).setElementState(eid, 'active', true) } catch {}
    focusHighlightIds.add(eid)
  }
}

function clearClickFocus() {
  if (!g6 || focusHighlightIds.size === 0) return
  for (const id of focusHighlightIds) {
    try {
      g6.setElementState(id, 'inactive', false)
      ;(g6 as any).setElementState(id, 'active', false)
    } catch {}
  }
  focusHighlightIds.clear()
}

// ── Quick filter: role/type chip buttons ──────────────────────────
function toggleQuickFilter(role: string) {
  if (quickFilterRole.value === role) {
    quickFilterRole.value = ''
  } else {
    quickFilterRole.value = role
  }
  applyFilters()
}

// ── Export PNG ───────────────────────────────────────────────────
async function exportPNG() {
  if (!canvasWrap.value) return
  try {
    // G6 v5 toDataURL has rendering bugs (black background, wrong line widths).
    // Instead, composite all <canvas> layers from the DOM directly.
    const sourceCanvases = canvasWrap.value.querySelectorAll('canvas')
    if (!sourceCanvases.length) { toast('导出失败：画布未就绪'); return }

    // Use the container size as the export size
    const { width: cw, height: ch } = canvasWrap.value.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    const exportW = Math.round(cw * dpr)
    const exportH = Math.round(ch * dpr)

    const offscreen = document.createElement('canvas')
    offscreen.width = exportW
    offscreen.height = exportH
    const ctx = offscreen.getContext('2d')!
    // Fill with the same light background as the page
    ctx.fillStyle = '#f8f9fb'
    ctx.fillRect(0, 0, exportW, exportH)

    // Composite each G6 layer canvas (background, main, label, transient)
    // Skip the minimap canvas (last one, much smaller)
    sourceCanvases.forEach((c) => {
      if (c.width < exportW * 0.3 && c.height < exportH * 0.3) return // skip minimap
      try { ctx.drawImage(c, 0, 0, exportW, exportH) } catch { /* cross-origin, skip */ }
    })

    const dataUrl = offscreen.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = `graph-${props.caseId}.png`
    a.click()
    toast('图谱已导出')
  } catch {
    toast('导出失败，请重试')
  }
}

async function clearSubsetFilter() {
  selectedSubsetNodeIds.value = []
  subsetOnly.value = false
  await refreshGraph()
}

// ── Add Edge dialog ──────────────────────────────────────────────
const edgeForm = ref({
  sourceId: '',
  targetId: '',
  relationType: 'REL_CONTROLS',
  sharePercentage: null as number | null,
  dataSource: '',
  strength: 'E1',
  isVerified: false,
  notes: '',
  happenedAt: '',
  legalBasis: '',
  documentRef: '',
})

const showSharePct = computed(() => edgeForm.value.relationType === 'REL_SHAREHOLDING')
const subjectNodes = computed(() => rawNodes.value.filter(n => !isAssetType(n.type)))
const assetNodes = computed(() => rawNodes.value.filter(n => isAssetType(n.type)))
const availableRelTypes = computed<RelationTypeDictEntry[]>(() => {
  if (dictRelations.value.length) return dictRelations.value
  return Object.entries(REL_FALLBACK)
    .filter(([code]) => code.startsWith('REL_'))
    .map(([code, name]) => ({
      code,
      name,
      directionType: (UNDIRECTED_TYPES.has(code) ? 'UNDIRECTED' : 'DIRECTED') as 'DIRECTED' | 'UNDIRECTED',
      sharePercentageRequired: code === 'REL_SHAREHOLDING',
    }))
})

function onRelTypeChange() {
  if (!showSharePct.value) edgeForm.value.sharePercentage = null
}

async function submitEdge() {
  if (!edgeForm.value.sourceId || !edgeForm.value.targetId) { toast('请选择起点和终点'); return }
  if (edgeForm.value.sourceId === edgeForm.value.targetId) { toast('起点和终点不能相同'); return }
  if (edgeForm.value.relationType === 'REL_SHAREHOLDING' && !edgeForm.value.sharePercentage) { toast('股权持有关系须填写持股比例'); return }
  try {
    const dirType = UNDIRECTED_TYPES.has(edgeForm.value.relationType) ? 'UNDIRECTED' : 'DIRECTED'
    const edge = await graphApi.addEdge(props.caseId, {
      sourceId: edgeForm.value.sourceId,
      targetId: edgeForm.value.targetId,
      relationType: edgeForm.value.relationType,
      sharePercentage: edgeForm.value.sharePercentage,
      dataSource: edgeForm.value.dataSource || null,
      strength: edgeForm.value.strength,
      isVerified: edgeForm.value.isVerified,
      directionType: dirType,
    })
    rawEdges.value.push({
      id: (edge as any)?.id ?? `REL-${Date.now()}`,
      type: edgeForm.value.relationType,
      source: (edge as any)?.source ?? edgeForm.value.sourceId,
      target: (edge as any)?.target ?? edgeForm.value.targetId,
      strength: edgeForm.value.strength,
      score: null,
      sourceType: 'MANUAL',
      attrs: null,
      sharePercentage: edgeForm.value.sharePercentage,
      directionType: dirType,
      isVerified: edgeForm.value.isVerified,
      dataSource: edgeForm.value.dataSource || null,
      updatedAt: null,
      updatedBy: null,
      verifiedBy: null,
      verifiedAt: null,
      notes: edgeForm.value.notes || null,
      happenedAt: edgeForm.value.happenedAt || null,
      legalBasis: edgeForm.value.legalBasis || null,
      documentRef: edgeForm.value.documentRef || null,
      rightsType: null,
      transferPrice: null,
      transferCurrency: null,
      expiryAt: null,
    })
    showAddEdge.value = false
    toast('关系已添加')
    edgeForm.value = { sourceId: '', targetId: '', relationType: 'REL_CONTROLS', sharePercentage: null, dataSource: '', strength: 'E1', isVerified: false, notes: '', happenedAt: '', legalBasis: '', documentRef: '' }
    await refreshGraph()
  } catch (e: any) {
    toast('添加失败：' + ((e as any).response?.data?.message ?? e.message))
  }
}

// ── Asset edge submit ────────────────────────────────────────────
async function submitAssetEdge() {
  const f = assetEdgeForm.value
  if (!f.sourceAssetId || !f.targetAssetId) { toast('请选择起点和终点资产'); return }
  if (f.sourceAssetId === f.targetAssetId) { toast('起点和终点不能相同'); return }
  try {
    const result = await graphApi.addAssetEdge(props.caseId, {
      sourceAssetId: f.sourceAssetId,
      targetAssetId: f.targetAssetId,
      relationType: f.relationType,
      rightsType: f.rightsType || null,
      happenedAt: f.happenedAt || null,
      expiryAt: f.expiryAt || null,
      documentRef: f.documentRef || null,
      legalBasis: f.legalBasis || null,
      transferPrice: f.transferPrice,
      transferCurrency: f.transferCurrency || 'CNY',
      notes: f.notes || null,
    })
    rawEdges.value.push({
      id: (result as any)?.data?.id ?? `AR-${Date.now()}`,
      type: f.relationType,
      source: f.sourceAssetId,
      target: f.targetAssetId,
      strength: 'E1', score: null,
      sourceType: 'ASSET_RELATION', attrs: null,
      sharePercentage: null,
      directionType: 'DIRECTED',
      isVerified: false,
      dataSource: null,
      updatedAt: null, updatedBy: null,
      verifiedBy: null, verifiedAt: null,
      notes: f.notes || null,
      happenedAt: f.happenedAt || null,
      legalBasis: f.legalBasis || null,
      documentRef: f.documentRef || null,
      rightsType: f.rightsType || null,
      transferPrice: f.transferPrice != null ? String(f.transferPrice) : null,
      transferCurrency: f.transferCurrency || 'CNY',
      expiryAt: f.expiryAt || null,
    })
    showAddAssetEdge.value = false
    toast('资产关联已添加')
    assetEdgeForm.value = { sourceAssetId: '', targetAssetId: '', relationType: 'ASSET_TRANSFER', rightsType: '', happenedAt: '', expiryAt: '', documentRef: '', legalBasis: '', transferPrice: null, transferCurrency: 'CNY', notes: '' }
    await refreshGraph()
  } catch (e: any) {
    toast('添加失败：' + (e?.response?.data?.message ?? e.message))
  }
}

// ── Detail panel ─────────────────────────────────────────────────
const DETAIL_EDGE_LIMIT = 5
const showAllDetailEdges = ref(false)
const connectedEdgesAll = computed(() => {
  if (!selectedNode.value) return []
  const sid = selectedNode.value.id
  return rawEdges.value
    .filter(e => e.source === sid || e.target === sid)
    .map(e => ({
      ...e,
      direction: e.source === sid ? 'out' : 'in',
      otherNode: rawNodes.value.find(n => n.id === (e.source === sid ? e.target : e.source)),
    }))
})
const connectedEdges = computed(() => {
  if (showAllDetailEdges.value) return connectedEdgesAll.value
  return connectedEdgesAll.value.slice(0, DETAIL_EDGE_LIMIT)
})
const hasMoreDetailEdges = computed(() => connectedEdgesAll.value.length > DETAIL_EDGE_LIMIT)

// ── Toast ────────────────────────────────────────────────────────
let toastTimer = 0
function toast(msg: string) {
  toastMsg.value = msg
  toastVisible.value = true
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { toastVisible.value = false }, 2600)
}

// ── Batch selection ──────────────────────────────────────────────
const selectedEdgeIds = ref<Set<string>>(new Set())
const selectAllEdges = computed({
  get: () => paginatedRows.value.length > 0 && paginatedRows.value.every(r => selectedEdgeIds.value.has(r.id)),
  set: (v: boolean) => {
    if (v) { for (const r of paginatedRows.value) selectedEdgeIds.value.add(r.id) }
    else { for (const r of paginatedRows.value) selectedEdgeIds.value.delete(r.id) }
  },
})
function toggleEdgeSelection(id: string) {
  if (selectedEdgeIds.value.has(id)) selectedEdgeIds.value.delete(id)
  else selectedEdgeIds.value.add(id)
}
const batchCount = computed(() => selectedEdgeIds.value.size)

async function handleBatchVerify(isVerified: boolean) {
  const ids = Array.from(selectedEdgeIds.value)
  if (!ids.length) return
  try {
    await graphApi.batchVerifyEdges(props.caseId, { edgeIds: ids, isVerified })
    for (const e of rawEdges.value) {
      if (ids.includes(e.id)) e.isVerified = isVerified
    }
    selectedEdgeIds.value.clear()
    await refreshGraph()
    toast(`已${isVerified ? '核实' : '取消核实'} ${ids.length} 条关系`)
  } catch (e: any) { toast('批量核实失败：' + (e?.response?.data?.message ?? e.message)) }
}

async function handleBatchDelete() {
  const ids = Array.from(selectedEdgeIds.value)
  if (!ids.length) return
  if (!window.confirm(`确定删除选中的 ${ids.length} 条关系？此操作不可撤销。`)) return
  try {
    await graphApi.batchDeleteEdges(props.caseId, { edgeIds: ids })
    rawEdges.value = rawEdges.value.filter(e => !ids.includes(e.id))
    selectedEdgeIds.value.clear()
    await refreshGraph()
    toast(`已删除 ${ids.length} 条关系`)
  } catch (e: any) { toast('批量删除失败：' + (e?.response?.data?.message ?? e.message)) }
}

// ── Edit Edge dialog ─────────────────────────────────────────────
const showEditEdge = ref(false)
const editingEdgeId = ref('')
const editForm = ref({
  sourceId: '',
  targetId: '',
  relationType: '',
  strengthCode: 'E1',
  sharePercentage: null as number | null,
  directionType: 'DIRECTED',
  isVerified: false,
  dataSource: '',
  notes: '',
  happenedAt: '',
  legalBasis: '',
  documentRef: '',
})

function openEditEdge(row: EdgeDTO & { sourceLabel: string; targetLabel: string }) {
  editingEdgeId.value = row.id
  editForm.value = {
    sourceId: row.source,
    targetId: row.target,
    relationType: row.type,
    strengthCode: row.strength || 'E1',
    sharePercentage: row.sharePercentage,
    directionType: row.directionType || 'DIRECTED',
    isVerified: row.isVerified ?? false,
    dataSource: row.dataSource || '',
    notes: (row as any).notes || '',
    happenedAt: row.happenedAt || '',
    legalBasis: row.legalBasis || '',
    documentRef: row.documentRef || '',
  }
  showEditEdge.value = true
}

const editShowSharePct = computed(() => editForm.value.relationType === 'REL_SHAREHOLDING')

async function submitEditEdge() {
  if (!editingEdgeId.value) return
  if (!editForm.value.sourceId || !editForm.value.targetId) { toast('请选择起点和终点'); return }
  if (editForm.value.sourceId === editForm.value.targetId) { toast('起点和终点不能相同'); return }
  if (editForm.value.relationType === 'REL_SHAREHOLDING' && !editForm.value.sharePercentage) { toast('股权持有关系须填写持股比例'); return }
  const body: PatchEdgeRequest = {}
  const orig = rawEdges.value.find(e => e.id === editingEdgeId.value)
  if (!orig) return
  if (editForm.value.sourceId !== orig.source) body.sourceId = editForm.value.sourceId
  if (editForm.value.targetId !== orig.target) body.targetId = editForm.value.targetId
  if (editForm.value.relationType !== orig.type) body.relationType = editForm.value.relationType
  if (editForm.value.strengthCode !== (orig.strength || 'E1')) body.strengthCode = editForm.value.strengthCode
  if (editForm.value.sharePercentage !== orig.sharePercentage) body.sharePercentage = editForm.value.sharePercentage || null
  if (editForm.value.directionType !== (orig.directionType || 'DIRECTED')) body.directionType = editForm.value.directionType
  if (editForm.value.isVerified !== (orig.isVerified ?? false)) body.isVerified = editForm.value.isVerified
  if (editForm.value.dataSource !== (orig.dataSource || '')) body.dataSource = editForm.value.dataSource || null
  if (editForm.value.notes !== ((orig as any).notes || '')) body.notes = editForm.value.notes || null
  if (editForm.value.happenedAt !== (orig.happenedAt || '')) body.happenedAt = editForm.value.happenedAt || null
  if (editForm.value.legalBasis !== (orig.legalBasis || '')) body.legalBasis = editForm.value.legalBasis || null
  if (editForm.value.documentRef !== (orig.documentRef || '')) body.documentRef = editForm.value.documentRef || null
  if (!Object.keys(body).length) { showEditEdge.value = false; toast('无变更'); return }
  try {
    const updated = await graphApi.patchEdge(props.caseId, editingEdgeId.value, body)
    // merge updated fields back into rawEdges
    const idx = rawEdges.value.findIndex(e => e.id === editingEdgeId.value)
    if (idx >= 0) {
      const currentEdge = rawEdges.value[idx]
      if (!currentEdge) {
        showEditEdge.value = false
        return
      }
      const merged: EdgeDTO = { ...currentEdge }
      const updatedEdge = updated as EdgeDTO & {
        source_subject_id?: string
        target_subject_id?: string
        relation_type?: string
        strength_code?: string
        share_percentage?: number | null
        direction_type?: string
        is_verified?: boolean
        data_source?: string | null
        notes?: string | null
      }
      if (updated.source) merged.source = updatedEdge.source_subject_id ?? updated.source ?? merged.source
      if (updated.target) merged.target = updatedEdge.target_subject_id ?? updated.target ?? merged.target
      merged.type = updatedEdge.relation_type ?? merged.type
      merged.strength = updatedEdge.strength_code ?? merged.strength
      merged.sharePercentage = updatedEdge.share_percentage ?? merged.sharePercentage
      merged.directionType = updatedEdge.direction_type ?? merged.directionType
      merged.isVerified = updatedEdge.is_verified ?? merged.isVerified
      merged.dataSource = updatedEdge.data_source ?? merged.dataSource
      merged.notes = updatedEdge.notes ?? merged.notes
      rawEdges.value[idx] = merged
    }
    showEditEdge.value = false
    toast('关系已更新')
    await refreshGraph()
  } catch (e: any) {
    toast('编辑失败：' + (e?.response?.data?.message ?? e.message))
  }
}

async function handleDeleteSingle(edgeId: string) {
  if (!window.confirm('确定删除此关系？')) return
  try {
    await graphApi.deleteEdge(props.caseId, edgeId)
    rawEdges.value = rawEdges.value.filter(e => e.id !== edgeId)
    selectedEdgeIds.value.delete(edgeId)
    await refreshGraph()
    toast('关系已删除')
  } catch (e: any) { toast('删除失败：' + (e?.response?.data?.message ?? e.message)) }
}

// ── Resize observer ──────────────────────────────────────────────
let ro: ResizeObserver | null = null
let resizeRebuildTimer: ReturnType<typeof setTimeout> | null = null
let lastObservedCanvasSize = { width: 0, height: 0 }

// ── Lifecycle ────────────────────────────────────────────────────
onMounted(async () => {
  await Promise.all([loadGraph(), loadDicts()])
  await nextTick()
  await mountGraph()
  if (canvasWrap.value) {
    ro = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const { width, height } = entry.contentRect
      if (width <= 0 || height <= 0) return
      const w = Math.round(width)
      const h = Math.round(height)
      // G6 v5.1.0 setSize may cause partial canvas updates and viewport instability.
      // Rebuild graph only when size actually changes.
      if (Math.abs(w - lastObservedCanvasSize.width) < 2 && Math.abs(h - lastObservedCanvasSize.height) < 2) return
      lastObservedCanvasSize = { width: w, height: h }
      if (resizeRebuildTimer) clearTimeout(resizeRebuildTimer)
      resizeRebuildTimer = setTimeout(() => {
        mountGraph()
      }, 220)
    })
    ro.observe(canvasWrap.value)
  }
  // Escape key to exit fullscreen
  window.addEventListener('keydown', _onKeyDown)
  window.addEventListener('case-subject-role-converted', _onCaseSubjectRoleConverted as EventListener)
})

function _onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isFullscreen.value) {
    toggleFullscreen()
  }
}

function _onCaseSubjectRoleConverted(event: Event) {
  const customEvent = event as CustomEvent<{ caseId?: string }>
  const incomingCaseId = String(customEvent?.detail?.caseId || '')
  if (!incomingCaseId || incomingCaseId !== props.caseId) return
  refreshGraph().catch(() => {})
}

onBeforeUnmount(() => {
  window.removeEventListener('keydown', _onKeyDown)
  window.removeEventListener('case-subject-role-converted', _onCaseSubjectRoleConverted as EventListener)
  ro?.disconnect()
  if (resizeRebuildTimer) {
    clearTimeout(resizeRebuildTimer)
    resizeRebuildTimer = null
  }
  g6?.destroy()
  g6 = null
})
</script>

<template>
  <div class="graph-tab" :class="{ 'graph-tab--fullscreen': isFullscreen }">

    <!-- ── Toolbar ─────────────────────────────────────────────── -->
    <div class="graph-toolbar">
      <button class="gt-btn gt-btn-primary" @click="showAddEdge = true">
        <span>＋</span> 添加关系
      </button>
      <button class="gt-btn gt-btn-accent" @click="showAddAssetEdge = true">
        <span>＋</span> 资产关联
      </button>
      <div class="gt-sep" />
      <!-- Quick filter chips -->
      <div class="gt-chips">
        <button class="gt-chip" :class="{ active: quickFilterRole === 'DEBTOR' }" @click="toggleQuickFilter('DEBTOR')" style="--chip-color:#E54B4B">被执行人</button>
        <button class="gt-chip" :class="{ active: quickFilterRole === 'APPLICANT' }" @click="toggleQuickFilter('APPLICANT')" style="--chip-color:#1890FF">申请人</button>
        <button class="gt-chip" :class="{ active: quickFilterRole === 'GUARANTOR' }" @click="toggleQuickFilter('GUARANTOR')" style="--chip-color:#8896A8">担保人</button>
        <button class="gt-chip" :class="{ active: quickFilterRole === 'ASSET' }" @click="toggleQuickFilter('ASSET')" style="--chip-color:#FF8C00">财产</button>
      </div>
      <div class="gt-sep" />
      <!-- Dimension filters -->
      <select v-model="nodeTypeFilter" class="gt-select gt-select-sm" @change="applyFilters" title="节点类型筛选">
        <option value="ALL">全部节点</option>
        <option value="PERSON">自然人</option>
        <option value="COMPANY">法人/公司</option>
        <option value="REAL_ESTATE">不动产</option>
        <option value="BANK">银行账户</option>
        <option value="MOVABLE">动产</option>
        <option value="FUND">资金类</option>
        <option value="PROPERTY_RIGHTS">财产性权益</option>
        <option value="OTHER_PROPERTY">其他财产</option>
      </select>
      <select v-model="edgeTypeFilter" class="gt-select gt-select-sm" @change="applyFilters" title="关系类型筛选">
        <option value="ALL">全部关系</option>
        <option value="REL_DEBTOR_OF">债务关系</option>
        <option value="REL_GUARANTOR">担保关系</option>
        <option value="REL_SHAREHOLDING">持股关系</option>
        <option value="REL_SPOUSE">配偶</option>
        <option value="REL_CONTROLS">实际控制</option>
        <option value="ASSET_MORTGAGE">抵押</option>
        <option value="ASSET_PLEDGE">质押</option>
        <option value="ASSET_TRANSFER">资产流转</option>
        <option value="OWN_REGISTERED">登记所有</option>
        <option value="OWNERSHIP">持有</option>
      </select>
      <div class="gt-sep" />
      <label class="gt-toggle">
        <input type="checkbox" v-model="filterAssets" @change="applyFilters" />
        <span>仅主体</span>
      </label>
      <label class="gt-toggle">
        <input type="checkbox" v-model="filterVerified" @change="applyFilters" />
        <span>仅核实</span>
      </label>
      <div class="gt-sep" />
      <div class="gt-timeline-wrap">
        <label class="gt-timeline-label">时间轴</label>
        <input type="date" v-model="timelineFrom" class="gt-date-input" @change="applyFilters" title="起始日期" />
        <span class="gt-timeline-dash">—</span>
        <input type="date" v-model="timelineTo" class="gt-date-input" @change="applyFilters" title="截止日期" />
        <button v-if="timelineFrom || timelineTo" class="gt-btn gt-btn-xs" @click="timelineFrom = ''; timelineTo = ''; applyFilters()" title="清除时间筛选">✕</button>
      </div>
      <div class="gt-sep" />
      <div class="gt-search-wrap">
        <input v-model="nodeSearchQuery" type="text" class="gt-search-input" placeholder="搜索节点…" />
        <div v-if="showNodeSearchDropdown" class="gt-search-dropdown">
          <div v-for="n in nodeSearchResults" :key="n.id" class="gt-search-item" @mousedown.prevent="selectSearchNode(n)">
            <span class="gt-search-badge" :style="{ background: nodeTypeFill((n as any).type) }">{{ nodeTypeLabel((n as any).type) }}</span>
            {{ n.label }}
          </div>
        </div>
      </div>
      <div class="gt-sep" />
      <select v-model="layoutMode" class="gt-select" @change="switchLayout">
        <option value="auto">布局：自动</option>
        <option value="radial">布局：辐射层级</option>
        <option value="force">布局：力导向</option>
        <option value="concentric">布局：同心圆</option>
        <option value="grid">布局：网格</option>
      </select>
      <button class="gt-btn gt-btn-sm" title="展开全部关联" @click="expandAll">🔍 全展开</button>
      <div class="gt-spacer" />
      <span class="gt-stat">{{ rawNodes.length }} 节点 · {{ rawEdges.length }} 关系</span>
      <div class="gt-sep" />
      <button class="gt-btn gt-btn-icon" title="导出 PNG" @click="exportPNG">📷</button>
      <button class="gt-btn gt-btn-icon" title="放大" @click="zoomIn">＋</button>
      <button class="gt-btn gt-btn-icon" title="缩小" @click="zoomOut">－</button>
      <button class="gt-btn gt-btn-icon" title="适应视图" @click="fitView">⊞</button>
      <button class="gt-btn gt-btn-icon" title="重置视图" @click="resetView">↺</button>
      <button class="gt-btn gt-btn-icon gt-btn-fullscreen" :title="isFullscreen ? '还原' : '全屏展示'" @click="toggleFullscreen">
        {{ isFullscreen ? '⊟' : '⛶' }}
      </button>
    </div>

    <!-- ── Main area ──────────────────────────────────────────── -->
    <div class="graph-main">

      <!-- Canvas -->
      <div class="graph-canvas-wrap" :class="{ 'panel-open': !!selectedNode }">
        <div v-if="loading" class="graph-overlay">
          <span class="graph-spinner" />
          <span>加载图谱中…</span>
        </div>
        <div v-else-if="errorMsg" class="graph-overlay graph-error">
          <span>⚠ {{ errorMsg }}</span>
          <button class="gt-btn gt-btn-sm" @click="loadGraph().then(refreshGraph)">重试</button>
        </div>
        <div v-else-if="!loading && rawNodes.length === 0" class="graph-overlay graph-empty">
          <span>暂无主体或财产节点</span>
          <p>请先在【当事人】页添加主体，或在【线索】页添加财产线索。</p>
        </div>
        <div ref="canvasWrap" class="g6-mount" />
      </div>

      <!-- ── Right detail panel ─────────────────────────────── -->
      <transition name="panel-slide">
        <div v-if="selectedNode" class="graph-detail-panel">
          <div class="dp-head">
            <div class="dp-node-badge" :style="{ background: nodeTypeFill((selectedNode as any).type) }">
              {{ nodeTypeLabel((selectedNode as any).type) || selectedNode.type }}
            </div>
            <button class="dp-close" @click="selectedNode = null; nodeDetail = null">✕</button>
          </div>
          <div class="dp-name">{{ selectedNode.label }}</div>
          <!-- V100: Judicial-grade detail info -->
          <div class="dp-judicial-info">
            <div v-if="(selectedNode as any).roleInCase" class="dp-info-row">
              <span class="dp-info-label">案件角色</span>
              <span class="dp-info-value dp-role-badge" :class="'role-' + ((selectedNode as any).roleInCase || '').toLowerCase()">
                {{ ROLE_LABELS[(selectedNode as any).roleInCase] || (selectedNode as any).roleInCase }}
              </span>
            </div>
            <div v-if="(selectedNode as any).riskLevel && (selectedNode as any).riskLevel !== 'NORMAL'" class="dp-info-row">
              <span class="dp-info-label">风险等级</span>
              <span class="dp-info-value" :style="{ color: (RISK_LABELS[(selectedNode as any).riskLevel] || {}).color || '#888', fontWeight: 600 }">
                {{ (RISK_LABELS[(selectedNode as any).riskLevel] || {}).label || (selectedNode as any).riskLevel }}
              </span>
            </div>
            <div v-if="(selectedNode as any).idNo" class="dp-info-row">
              <span class="dp-info-label">证件信息</span>
              <span class="dp-info-value">{{ (selectedNode as any).idNo }}</span>
            </div>
            <div v-if="(selectedNode as any).subjectKind" class="dp-info-row">
              <span class="dp-info-label">主体类型</span>
              <span class="dp-info-value">{{ (selectedNode as any).subjectKind === 'NATURAL_PERSON' ? '自然人' : (selectedNode as any).subjectKind === 'LEGAL_PERSON' ? '法人' : (selectedNode as any).subjectKind }}</span>
            </div>
            <div v-if="selectedNode.estimatedValue && Number(selectedNode.estimatedValue) > 0" class="dp-info-row">
              <span class="dp-info-label">估值</span>
              <span class="dp-info-value dp-value-amount">¥{{ Number(selectedNode.estimatedValue) >= 10000 ? (Number(selectedNode.estimatedValue) / 10000).toFixed(2) + '万' : Number(selectedNode.estimatedValue).toLocaleString() }}</span>
            </div>
            <div v-if="selectedNode.execStatus" class="dp-info-row">
              <span class="dp-info-label">执行状态</span>
              <span class="dp-info-value" :class="'exec-' + (selectedNode.execStatus || '').toLowerCase()">
                {{ ({ PENDING: '待处置', FROZEN: '已冻结', AUCTION: '拍卖中', DISPOSED: '已处置', SEIZED: '已查封' } as Record<string,string>)[selectedNode.execStatus || ''] || selectedNode.execStatus }}
              </span>
            </div>
            <div v-if="(selectedNode as any).propertyDescription" class="dp-info-row dp-info-full">
              <span class="dp-info-label">财产描述</span>
              <span class="dp-info-value dp-prop-desc">{{ (selectedNode as any).propertyDescription }}</span>
            </div>
            <div v-if="(selectedNode as any).dataSource" class="dp-info-row">
              <span class="dp-info-label">数据来源</span>
              <span class="dp-info-value dp-data-source">{{ (selectedNode as any).dataSource }}</span>
            </div>
          </div>
          <div class="dp-actions">
            <button class="dp-action-btn" @click="emit('navigate', 'tasks')" title="查看关联任务">📋 任务</button>
            <button class="dp-action-btn" @click="emit('navigate', 'evidence')" title="查看证据材料">📎 证据</button>
            <button v-if="isAssetType((selectedNode as any).type)" class="dp-action-btn dp-action-primary" @click="emit('navigate', 'property')" title="前往财产台账">🏦 财产台账</button>
            <button v-if="(selectedNode as any).sourceTable === 'clue'" class="dp-action-btn dp-action-secondary" @click="emit('navigate', 'property')" title="前往线索调查">🔍 线索调查</button>
          </div>
          <div v-if="selectedNode.summary" class="dp-summary">{{ selectedNode.summary }}</div>
          <div v-if="selectedNode.tags?.filter(Boolean).length" class="dp-tags">
            <span v-for="t in selectedNode.tags.filter(Boolean)" :key="t" class="dp-tag">{{ t }}</span>
          </div>

          <div class="dp-section-title">关联关系 ({{ connectedEdgesAll.length }})</div>
          <div v-if="connectedEdgesAll.length === 0" class="dp-empty">暂无关联关系</div>
          <div v-else class="dp-edges">
            <div v-for="ce in connectedEdges" :key="ce.id" class="dp-edge-item dp-edge-clickable" @click="focusRelation(ce.id)" title="点击定位到关系清单">
              <span class="dp-edge-dir" :class="ce.direction">{{ ce.direction === 'out' ? '→' : '←' }}</span>
              <span class="dp-edge-label">{{ relLabel(ce.type, ce.sharePercentage) }}</span>
              <span class="dp-edge-node">{{ ce.otherNode?.label ?? '?' }}</span>
              <span v-if="ce.isVerified" class="dp-verified" title="已核实">✓</span>
            </div>
            <button v-if="hasMoreDetailEdges" class="dp-show-all" @click="showAllDetailEdges = !showAllDetailEdges">
              {{ showAllDetailEdges ? '收起' : `查看全部 ${connectedEdgesAll.length} 条` }}
            </button>
          </div>

          <!-- 资产/线索节点专属信息 -->
          <template v-if="isAssetType(selectedNode.type)">
            <div class="dp-section-title">资产信息</div>
            <div class="dp-judicial-info">
              <div v-if="(selectedNode as any).sourceTable" class="dp-info-row">
                <span class="dp-info-label">来源</span>
                <span class="dp-info-value">{{ ({ ledger: '📋 财产台账', clue: '🔍 线索调查', subject: '👤 主体' } as Record<string,string>)[(selectedNode as any).sourceTable] || (selectedNode as any).sourceTable }}</span>
              </div>
              <div v-if="(selectedNode as any).holderName" class="dp-info-row">
                <span class="dp-info-label">持有人</span>
                <span class="dp-info-value">{{ (selectedNode as any).holderName }}</span>
              </div>
              <div v-if="(selectedNode as any).currency && (selectedNode as any).currency !== 'CNY'" class="dp-info-row">
                <span class="dp-info-label">币种</span>
                <span class="dp-info-value">{{ (selectedNode as any).currency }}</span>
              </div>
            </div>
          </template>

          <template v-if="!isAssetType(selectedNode.type)">
            <div class="dp-section-title">节点详情</div>
            <div v-if="loadingDetail" class="dp-loading">加载中…</div>
            <div v-else-if="nodeDetail">
              <div v-if="nodeDetail.tasks?.length" class="dp-sub-section">
                <div class="dp-sub-title">关联任务 ({{ nodeDetail.tasks.length }})</div>
                <div v-for="t in nodeDetail.tasks.slice(0, 3)" :key="t.id" class="dp-task-item dp-link" @click="emit('navigate', 'tasks')">
                  <span class="dp-task-status" :class="(t.status ?? '').toLowerCase()">●</span> {{ t.title }}
                </div>
                <button v-if="nodeDetail.tasks.length > 3" class="dp-show-all" @click="emit('navigate', 'tasks')">
                  查看全部 {{ nodeDetail.tasks.length }} 个任务 →
                </button>
              </div>
              <div v-if="nodeDetail.evidences?.length" class="dp-sub-section">
                <div class="dp-sub-title">证据材料 ({{ nodeDetail.evidences.length }})</div>
                <div v-for="ev in nodeDetail.evidences.slice(0, 3)" :key="ev.id" class="dp-evidence-item dp-link" @click="emit('navigate', 'evidence')">📎 {{ ev.title }}</div>
                <button v-if="nodeDetail.evidences.length > 3" class="dp-show-all" @click="emit('navigate', 'evidence')">
                  查看全部 {{ nodeDetail.evidences.length }} 份证据 →
                </button>
              </div>
            </div>
          </template>

          <div class="dp-hint">双击节点穿透展开（最多 4 层）| 点击「全展开」一键穿透所有主体</div>
        </div>
      </transition>
    </div>

    <div class="relation-panel" :class="{ collapsed: !showRelationPanel }">
      <div class="rp-head">
        <div class="rp-title">
          关系清单（{{ relationRows.length }}）
          <span v-if="subsetOnly && selectedSubsetNodeIds.length > 0" class="rp-subset-tip">
            子集模式：{{ selectedSubsetNodeIds.length }} 个节点
          </span>
        </div>
        <div class="rp-filters">
          <template v-if="showRelationPanel">
            <input v-model.trim="relationKeyword" type="text" placeholder="筛选主体/关系" class="rp-input" />
            <select v-model="relationTypeFilter" class="rp-select">
              <option value="">全部关系类型</option>
              <option v-for="r in availableRelTypes" :key="r.code" :value="r.code">{{ r.name }}</option>
            </select>
            <select v-model="relationDirectionFilter" class="rp-select">
              <option value="">全部方向</option>
              <option value="DIRECTED">有向</option>
              <option value="UNDIRECTED">无向</option>
            </select>
            <select v-model="relationVerifiedFilter" class="rp-select">
              <option value="">全部核实状态</option>
              <option value="VERIFIED">已核实</option>
              <option value="UNVERIFIED">待核实</option>
            </select>
            <select v-model="relationSourceFilter" class="rp-select">
              <option value="">全部来源</option>
              <option v-for="s in relationSourceOptions" :key="s" :value="s">{{ s }}</option>
            </select>
            <select v-model="relationSortKey" class="rp-select">
              <option value="verified_first">排序：核实优先</option>
              <option value="source_asc">排序：起点主体</option>
              <option value="target_asc">排序：终点主体</option>
              <option value="type_asc">排序：关系类型</option>
            </select>
            <button v-if="subsetOnly" class="gt-btn gt-btn-sm" @click="clearSubsetFilter">清空子集</button>
          </template>
          <button class="gt-btn gt-btn-sm" @click="showRelationPanel = !showRelationPanel">{{ showRelationPanel ? '收起' : '展开' }}</button>
        </div>
      </div>
      <div v-if="showRelationPanel" class="rp-body">
        <div class="rp-hint">提示：在图上按住鼠标框选 2 个以上节点，会自动进入子集关系模式。</div>
        <!-- Batch toolbar -->
        <div v-if="batchCount > 0" class="rp-batch-bar">
          <span class="rp-batch-count">已选 {{ batchCount }} 条</span>
          <button class="gt-btn gt-btn-sm gt-btn-ghost" @click="handleBatchVerify(true)">✓ 批量核实</button>
          <button class="gt-btn gt-btn-sm gt-btn-ghost" @click="handleBatchVerify(false)">✗ 取消核实</button>
          <button class="gt-btn gt-btn-sm gt-btn-danger" @click="handleBatchDelete">🗑 批量删除</button>
          <button class="gt-btn gt-btn-sm" @click="selectedEdgeIds.clear()">清除选择</button>
        </div>
        <div v-if="relationRows.length === 0" class="rp-empty">暂无关系数据</div>
        <table v-else class="rp-table">
          <thead>
            <tr>
              <th class="rp-col-check"><input type="checkbox" v-model="selectAllEdges" /></th>
              <th>起点主体</th>
              <th>关系</th>
              <th>终点主体</th>
              <th>方向</th>
              <th>核实</th>
              <th>时间节点</th>
              <th>法律依据</th>
              <th>来源</th>
              <th class="rp-col-ops">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in paginatedRows"
              :key="row.id"
              :class="{ active: selectedRelationId === row.id, selected: selectedEdgeIds.has(row.id) }"
              @click="() => focusRelation(row.id)"
            >
              <td class="rp-col-check" @click.stop><input type="checkbox" :checked="selectedEdgeIds.has(row.id)" @change="toggleEdgeSelection(row.id)" /></td>
              <td>{{ row.sourceLabel }}</td>
              <td>{{ row.rel }}</td>
              <td>{{ row.targetLabel }}</td>
              <td>{{ row.directed ? '有向' : '无向' }}</td>
              <td><span :class="row.isVerified ? 'rp-verified' : 'rp-unverified'">{{ row.isVerified ? '✓ 已核实' : '⚠ 待核实' }}</span></td>
              <td class="rp-col-date">{{ row.happenedAt ? row.happenedAt.slice(0, 10) : '-' }}</td>
              <td class="rp-col-legal" :title="row.legalBasis || ''">{{ row.legalBasis ? (row.legalBasis.length > 16 ? row.legalBasis.slice(0, 16) + '…' : row.legalBasis) : '-' }}</td>
              <td>{{ row.dataSource || row.sourceType || '-' }}</td>
              <td class="rp-col-ops" @click.stop>
                <button class="rp-op-btn" title="编辑" @click="openEditEdge(row)">✎</button>
                <button class="rp-op-btn rp-op-del" title="删除" @click="handleDeleteSingle(row.id)">✕</button>
              </td>
            </tr>
          </tbody>
        </table>
        <!-- Pagination footer -->
        <div v-if="relationRows.length > 0" class="rp-pagination">
          <span class="rp-page-info">共 {{ relationRows.length }} 条，第 {{ currentPage }}/{{ totalPages }} 页</span>
          <div class="rp-page-controls">
            <button class="gt-btn gt-btn-sm" :disabled="currentPage <= 1" @click="gotoPage(currentPage - 1)">‹</button>
            <button class="gt-btn gt-btn-sm" :disabled="currentPage >= totalPages" @click="gotoPage(currentPage + 1)">›</button>
          </div>
          <select class="rp-select rp-page-size" :value="pageSize" @change="setPageSize(Number(($event.target as HTMLSelectElement).value))">
            <option :value="10">10条/页</option>
            <option :value="25">25条/页</option>
            <option :value="50">50条/页</option>
          </select>
        </div>
      </div>
    </div>

    <!-- ── Legend ─────────────────────────────────────────────── -->
    <div class="graph-legend">
      <div class="legend-section-title">节点类型</div>
      <div class="legend-item"><span class="legend-shape legend-circle" style="background:#1890FF" /><span>申请人</span></div>
      <div class="legend-item"><span class="legend-shape legend-circle" style="background:#E54B4B" /><span>被执行人</span></div>
      <div class="legend-item"><span class="legend-shape legend-circle" style="background:#8896A8" /><span>担保人/案外人</span></div>
      <div class="legend-item"><span class="legend-shape legend-rect" style="background:#2BB5A0" /><span>法人/公司</span></div>
      <div class="legend-item"><span class="legend-shape legend-diamond" style="background:#28A745" /><span>银行账户</span></div>
      <div class="legend-item"><span class="legend-shape legend-hexagon" style="background:#FF8C00" /><span>不动产</span></div>
      <div class="legend-item"><span class="legend-shape legend-triangle" style="background:#FFC107" /><span>车辆</span></div>
      <div class="legend-item"><span class="legend-shape legend-star" style="background:#9C27B0" /><span>股权/基金</span></div>
      <div class="legend-sep" />
      <div class="legend-section-title">边类型（三类规则）</div>
      <div class="legend-item"><span class="legend-edge" style="border-bottom:2.5px solid #4B7BE5" /><span>权属（持股/所有权）</span></div>
      <div class="legend-item"><span class="legend-edge" style="border-bottom:2.5px dashed #E54B4B" /><span>债务/担保</span></div>
      <div class="legend-item"><span class="legend-edge legend-edge-dotdash" /><span>查封/冻结/抵押</span></div>
      <div class="legend-item"><span class="legend-edge" style="border-bottom:2px solid #E91E63" /><span>亲属/婚姻</span></div>
      <div class="legend-item"><span class="legend-edge" style="border-bottom:2.5px solid #FF5722" /><span>实际控制</span></div>
      <div class="legend-sep" />
      <div class="legend-section-title">标记</div>
      <div class="legend-item"><span class="legend-dot" style="background:#FF4D4F; box-shadow: 0 0 6px #FF4D4F" /><span>高风险</span></div>
      <div class="legend-item"><span class="legend-dot" style="background:#FF8C00; box-shadow: 0 0 4px #FF8C00" /><span>已冻结/查封</span></div>
      <div class="legend-item"><span class="legend-dot" style="background:#28A745" /><span>正常</span></div>
    </div>

    <!-- ── Add Edge Dialog ────────────────────────────────────── -->
    <teleport to="body">
      <div v-if="showAddEdge" class="g-mask" @click.self="showAddEdge = false">
        <div class="g-dialog">
          <div class="g-dialog-head">
            <span>添加关系</span>
            <button class="dp-close" @click="showAddEdge = false">✕</button>
          </div>
          <div class="g-dialog-body">
            <div class="g-form-row" :class="{ 'has-error': !edgeForm.sourceId }">
              <label>起点主体 <em>*</em></label>
              <select v-model="edgeForm.sourceId">
                <option value="">请选择…</option>
                <option v-for="n in subjectNodes" :key="n.id" :value="n.id">{{ n.label }}</option>
              </select>
            </div>
            <div class="g-form-row">
              <label>关系类型 <em>*</em></label>
              <select v-model="edgeForm.relationType" @change="onRelTypeChange">
                <option v-for="r in availableRelTypes" :key="r.code" :value="r.code">
                  {{ r.name }}（{{ r.directionType === 'UNDIRECTED' ? '无向' : '有向' }}）
                </option>
              </select>
            </div>
            <div class="g-form-row" :class="{ 'has-error': !edgeForm.targetId }">
              <label>终点主体 <em>*</em></label>
              <select v-model="edgeForm.targetId">
                <option value="">请选择…</option>
                <option v-for="n in subjectNodes" :key="n.id" :value="n.id" :disabled="n.id === edgeForm.sourceId">
                  {{ n.label }}
                </option>
              </select>
            </div>
            <div v-if="showSharePct" class="g-form-row" :class="{ 'has-error': showSharePct && !edgeForm.sharePercentage }">
              <label>持股比例 % <em>*</em></label>
              <input type="number" v-model.number="edgeForm.sharePercentage" min="0.01" max="100" step="0.01" placeholder="如 51.00" />
            </div>
            <div class="g-form-row">
              <label>数据来源</label>
              <input type="text" v-model="edgeForm.dataSource" placeholder="企查查 / 工商登记 / 当事人陈述…" />
            </div>
            <div class="g-form-row">
              <label>可信强度</label>
              <select v-model="edgeForm.strength">
                <option value="E1">E1 — 强</option>
                <option value="E2">E2 — 一般</option>
              </select>
            </div>
            <div class="g-form-row">
              <label>备注</label>
              <input type="text" v-model="edgeForm.notes" placeholder="核实备注…" />
            </div>
            <div class="g-form-row">
              <label>发生日期</label>
              <input type="date" v-model="edgeForm.happenedAt" />
            </div>
            <div class="g-form-row">
              <label>法律依据</label>
              <input type="text" v-model="edgeForm.legalBasis" placeholder="《合同法》第XX条…" />
            </div>
            <div class="g-form-row">
              <label>文书编号</label>
              <input type="text" v-model="edgeForm.documentRef" placeholder="(2024)京0105民初XXX号…" />
            </div>
            <div class="g-form-row g-form-row-check">
              <label><input type="checkbox" v-model="edgeForm.isVerified" /> 律师已核实该关系真实性</label>
            </div>
          </div>
          <div class="g-dialog-foot">
            <button class="gt-btn" @click="showAddEdge = false">取消</button>
            <button class="gt-btn gt-btn-primary" @click="submitEdge">确认添加</button>
          </div>
        </div>
      </div>
    </teleport>

    <!-- ── Edit Edge Dialog ───────────────────────────────────── -->
    <teleport to="body">
      <div v-if="showEditEdge" class="g-mask" @click.self="showEditEdge = false">
        <div class="g-dialog">
          <div class="g-dialog-head">
            <span>编辑关系</span>
            <button class="dp-close" @click="showEditEdge = false">✕</button>
          </div>
          <div class="g-dialog-body">
            <div class="g-form-row" :class="{ 'has-error': !editForm.sourceId }">
              <label>起点主体 <em>*</em></label>
              <select v-model="editForm.sourceId">
                <option v-for="n in subjectNodes" :key="n.id" :value="n.id">{{ n.label }}</option>
              </select>
            </div>
            <div class="g-form-row">
              <label>关系类型 <em>*</em></label>
              <select v-model="editForm.relationType">
                <option v-for="r in availableRelTypes" :key="r.code" :value="r.code">
                  {{ r.name }}（{{ r.directionType === 'UNDIRECTED' ? '无向' : '有向' }}）
                </option>
              </select>
            </div>
            <div class="g-form-row" :class="{ 'has-error': !editForm.targetId }">
              <label>终点主体 <em>*</em></label>
              <select v-model="editForm.targetId">
                <option v-for="n in subjectNodes" :key="n.id" :value="n.id" :disabled="n.id === editForm.sourceId">
                  {{ n.label }}
                </option>
              </select>
            </div>
            <div v-if="editShowSharePct" class="g-form-row" :class="{ 'has-error': editShowSharePct && !editForm.sharePercentage }">
              <label>持股比例 % <em>*</em></label>
              <input type="number" v-model.number="editForm.sharePercentage" min="0.01" max="100" step="0.01" />
            </div>
            <div class="g-form-row">
              <label>数据来源</label>
              <input type="text" v-model="editForm.dataSource" placeholder="企查查 / 工商登记…" />
            </div>
            <div class="g-form-row">
              <label>可信强度</label>
              <select v-model="editForm.strengthCode">
                <option value="E1">E1 — 强</option>
                <option value="E2">E2 — 一般</option>
              </select>
            </div>
            <div class="g-form-row">
              <label>备注</label>
              <input type="text" v-model="editForm.notes" placeholder="核实备注…" />
            </div>
            <div class="g-form-row">
              <label>发生日期</label>
              <input type="date" v-model="editForm.happenedAt" />
            </div>
            <div class="g-form-row">
              <label>法律依据</label>
              <input type="text" v-model="editForm.legalBasis" placeholder="《合同法》第XX条…" />
            </div>
            <div class="g-form-row">
              <label>文书编号</label>
              <input type="text" v-model="editForm.documentRef" placeholder="(2024)京0105民初XXX号…" />
            </div>
            <div class="g-form-row g-form-row-check">
              <label><input type="checkbox" v-model="editForm.isVerified" /> 律师已核实该关系真实性</label>
            </div>
          </div>
          <div class="g-dialog-foot">
            <button class="gt-btn" @click="showEditEdge = false">取消</button>
            <button class="gt-btn gt-btn-primary" @click="submitEditEdge">保存修改</button>
          </div>
        </div>
      </div>
    </teleport>

    <!-- ── Add Asset Edge Dialog ────────────────────────────── -->
    <teleport to="body">
      <div v-if="showAddAssetEdge" class="g-mask" @click.self="showAddAssetEdge = false">
        <div class="g-dialog">
          <div class="g-dialog-head">
            <span>添加资产关联</span>
            <button class="dp-close" @click="showAddAssetEdge = false">✕</button>
          </div>
          <div class="g-dialog-body">
            <div class="g-form-row" :class="{ 'has-error': !assetEdgeForm.sourceAssetId }">
              <label>起点资产 <em>*</em></label>
              <select v-model="assetEdgeForm.sourceAssetId">
                <option value="">请选择…</option>
                <option v-for="n in assetNodes" :key="n.id" :value="n.id">{{ n.label }} ({{ NODE_TYPE_LABEL[n.type] ?? n.type }})</option>
              </select>
            </div>
            <div class="g-form-row">
              <label>关联类型 <em>*</em></label>
              <select v-model="assetEdgeForm.relationType">
                <option v-for="(label, code) in ASSET_RELATION_TYPES" :key="code" :value="code">{{ label }}</option>
              </select>
            </div>
            <div class="g-form-row" :class="{ 'has-error': !assetEdgeForm.targetAssetId }">
              <label>终点资产 <em>*</em></label>
              <select v-model="assetEdgeForm.targetAssetId">
                <option value="">请选择…</option>
                <option v-for="n in assetNodes" :key="n.id" :value="n.id" :disabled="n.id === assetEdgeForm.sourceAssetId">{{ n.label }} ({{ NODE_TYPE_LABEL[n.type] ?? n.type }})</option>
              </select>
            </div>
            <div class="g-form-row">
              <label>权利类型</label>
              <input type="text" v-model="assetEdgeForm.rightsType" placeholder="抵押权/质权/留置权…" />
            </div>
            <div class="g-form-row">
              <label>发生日期</label>
              <input type="date" v-model="assetEdgeForm.happenedAt" />
            </div>
            <div class="g-form-row">
              <label>到期日期</label>
              <input type="date" v-model="assetEdgeForm.expiryAt" />
            </div>
            <div class="g-form-row">
              <label>交易价格</label>
              <div class="g-form-inline">
                <input type="number" v-model.number="assetEdgeForm.transferPrice" step="0.01" placeholder="金额" style="flex:1" />
                <select v-model="assetEdgeForm.transferCurrency" style="width:80px">
                  <option value="CNY">CNY</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
            </div>
            <div class="g-form-row">
              <label>法律依据</label>
              <input type="text" v-model="assetEdgeForm.legalBasis" placeholder="《合同法》第XX条…" />
            </div>
            <div class="g-form-row">
              <label>文书编号</label>
              <input type="text" v-model="assetEdgeForm.documentRef" placeholder="(2024)京0105民初XXX号…" />
            </div>
            <div class="g-form-row">
              <label>备注</label>
              <input type="text" v-model="assetEdgeForm.notes" placeholder="备注说明…" />
            </div>
          </div>
          <div class="g-dialog-foot">
            <button class="gt-btn" @click="showAddAssetEdge = false">取消</button>
            <button class="gt-btn gt-btn-primary" @click="submitAssetEdge">确认添加</button>
          </div>
        </div>
      </div>
    </teleport>

    <!-- ── Toast ──────────────────────────────────────────────── -->
    <transition name="toast-fade">
      <div v-if="toastVisible" class="graph-toast">{{ toastMsg }}</div>
    </transition>

  </div>
</template>

<style scoped>
.graph-tab {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--surface-container-lowest, #f8f9fb);
  border-radius: 6px;
  overflow: hidden;
}
.graph-tab--fullscreen {
  position: fixed;
  inset: 0;
  z-index: 9999;
  border-radius: 0;
  background: var(--surface-container-lowest, #f8f9fb);
}
.graph-tab--fullscreen .graph-toolbar { border-radius: 0; }
.graph-tab--fullscreen .graph-legend { display: none !important; }
.graph-tab--fullscreen .graph-main { flex: 1 1 0; min-height: 0; }
.graph-tab--fullscreen .relation-panel { max-height: 22vh; overflow-y: auto; }
.graph-tab--fullscreen .relation-panel.collapsed { max-height: 36px; overflow: hidden; }
.graph-tab--fullscreen .rp-body { max-height: 14vh; }
.gt-btn-fullscreen { font-size: 16px; }

.graph-main {
  flex: 1;
  display: flex;
  min-height: 0;
  position: relative;
}

.relation-panel {
  border-top: 1px solid var(--border-default, rgba(196,197,217,0.18));
  background: var(--surface-container, #fff);
  flex-shrink: 0;
  transition: max-height 0.2s ease;
}
.relation-panel.collapsed {
  max-height: 36px;
  overflow: hidden;
}

.rp-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
}

.rp-title {
  font-size: 12px;
  color: var(--text-secondary, #64748b);
  font-weight: 600;
}

.rp-subset-tip {
  margin-left: 8px;
  font-weight: 500;
  color: #0072EF;
}

.rp-filters {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rp-input,
.rp-select {
  height: 30px;
  border: 1px solid var(--border-default, rgba(180,184,210,0.35));
  border-radius: 4px;
  padding: 0 8px;
  font-size: 12px;
  color: var(--text-primary, #111c2d);
}

.rp-body {
  max-height: 280px;
  overflow: auto;
  border-top: 1px solid var(--border-default, rgba(196,197,217,0.18));
}

.rp-hint {
  font-size: 11px;
  color: var(--text-tertiary, #94a3b8);
  padding: 8px 10px 0;
}

.rp-empty {
  padding: 12px;
  color: var(--text-tertiary, #94a3b8);
  font-size: 12px;
}

.rp-table {
  width: 100%;
  border-collapse: collapse;
}

.rp-table th,
.rp-table td {
  font-size: 12px;
  text-align: left;
  padding: 5px 10px;
  height: 36px;
  border-bottom: 1px solid var(--border-default, rgba(196,197,217,0.15));
  color: var(--text-primary, #111c2d);
}

.rp-table thead {
  position: sticky;
  top: 0;
  z-index: 2;
}

.rp-table th {
  background: var(--surface-container, #f8f9fb);
  font-weight: 600;
  color: var(--text-secondary, #586579);
}

.rp-table tbody tr {
  cursor: pointer;
}

.rp-table tbody tr:hover {
  background: var(--surface-variant, #f5f7fb);
}

.rp-table tbody tr.active {
  background: #eaf2ff;
}

.rp-table tbody tr.selected {
  background: #dfe8ff;
}

/* Batch toolbar */
.rp-batch-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: #f0f3ff;
  border-bottom: 1px solid rgba(0, 55, 208, 0.10);
}

.rp-batch-count {
  font-size: 12px;
  font-weight: 600;
  color: #0037d0;
}

.gt-btn-ghost {
  background: transparent;
  border-color: rgba(0, 55, 208, 0.25);
  color: #0037d0;
}

.gt-btn-ghost:hover {
  background: rgba(0, 55, 208, 0.06);
}

.gt-btn-danger {
  background: transparent;
  border-color: rgba(229, 75, 75, 0.3);
  color: #e54b4b;
}

.gt-btn-danger:hover {
  background: rgba(229, 75, 75, 0.08);
}

/* Checkbox & operation columns */
.rp-col-check {
  width: 32px;
  text-align: center;
  padding: 8px 4px !important;
}

.rp-col-ops {
  width: 72px;
  text-align: center;
  white-space: nowrap;
}

.rp-op-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--text-secondary, #586579);
  font-size: 14px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.rp-op-btn:hover {
  background: var(--surface-variant, #f0f3f8);
  color: #0037d0;
}

.rp-op-del:hover {
  background: rgba(229, 75, 75, 0.08);
  color: #e54b4b;
}

/* Pagination */
.rp-pagination {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border-top: 1px solid var(--border-default, rgba(196,197,217,0.15));
  background: var(--surface-container, #f8f9fb);
}

.rp-page-info {
  font-size: 11px;
  color: var(--text-secondary, #586579);
}

.rp-page-controls {
  display: flex;
  gap: 4px;
}

.rp-page-size {
  margin-left: auto;
  height: 26px;
  font-size: 11px;
}

/* Detail panel show-all */
.dp-show-all {
  display: block;
  width: 100%;
  text-align: center;
  padding: 5px 0;
  border: none;
  background: transparent;
  color: #0037d0;
  font-size: 12px;
  cursor: pointer;
  border-radius: 4px;
}

.dp-show-all:hover {
  background: rgba(0, 55, 208, 0.06);
}

/* Toolbar */
.graph-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: var(--surface-container, #fff);
  border-bottom: 1px solid var(--border-default, rgba(196, 197, 217, 0.18));
  flex-shrink: 0;
  flex-wrap: wrap;
}
.gt-sep { width: 1px; height: 20px; background: var(--border-default, rgba(180,184,210,0.25)); margin: 0 4px; }
.gt-spacer { flex: 1; }
.gt-stat { font-size: 12px; color: var(--text-secondary, #64748b); }

/* Quick filter chips */
.gt-chips { display: flex; gap: 4px; align-items: center; }
.gt-chip {
  padding: 2px 10px; border-radius: 12px; font-size: 12px; cursor: pointer;
  border: 1.5px solid var(--chip-color, #8896A8); background: transparent;
  color: var(--chip-color, #8896A8); transition: all 0.18s; white-space: nowrap;
}
.gt-chip:hover { background: color-mix(in srgb, var(--chip-color, #8896A8) 12%, transparent); }
.gt-chip.active { background: var(--chip-color, #8896A8); color: #fff; }

.gt-btn {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 4px 10px;
  border-radius: 4px;
  border: 1px solid var(--border-default, rgba(180,184,210,0.35));
  background: var(--surface-container-lowest, #fff);
  color: var(--text-primary, #111c2d);
  font-size: 13px; cursor: pointer; transition: background 0.15s;
}
.gt-btn:hover { background: var(--surface-variant, #f0f3f8); }
.gt-btn-primary { background: #0072EF; color: #fff; border-color: #005ec7; }
.gt-btn-primary:hover { background: #005ec7; }
.gt-btn-accent { background: #FF8C00; color: #fff; border-color: #CC7000; }
.gt-btn-accent:hover { background: #CC7000; }
.gt-btn-xs { padding: 0 4px; font-size: 10px; height: 20px; min-width: 20px; line-height: 18px; border-radius: 3px; cursor: pointer; background: transparent; border: 1px solid #ccc; }
.gt-btn-icon { padding: 4px 8px; font-size: 14px; font-weight: 700; }
.gt-btn-sm { padding: 3px 8px; font-size: 12px; }
.gt-toggle {
  display: flex; align-items: center; gap: 5px;
  font-size: 12px; color: var(--text-primary, #111c2d);
  cursor: pointer; user-select: none;
}
.gt-select {
  padding: 4px 8px; border-radius: 4px;
  border: 1px solid var(--border-default, rgba(180,184,210,0.35));
  background: var(--surface-container-lowest, #fff);
  color: var(--text-primary, #111c2d);
  font-size: 12px; cursor: pointer; outline: none;
}
.gt-select:focus { border-color: #0037d0; }

/* Node search */
.gt-search-wrap { position: relative; }
.gt-timeline-wrap { display: flex; align-items: center; gap: 4px; }
.gt-timeline-label { font-size: 11px; color: var(--text-secondary, #64748b); white-space: nowrap; }
.gt-date-input { height: 28px; border: 1px solid var(--border-default, rgba(180,184,210,0.35)); border-radius: 4px; padding: 0 6px; font-size: 11px; color: var(--text-primary, #111c2d); }
.gt-timeline-dash { color: var(--text-tertiary, #94a3b8); font-size: 11px; }
.g-form-inline { display: flex; gap: 6px; align-items: center; }
.gt-search-input {
  padding: 4px 8px; border-radius: 4px; width: 140px;
  border: 1px solid var(--border-default, rgba(180,184,210,0.35));
  background: var(--surface-container-lowest, #fff);
  color: var(--text-primary, #111c2d);
  font-size: 12px; outline: none; transition: border-color 0.15s;
}
.gt-search-input:focus { border-color: #0037d0; box-shadow: 0 0 0 2px rgba(0,55,208,0.12); width: 180px; }
.gt-search-dropdown {
  position: absolute; top: 100%; left: 0; margin-top: 4px;
  min-width: 200px; max-height: 240px; overflow-y: auto;
  background: var(--surface-container-lowest, #fff);
  border: 1px solid var(--border-default, rgba(180,184,210,0.25));
  border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,0.12);
  z-index: 100;
}
.gt-search-item {
  display: flex; align-items: center; gap: 6px;
  padding: 7px 10px; font-size: 13px; cursor: pointer;
  color: var(--text-primary, #111c2d);
}
.gt-search-item:hover { background: rgba(0,55,208,0.06); }
.gt-search-badge {
  font-size: 10px; font-weight: 600; color: #fff;
  padding: 1px 6px; border-radius: 8px; flex-shrink: 0;
}

/* Canvas */
.graph-canvas-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
  transition: flex 0.25s ease;
  overflow: hidden;
}
.graph-canvas-wrap.panel-open { flex: 0 0 calc(100% - 292px); }
.g6-mount { width: 100%; height: 100%; }

/* G6 global overrides (tooltip, minimap) */
:global(.g6-tooltip) {
  background: rgba(17, 28, 45, 0.88) !important;
  color: #fff !important;
  border-radius: 5px !important;
  padding: 7px 10px !important;
  font-size: 12px !important;
  box-shadow: 0 3px 12px rgba(0,0,0,0.2) !important;
  pointer-events: none !important;
  border: none !important;
}
:global(.g6-minimap) {
  border-radius: 6px !important;
  overflow: hidden !important;
  box-shadow: 0 2px 8px rgba(0,0,0,0.12) !important;
  border: 1px solid rgba(196,197,217,0.3) !important;
}

.graph-overlay {
  position: absolute; inset: 0;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  background: rgba(248,249,251,0.88);
  z-index: 10;
  font-size: 14px; color: var(--text-secondary, #64748b);
  backdrop-filter: blur(2px);
}
.graph-overlay p { font-size: 12px; color: var(--text-tertiary, #94a3b8); margin: 0; }
.graph-error { color: #e54b4b; }

.graph-spinner {
  width: 28px; height: 28px;
  border: 3px solid rgba(0, 114, 239, 0.15);
  border-top-color: #0072EF;
  border-radius: 50%;
  animation: spin 0.75s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

/* Detail panel */
.graph-detail-panel {
  width: 280px; flex-shrink: 0;
  border-left: 1px solid var(--border-default, rgba(196,197,217,0.2));
  background: var(--surface-container, #fff);
  overflow-y: auto; padding: 14px 14px 20px;
  display: flex; flex-direction: column; gap: 8px;
}
.dp-head { display: flex; align-items: center; justify-content: space-between; }
.dp-node-badge {
  font-size: 11px; font-weight: 600; color: #fff;
  padding: 2px 8px; border-radius: 10px;
}
.dp-close {
  background: none; border: none; color: var(--text-secondary, #64748b);
  cursor: pointer; font-size: 14px; padding: 2px 6px; border-radius: 3px;
}
.dp-close:hover { background: var(--surface-variant, #f0f3f8); }
.dp-name { font-size: 16px; font-weight: 700; color: var(--text-primary, #111c2d); word-break: break-all; }
.dp-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.dp-action-btn {
  font-size: 11px; padding: 3px 8px; border-radius: 4px;
  border: 1px solid var(--border-default, rgba(196,197,217,0.35));
  background: var(--surface-container-lowest, #fff);
  color: var(--text-secondary, #4f6382);
  cursor: pointer; transition: all 0.15s;
}
.dp-action-btn:hover { background: #0037d0; color: #fff; border-color: #0037d0; }
.dp-action-btn.dp-action-primary {
  background: #f0fdf4; color: #15803d; border-color: #86efac; font-weight: 600;
}
.dp-action-btn.dp-action-primary:hover { background: #15803d; color: #fff; border-color: #15803d; }
.dp-action-btn.dp-action-secondary {
  background: #eff6ff; color: #1e40af; border-color: #93c5fd; font-weight: 500;
}
.dp-action-btn.dp-action-secondary:hover { background: #1e40af; color: #fff; border-color: #1e40af; }
.dp-summary { font-size: 12px; color: var(--text-secondary, #64748b); }
.dp-tags { display: flex; gap: 5px; flex-wrap: wrap; }
.dp-tag { font-size: 11px; padding: 1px 7px; border-radius: 10px; background: var(--surface-variant, #eef2f9); color: var(--text-secondary, #4f6382); }
.dp-section-title {
  font-size: 11px; font-weight: 700; color: var(--text-secondary, #8896a8);
  text-transform: uppercase; letter-spacing: 0.04em;
  margin-top: 6px; padding-bottom: 4px;
  border-bottom: 1px solid var(--border-default, rgba(196,197,217,0.15));
}
.dp-empty { font-size: 12px; color: var(--text-tertiary, #94a3b8); }
.dp-loading { font-size: 12px; color: var(--text-secondary, #64748b); }
.dp-edges { display: flex; flex-direction: column; gap: 4px; }
.dp-edge-item {
  display: flex; align-items: center; gap: 5px;
  font-size: 12px; padding: 4px 6px; border-radius: 4px;
  background: var(--surface-variant, #f5f7fb);
}
.dp-edge-clickable { cursor: pointer; transition: background 0.15s; }
.dp-edge-clickable:hover { background: rgba(0, 55, 208, 0.08); }
.dp-edge-dir { font-size: 14px; font-weight: 700; width: 16px; flex-shrink: 0; }
.dp-edge-dir.out { color: #0072EF; }
.dp-edge-dir.in  { color: #2BB5A0; }
.dp-edge-label { color: var(--text-secondary, #4f6382); flex-shrink: 0; }
.dp-edge-node { flex: 1; color: var(--text-primary, #111c2d); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dp-verified { color: #28a745; font-weight: 700; }
.dp-sub-section { margin-top: 6px; }
.dp-sub-title { font-size: 11px; color: var(--text-secondary, #8896a8); margin-bottom: 4px; }
.dp-task-item { font-size: 12px; padding: 3px 0; }
.dp-link { cursor: pointer; transition: color 0.15s; }
.dp-link:hover { color: #0037d0; }
.dp-task-status { font-size: 8px; }
.dp-task-status.done,.dp-task-status.completed { color: #28a745; }
.dp-task-status.in_progress { color: #ffc107; }
.dp-task-status.pending { color: #94a3b8; }
.dp-evidence-item { font-size: 12px; padding: 3px 0; color: var(--text-primary, #111c2d); }
.dp-hint { margin-top: auto; font-size: 11px; color: var(--text-tertiary, #94a3b8); text-align: center; padding-top: 10px; }

/* Legend */
.graph-legend {
  display: flex; align-items: center; gap: 14px;
  padding: 6px 14px;
  background: var(--surface-container, #fff);
  border-top: 1px solid var(--border-default, rgba(196,197,217,0.18));
  overflow-x: auto; flex-shrink: 0;
}
.legend-item { display: flex; align-items: center; gap: 5px; font-size: 11px; color: var(--text-secondary, #64748b); white-space: nowrap; }
.legend-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
.legend-sep { width: 1px; height: 16px; background: var(--border-default, rgba(196,197,217,0.25)); margin: 0 2px; }
.legend-edge { display: inline-block; width: 24px; height: 2px; vertical-align: middle; }
.legend-edge-solid { background: #5B8FF9; }
.legend-edge-dashed {
  background: repeating-linear-gradient(90deg, #AAB2C0 0, #AAB2C0 4px, transparent 4px, transparent 7px);
}
.legend-edge-asset {
  background: repeating-linear-gradient(90deg, #FF8C00 0, #FF8C00 6px, transparent 6px, transparent 10px);
}
.legend-dot-outline { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; background: transparent; box-sizing: border-box; }

/* Add Edge Dialog */
.g-mask {
  position: fixed; inset: 0;
  background: rgba(0,0,0,0.35);
  z-index: 1000;
  display: flex; align-items: center; justify-content: center;
}
.g-dialog {
  background: var(--surface-container-lowest, #fff);
  border-radius: 8px;
  box-shadow: 0 8px 32px rgba(0,0,0,0.18);
  width: clamp(320px, 90vw, 480px);
  max-height: 90vh;
  overflow-y: auto;
  display: flex; flex-direction: column;
}
.g-dialog-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border-default, rgba(196,197,217,0.2));
  font-size: 15px; font-weight: 700; color: var(--text-primary, #111c2d);
}
.g-dialog-body { padding: 18px; display: flex; flex-direction: column; gap: 12px; }
.g-form-row { display: flex; flex-direction: column; gap: 4px; }
.g-form-row label { font-size: 12px; color: var(--text-secondary, #4f6382); font-weight: 500; }
.g-form-row label em { color: #e54b4b; font-style: normal; }
.g-form-row select,
.g-form-row input[type="text"],
.g-form-row input[type="number"] {
  padding: 7px 10px;
  border: 1px solid var(--border-default, rgba(196,197,217,0.35));
  border-radius: 5px;
  font-size: 13px; color: var(--text-primary, #111c2d);
  background: var(--surface-container-lowest, #fff);
  outline: none; transition: border-color 0.15s;
}
.g-form-row select:focus,
.g-form-row input:focus { border-color: #0037d0; box-shadow: 0 0 0 2px rgba(0, 55, 208, 0.12); }

/* Validation error state */
.g-form-row.has-error select,
.g-form-row.has-error input { border-color: #e54b4b; }
.g-form-row.has-error label { color: #e54b4b; }
.g-form-row-check label { display: flex; align-items: center; gap: 7px; cursor: pointer; font-size: 13px; color: var(--text-primary, #111c2d); }
.g-dialog-foot {
  display: flex; justify-content: flex-end; gap: 8px;
  padding: 12px 18px;
  border-top: 1px solid var(--border-default, rgba(196,197,217,0.2));
}

/* Toast */
.graph-toast {
  position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
  background: rgba(17, 28, 45, 0.88); color: #fff;
  padding: 9px 18px; border-radius: 20px;
  font-size: 13px; z-index: 2000; white-space: nowrap;
  box-shadow: 0 4px 16px rgba(0,0,0,0.2); pointer-events: none;
}

/* Transitions */
.panel-slide-enter-active, .panel-slide-leave-active { transition: all 0.22s ease; }
.panel-slide-enter-from, .panel-slide-leave-to { opacity: 0; transform: translateX(20px); }
.toast-fade-enter-active, .toast-fade-leave-active { transition: opacity 0.25s; }
.toast-fade-enter-from, .toast-fade-leave-to { opacity: 0; }

/* ═══ V100 Judicial-grade Enhancements ═══ */

/* Dimension filter selects */
.gt-select-sm { max-width: 110px; font-size: 11px; padding: 3px 6px; }

/* Detail panel: judicial info */
.dp-judicial-info { display: flex; flex-direction: column; gap: 4px; margin: 8px 0 6px; padding: 8px; background: var(--surface-variant, #f5f7fb); border-radius: 6px; border: 1px solid var(--border-default, rgba(196,197,217,0.18)); }
.dp-info-row { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.dp-info-row.dp-info-full { flex-direction: column; align-items: flex-start; gap: 2px; }
.dp-info-label { color: var(--text-tertiary, #8896a8); min-width: 56px; flex-shrink: 0; font-size: 11px; }
.dp-info-value { color: var(--text-primary, #111c2d); font-size: 12px; }
.dp-role-badge { display: inline-block; padding: 1px 8px; border-radius: 3px; font-size: 11px; font-weight: 600; }
.dp-role-badge.role-debtor { background: #FFF1F0; color: #CF1322; border: 1px solid #FFCCC7; }
.dp-role-badge.role-applicant { background: #E6F7FF; color: #0050B3; border: 1px solid #91D5FF; }
.dp-role-badge.role-guarantor { background: #FFF7E6; color: #D46B08; border: 1px solid #FFD591; }
.dp-role-badge.role-third_party { background: #F6FFED; color: #389E0D; border: 1px solid #B7EB8F; }
.dp-role-badge.role-assistant { background: #F9F0FF; color: #531DAB; border: 1px solid #D3ADF7; }
.dp-value-amount { color: #E54B4B; font-weight: 600; font-size: 13px; }
.dp-prop-desc { color: #586579; font-size: 11px; line-height: 1.5; word-break: break-all; }
.dp-data-source { color: #8896a8; font-size: 11px; }
.exec-frozen { color: #1890FF; font-weight: 600; }
.exec-pending { color: #FAAD14; }
.exec-auction { color: #E54B4B; font-weight: 600; }
.exec-disposed { color: #28A745; }
.exec-seized { color: #CF1322; font-weight: 600; }

/* Relation table enhancements */
.rp-verified { color: #28a745; font-weight: 600; font-size: 11px; }
.rp-unverified { color: #FAAD14; font-size: 11px; }
.rp-col-date { font-size: 11px; color: var(--text-secondary, #586579); white-space: nowrap; }
.rp-col-legal { font-size: 11px; color: var(--text-secondary, #586579); max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: help; }

/* Legend shapes */
.legend-section-title { font-size: 10px; font-weight: 600; color: var(--text-tertiary, #8896a8); text-transform: uppercase; letter-spacing: 0.5px; }
.legend-shape { width: 12px; height: 12px; flex-shrink: 0; }
.legend-circle { border-radius: 50%; }
.legend-rect { border-radius: 2px; }
.legend-diamond { transform: rotate(45deg); width: 10px; height: 10px; border-radius: 1px; }
.legend-hexagon { clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%); }
.legend-triangle { clip-path: polygon(50% 0%, 100% 100%, 0% 100%); }
.legend-star { clip-path: polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%); }
.legend-edge { display: inline-block; width: 24px; height: 0; vertical-align: middle; }
.legend-edge-dotdash { border-bottom: 2.5px dashed #FF8C00 !important; background: repeating-linear-gradient(90deg, #FF8C00 0 8px, transparent 8px 11px, #FF8C00 11px 13px, transparent 13px 16px); height: 2.5px; border: none !important; }
</style>
