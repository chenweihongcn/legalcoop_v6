import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { graphApi } from '../api'
import type {
  GraphDTO,
  NodeDetailDTO,
  GraphExpandRequest,
} from '../types/graph'

/**
 * Graph store — manages penetration graph state.
 * Per docs/10-penetration-graph-module.md and docs/16 (案件主链层).
 */
export const useGraphStore = defineStore('graph', () => {
  // State
  const loading = ref(false)
  const error = ref<string | null>(null)
  const graph = ref<GraphDTO | null>(null)
  const selectedNodeId = ref<string | null>(null)
  const nodeDetail = ref<NodeDetailDTO | null>(null)
  const expandHistory = ref<string[]>([])

  // Getters
  const nodes = computed(() => graph.value?.nodes ?? [])
  const edges = computed(() => graph.value?.edges ?? [])
  const meta = computed(() => graph.value?.meta ?? null)
  const nodeCount = computed(() => nodes.value.length)
  const edgeCount = computed(() => edges.value.length)

  const selectedNode = computed(() =>
    nodes.value.find(n => n.id === selectedNodeId.value) ?? null
  )

  // Actions

  /** Fetch full graph for a case */
  async function fetchGraph(caseId: string, mode = 'penetration', depth = 1) {
    loading.value = true
    error.value = null
    try {
      graph.value = await graphApi.getGraph(caseId, mode, depth)
      expandHistory.value = []
      selectedNodeId.value = null
      nodeDetail.value = null
    } catch (e: any) {
      error.value = e.response?.data?.message || e.message || '加载图谱失败'
      graph.value = null
    } finally {
      loading.value = false
    }
  }

  /** Expand a node — merge delta into current graph */
  async function expandNode(caseId: string, request: GraphExpandRequest) {
    loading.value = true
    error.value = null
    try {
      const delta = await graphApi.expandGraph(caseId, request)
      if (graph.value) {
        // Merge delta nodes (avoid duplicates)
        const existingIds = new Set(graph.value.nodes.map(n => n.id))
        for (const n of delta.deltaNodes) {
          if (!existingIds.has(n.id)) {
            graph.value.nodes.push(n)
          }
        }
        // Merge delta edges (avoid duplicates)
        const existingEdgeIds = new Set(graph.value.edges.map(e => e.id))
        for (const e of delta.deltaEdges) {
          if (!existingEdgeIds.has(e.id)) {
            graph.value.edges.push(e)
          }
        }
      }
      expandHistory.value.push(request.nodeId)
    } catch (e: any) {
      error.value = e.response?.data?.message || e.message || '展开节点失败'
    } finally {
      loading.value = false
    }
  }

  /** Fetch node detail */
  async function fetchNodeDetail(caseId: string, nodeId: string) {
    loading.value = true
    error.value = null
    selectedNodeId.value = nodeId
    try {
      nodeDetail.value = await graphApi.getNodeDetail(caseId, nodeId)
    } catch (e: any) {
      error.value = e.response?.data?.message || e.message || '加载节点详情失败'
      nodeDetail.value = null
    } finally {
      loading.value = false
    }
  }

  function selectNode(nodeId: string | null) {
    selectedNodeId.value = nodeId
    if (!nodeId) nodeDetail.value = null
  }

  function $reset() {
    graph.value = null
    selectedNodeId.value = null
    nodeDetail.value = null
    expandHistory.value = []
    error.value = null
    loading.value = false
  }

  return {
    loading, error, graph, selectedNodeId, nodeDetail, expandHistory,
    nodes, edges, meta, nodeCount, edgeCount, selectedNode,
    fetchGraph, expandNode, fetchNodeDetail, selectNode, $reset,
  }
})
