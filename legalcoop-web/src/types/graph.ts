/**
 * Graph API types matching backend DTOs per docs/04-openapi.yaml.
 * Field keys match frozen DTO contract.
 */

export interface GraphMeta {
  caseId: string
  stageCode: string
  generatedAt: string  // was snapshotTime — fixed per openapi.yaml L215
  partial: boolean
}

export interface NodeDTO {
  id: string
  type: string  // SUBJECT, PERSON, COMPANY, BANK, REAL_ESTATE, VEHICLE, ASSET, CLUE, EVENT, etc.
  label: string
  tags: string[]
  status: string
  sensitive: boolean
  summary: string | null
  // V097 genesis graph — source differentiation
  sourceTable: 'subject' | 'clue' | 'ledger' | null
  execStatus: string | null
  estimatedValue: string | null
  // V100 — judicial-grade enrichment
  roleInCase: string | null
  idType: string | null
  idNo: string | null
  riskLevel: string | null
  subjectKind: string | null
  propertyDescription?: string | null
  holderName?: string | null
  dataSource?: string | null
  currency?: string | null
}

export interface EdgeDTO {
  id: string
  type: string
  source: string      // was sourceId — fixed per openapi.yaml L238
  target: string      // was targetId — fixed per openapi.yaml L239
  strength: string | null
  score: string | null
  sourceType: string | null
  attrs: Record<string, unknown> | null
  // V042 graph relation schema fields
  sharePercentage: number | null
  directionType: string       // DIRECTED | UNDIRECTED
  isVerified: boolean
  dataSource: string | null
  // V079 audit columns
  updatedAt: string | null
  updatedBy: string | null
  verifiedBy: string | null
  verifiedAt: string | null
  notes: string | null
  // V097 genesis graph — time & legal fields
  happenedAt: string | null
  legalBasis: string | null
  documentRef: string | null
  rightsType: string | null
  // V098 asset relation extras
  transferPrice: string | null
  transferCurrency: string | null
  expiryAt: string | null
}

/** Graph relation type dict entry (from __GRAPH__:SUBJECT_RELATION namespace) */
export interface RelationTypeDictEntry {
  code: string
  name: string
  directionType: 'DIRECTED' | 'UNDIRECTED'
  sharePercentageRequired: boolean
}

/** Asset ownership type dict entry (from __GRAPH__:ASSET_OWNERSHIP namespace) */
export interface AssetOwnershipDictEntry {
  code: string
  name: string
}

/** Response from GET /graph/dicts */
export interface GraphDictsDTO {
  subjectRelations: RelationTypeDictEntry[]
  assetOwnerships: AssetOwnershipDictEntry[]
}

/** Request body for POST /graph/edges */
export interface AddEdgeRequest {
  sourceId: string
  targetId: string
  relationType: string
  sharePercentage?: number | null
  dataSource?: string | null
  strength?: string
  isVerified?: boolean
  directionType?: string
}

/** Request body for PATCH /graph/edges/:edgeId */
export interface PatchEdgeRequest {
  sourceId?: string
  targetId?: string
  relationType?: string
  strengthCode?: string
  sharePercentage?: number | null
  directionType?: string
  isVerified?: boolean
  dataSource?: string | null
  notes?: string | null
  happenedAt?: string | null
  legalBasis?: string | null
  documentRef?: string | null
}

/** Request body for POST /graph/asset-edges */
export interface AddAssetEdgeRequest {
  sourceAssetId: string
  targetAssetId: string
  relationType: string
  rightsType?: string | null
  happenedAt?: string | null
  expiryAt?: string | null
  documentRef?: string | null
  legalBasis?: string | null
  transferPrice?: number | null
  transferCurrency?: string | null
  directionType?: string
  strengthCode?: string
  isVerified?: boolean
  dataSource?: string | null
  sourceType?: string
  notes?: string | null
}

/** Asset-to-asset relation type constants */
export const ASSET_RELATION_TYPES = {
  ASSET_TRANSFER: '流转',
  ASSET_COLLATERAL: '担保',
  ASSET_PLEDGE: '质押',
  ASSET_MORTGAGE: '抵押',
  ASSET_DERIVATIVE: '衍生',
  ASSET_COMMINGLED: '混同',
} as const

export type AssetRelationType = keyof typeof ASSET_RELATION_TYPES

/** Request body for POST /graph/edges/batch-verify */
export interface BatchVerifyRequest {
  edgeIds: string[]
  isVerified?: boolean
  notes?: string | null
}

/** Request body for POST /graph/edges/batch-delete */
export interface BatchDeleteRequest {
  edgeIds: string[]
}

export interface GraphDTO {
  meta: GraphMeta
  nodes: NodeDTO[]
  edges: EdgeDTO[]
}

export interface GraphDeltaDTO {
  deltaNodes: NodeDTO[]
  deltaEdges: EdgeDTO[]
}

export interface GraphExpandRequest {
  nodeId: string
  depth: number
  filters?: {
    includeTypes?: string[]
  }
}

export interface NodeEvidenceRef {
  id: string
  title: string
  evidence_type?: string
  status?: string
}

export interface NodeTaskRef {
  id: string
  title: string
  status?: string
}

export interface NodeDetailDTO {
  node: NodeDTO
  evidences: NodeEvidenceRef[]
  timeline: TimelineEntry[]
  tasks: NodeTaskRef[]
  actions: string[]
}

export interface TimelineEntry {
  id: string
  eventCode: string
  title: string
  happenedAt: string
}

export interface ApiResponse<T> {
  code: string
  message: string
  data: T
  requestId: string
}

/** Case list item — minimal fields from docs/15 §2.1 */
export interface CaseListItem {
  id: string
  caseNo: string
  caseName: string
  stageCode: string
  caseType: string
  principalAmount: number
  ownerUserId: string
  clientVisible: boolean
}
