/**
 * 案件首页总览 / 团队总览 — API 层
 * Dashboard API：五层聚合数据 + 高优清单 + 风险告警 + 待拍板
 */
import apiClient from './client'
import type {
  DashboardOverview,
  ScaleMetrics,
  StructureMetrics,
  OperationsMetrics,
  RiskMetrics,
  ResultsMetrics,
  DecisionItem,
  HighPriorityItem,
  RiskAlert,
  WorkloadItem,
  RecoveryTrend,
} from '../types/dashboard'

interface ApiRes<T> { code: number; data: T; message?: string }

// ═══════════════════════════════════════════
// 总览聚合
// ═══════════════════════════════════════════

export const dashboardApi = {
  /** 获取总览聚合数据（五层 + 高优 + 待拍板） */
  async getOverview(): Promise<DashboardOverview> {
    const res = await apiClient.get<ApiRes<DashboardOverview>>('/api/tenant/dashboard/overview')
    return res.data.data
  },

  /** 规模层指标 */
  async getScale(): Promise<ScaleMetrics> {
    const res = await apiClient.get<ApiRes<ScaleMetrics>>('/api/tenant/dashboard/scale')
    return res.data.data
  },

  /** 结构层指标 */
  async getStructure(): Promise<StructureMetrics> {
    const res = await apiClient.get<ApiRes<StructureMetrics>>('/api/tenant/dashboard/structure')
    return res.data.data
  },

  /** 运行层指标 */
  async getOperations(): Promise<OperationsMetrics> {
    const res = await apiClient.get<ApiRes<OperationsMetrics>>('/api/tenant/dashboard/operations')
    return res.data.data
  },

  /** 风险层 */
  async getRisk(): Promise<RiskMetrics> {
    const res = await apiClient.get<ApiRes<RiskMetrics>>('/api/tenant/dashboard/risk')
    return res.data.data
  },

  /** 结果层 */
  async getResults(): Promise<ResultsMetrics> {
    const res = await apiClient.get<ApiRes<ResultsMetrics>>('/api/tenant/dashboard/results')
    return res.data.data
  },
}

// ═══════════════════════════════════════════
// 高优先级清单
// ═══════════════════════════════════════════

export const dashboardHighPriorityApi = {
  /** 高优先级事项列表 */
  async list(params?: { limit?: number }): Promise<HighPriorityItem[]> {
    const res = await apiClient.get<ApiRes<HighPriorityItem[]>>(
      '/api/tenant/dashboard/high-priority',
      { params },
    )
    return res.data.data
  },
}

// ═══════════════════════════════════════════
// 风险告警
// ═══════════════════════════════════════════

export const dashboardAlertApi = {
  /** 风险告警列表 */
  async list(params?: {
    level?: string
    category?: string
    limit?: number
  }): Promise<RiskAlert[]> {
    const res = await apiClient.get<ApiRes<RiskAlert[]>>(
      '/api/tenant/dashboard/alerts',
      { params },
    )
    return res.data.data
  },
}

// ═══════════════════════════════════════════
// 待拍板事项（负责人）
// ═══════════════════════════════════════════

export const dashboardDecisionApi = {
  /** 待拍板事项列表 */
  async list(): Promise<DecisionItem[]> {
    const res = await apiClient.get<ApiRes<DecisionItem[]>>('/api/tenant/dashboard/decisions')
    return res.data.data
  },
}

// ═══════════════════════════════════════════
// 团队负载
// ═══════════════════════════════════════════

export const dashboardWorkloadApi = {
  /** 团队负载分布 */
  async list(): Promise<WorkloadItem[]> {
    const res = await apiClient.get<ApiRes<WorkloadItem[]>>('/api/tenant/dashboard/workload')
    return res.data.data
  },
}

// ═══════════════════════════════════════════
// 回收趋势
// ═══════════════════════════════════════════

export const dashboardTrendApi = {
  /** 近N月回收趋势 */
  async list(params?: { months?: number }): Promise<RecoveryTrend[]> {
    const res = await apiClient.get<ApiRes<RecoveryTrend[]>>(
      '/api/tenant/dashboard/trends',
      { params },
    )
    return res.data.data
  },
}
