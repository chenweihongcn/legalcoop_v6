export type CaseHandlingStatusCode =
  | "STARTING"
  | "PROCESSING"
  | "STALLED"
  | "PAUSED"
  | "HANDLING_TERMINATED"
  | "COMPLETED"
  | "ARCHIVED";

/** lifecycle_status → 前端 tab code 映射（含旧值兼容） */
const LIFECYCLE_TO_TAB: Record<string, CaseHandlingStatusCode> = {
  STARTING: "STARTING",
  PROCESSING: "PROCESSING",
  STALLED: "STALLED",
  PAUSED: "PAUSED",
  HANDLING_TERMINATED: "HANDLING_TERMINATED",
  COMPLETED: "COMPLETED",
  ARCHIVED: "ARCHIVED",

  // legacy compatibility
  INTAKE_REVIEWING: "STARTING",
  INTAKE_REVIEW: "STARTING",
  PENDING_SIGN_OR_ACCEPT: "STARTING",
  IN_PROGRESS: "PROCESSING",
  SUSPENDED: "PAUSED",
  HOLD: "PAUSED",
  MANDATE_TERMINATED: "HANDLING_TERMINATED",
  TERMINATED_MANDATE: "HANDLING_TERMINATED",
  CANCELLED_MANDATE: "HANDLING_TERMINATED",
  CLOSURE_PENDING_ARCHIVE: "COMPLETED",
  CLOSED: "COMPLETED",
};

const STATUS_LABELS: Record<CaseHandlingStatusCode, string> = {
  STARTING: "启动中",
  PROCESSING: "办理中",
  STALLED: "停滞中",
  PAUSED: "暂停办理",
  HANDLING_TERMINATED: "终止办理",
  COMPLETED: "已办结",
  ARCHIVED: "已归档",
};

const MAIN_STATUS_LABELS: Record<string, string> = {
  PRE_PROCEDURE_NOT_STARTED: "诉前程序未启动",
  PRE_PROCEDURE_ONGOING: "诉前程序进行中",
  PRE_EXECUTION: "执前程序",
  EXECUTION_APPLICATION: "申请执行",
  FIRST_ENFORCEMENT: "首次执行",
  POST_TERMINATION_THIS_TIME_MANAGING: "终本本次执行管理",
  RESTORED_ENFORCEMENT: "恢复执行",
  POST_TERMINATED_EXECUTION: "终结本次执行",
};

const MAIN_STATUS_TO_TAB: Record<string, CaseHandlingStatusCode> = {
  PRE_PROCEDURE_NOT_STARTED: "STARTING",
  PRE_PROCEDURE_ONGOING: "PROCESSING",
  PRE_EXECUTION: "PROCESSING",
  EXECUTION_APPLICATION: "PROCESSING",
  FIRST_ENFORCEMENT: "PROCESSING",
  POST_TERMINATION_THIS_TIME_MANAGING: "PROCESSING",
  RESTORED_ENFORCEMENT: "PROCESSING",
  POST_TERMINATED_EXECUTION: "PROCESSING",
};

const STATUS_FILTER_CODES: Record<CaseHandlingStatusCode, string[]> = {
  STARTING: [],
  PROCESSING: ["IN_EXECUTION", "SETTLEMENT", "RESUMED_EXEC", "INVESTIGATE", "EXECUTE", "ENFORCE", "SETTLE", "PAUSED", "SUSPENDED", "HOLD"],
  STALLED: [],
  PAUSED: ["PAUSED", "SUSPENDED", "HOLD"],
  HANDLING_TERMINATED: ["WITHDRAWN", "TERMINATED_MANDATE", "CANCELLED_MANDATE"],
  COMPLETED: ["EXEC_COMPLETED", "CLOSED"],
  ARCHIVED: ["ARCHIVED"],
};

const LEGACY_STAGE_TO_STATUS: Record<string, CaseHandlingStatusCode> = {
  IN_EXECUTION: "PROCESSING",
  SETTLEMENT: "PROCESSING",
  RESUMED_EXEC: "PROCESSING",
  INVESTIGATE: "PROCESSING",
  EXECUTE: "PROCESSING",
  ENFORCE: "PROCESSING",
  SETTLE: "PROCESSING",
  PAUSED: "PAUSED",
  SUSPENDED: "PAUSED",
  HOLD: "PAUSED",
  WITHDRAWN: "HANDLING_TERMINATED",
  TERMINATED_MANDATE: "HANDLING_TERMINATED",
  CANCELLED_MANDATE: "HANDLING_TERMINATED",
  EXEC_COMPLETED: "COMPLETED",
  CLOSED: "COMPLETED",
  ARCHIVED: "ARCHIVED",
};

export const CASE_HANDLING_STATUSES = (
  [
    { code: "STARTING", label: STATUS_LABELS.STARTING },
    { code: "PROCESSING", label: STATUS_LABELS.PROCESSING },
    { code: "STALLED", label: STATUS_LABELS.STALLED },
    { code: "PAUSED", label: STATUS_LABELS.PAUSED },
    { code: "HANDLING_TERMINATED", label: STATUS_LABELS.HANDLING_TERMINATED },
    { code: "COMPLETED", label: STATUS_LABELS.COMPLETED },
    { code: "ARCHIVED", label: STATUS_LABELS.ARCHIVED },
  ] as const
);

/**
 * 判断优先级：
 * 1. 若后端已给 handlingStatus → 直接使用
 * 2. 若有 lifecycleStatus → 直接映射（含旧值兼容）
 * 3. 否则 fallback：status/stageCode/mainStatusCode 兼容旧逻辑
 */
export function toCaseHandlingStatus(
  stageCode: string,
  status?: string,
  mainStatusCode?: string,
  lifecycleStatus?: string,
  handlingStatus?: string,
): CaseHandlingStatusCode {
  const handling = String(handlingStatus || "").toUpperCase();
  if (handling && LIFECYCLE_TO_TAB[handling]) return LIFECYCLE_TO_TAB[handling];

  // 兼容源：lifecycle_status
  const lifecycle = String(lifecycleStatus || "").toUpperCase();
  if (lifecycle && LIFECYCLE_TO_TAB[lifecycle]) return LIFECYCLE_TO_TAB[lifecycle];

  // Legacy fallback
  const s = String(status || "").toUpperCase();
  if (s === "PENDING_REVIEW") return "STARTING";
  if (s === "SUSPENDED" || s === "PAUSED") return "PAUSED";
  if (s === "CANCELLED" || s === "TERMINATED") return "HANDLING_TERMINATED";
  if (s === "CLOSED") return "COMPLETED";

  const normalized = String(stageCode || "").toUpperCase();
  if (normalized === "CLOSED" || normalized === "EXEC_COMPLETED") return "COMPLETED";
  if (normalized === "ARCHIVED") return "ARCHIVED";
  if ((STATUS_LABELS as Record<string, string>)[normalized]) return normalized as CaseHandlingStatusCode;
  if (LEGACY_STAGE_TO_STATUS[normalized]) return LEGACY_STAGE_TO_STATUS[normalized];

  const main = String(mainStatusCode || "").toUpperCase();
  if (main && MAIN_STATUS_TO_TAB[main]) return MAIN_STATUS_TO_TAB[main];
  return "PROCESSING";
}

export function getCaseHandlingStatusLabel(
  stageCode: string,
  status?: string,
  mainStatusCode?: string,
  lifecycleStatus?: string,
  handlingStatus?: string,
  handlingStatusLabel?: string,
): string {
  if (handlingStatusLabel) return handlingStatusLabel;
  const code = toCaseHandlingStatus(stageCode, status, mainStatusCode, lifecycleStatus, handlingStatus);
  return STATUS_LABELS[code];
}

export function getMainStatusLabel(mainStatusCode?: string): string {
  const main = String(mainStatusCode || "").toUpperCase();
  return MAIN_STATUS_LABELS[main] || main || "";
}

/** Resolve a CaseHandlingStatusCode directly to its Chinese label */
export function getStatusLabel(code: CaseHandlingStatusCode | string): string {
  return (STATUS_LABELS as Record<string, string>)[code] || code;
}

export interface StatusFilterResult {
  statusFilter?: string;
  stageCodes?: string[];
}

/** Tab code → lifecycle_status filter value 映射 */
const TAB_TO_LIFECYCLE: Record<string, string> = {
  STARTING: "STARTING",
  PROCESSING: "PROCESSING",
  STALLED: "STALLED",
  PAUSED: "PAUSED",
  HANDLING_TERMINATED: "HANDLING_TERMINATED",
  COMPLETED: "COMPLETED",
  ARCHIVED: "ARCHIVED",
};

export function getStatusFilterParams(statusCode: string): StatusFilterResult {
  const normalized = String(statusCode || "").toUpperCase();
  const lifecycleVal = TAB_TO_LIFECYCLE[normalized];
  if (lifecycleVal) {
    return { statusFilter: lifecycleVal };
  }
  return {};
}

/** @deprecated use getStatusFilterParams instead */
export function getStageCodesForStatusFilter(statusCode: string): string[] {
  const normalized = String(statusCode || "").toUpperCase();
  if ((STATUS_FILTER_CODES as Record<string, string[]>)[normalized]) {
    return STATUS_FILTER_CODES[normalized as CaseHandlingStatusCode];
  }
  if ((LEGACY_STAGE_TO_STATUS as Record<string, CaseHandlingStatusCode>)[normalized]) {
    return [normalized];
  }
  return [];
}
