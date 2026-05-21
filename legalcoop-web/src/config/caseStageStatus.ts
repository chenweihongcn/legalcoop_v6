export type CaseHandlingStatusCode =
  | "INTAKE_REVIEWING"
  | "PENDING_SIGN_OR_ACCEPT"
  | "PROCESSING"
  | "CLOSURE_PENDING_ARCHIVE"
  | "ARCHIVED";

/** lifecycle_status → 前端 tab code 映射（含旧值兼容） */
const LIFECYCLE_TO_TAB: Record<string, CaseHandlingStatusCode> = {
  INTAKE_REVIEWING: "INTAKE_REVIEWING",
  PENDING_SIGN_OR_ACCEPT: "PENDING_SIGN_OR_ACCEPT",
  PROCESSING: "PROCESSING",
  CLOSURE_PENDING_ARCHIVE: "CLOSURE_PENDING_ARCHIVE",
  ARCHIVED: "ARCHIVED",

  // legacy compatibility
  INTAKE_REVIEW: "INTAKE_REVIEWING",
  IN_PROGRESS: "PROCESSING",
  PAUSED: "PROCESSING",
  MANDATE_TERMINATED: "CLOSURE_PENDING_ARCHIVE",
  CLOSED: "CLOSURE_PENDING_ARCHIVE",
};

const STATUS_LABELS: Record<CaseHandlingStatusCode, string> = {
  INTAKE_REVIEWING: "收案研判中",
  PENDING_SIGN_OR_ACCEPT: "待确认接案",
  PROCESSING: "办理中",
  CLOSURE_PENDING_ARCHIVE: "办结待归档",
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
  PRE_PROCEDURE_NOT_STARTED: "INTAKE_REVIEWING",
  PRE_PROCEDURE_ONGOING: "PENDING_SIGN_OR_ACCEPT",
  PRE_EXECUTION: "PROCESSING",
  EXECUTION_APPLICATION: "PROCESSING",
  FIRST_ENFORCEMENT: "PROCESSING",
  POST_TERMINATION_THIS_TIME_MANAGING: "PROCESSING",
  RESTORED_ENFORCEMENT: "PROCESSING",
  POST_TERMINATED_EXECUTION: "CLOSURE_PENDING_ARCHIVE",
};

const STATUS_FILTER_CODES: Record<CaseHandlingStatusCode, string[]> = {
  INTAKE_REVIEWING: [],
  PENDING_SIGN_OR_ACCEPT: [],
  PROCESSING: ["IN_EXECUTION", "SETTLEMENT", "RESUMED_EXEC", "INVESTIGATE", "EXECUTE", "ENFORCE", "SETTLE", "PAUSED", "SUSPENDED", "HOLD"],
  CLOSURE_PENDING_ARCHIVE: ["WITHDRAWN", "TERMINATED_MANDATE", "CANCELLED_MANDATE"],
  ARCHIVED: ["EXEC_COMPLETED", "CLOSED", "ARCHIVED"],
};

const LEGACY_STAGE_TO_STATUS: Record<string, CaseHandlingStatusCode> = {
  IN_EXECUTION: "PROCESSING",
  SETTLEMENT: "PROCESSING",
  RESUMED_EXEC: "PROCESSING",
  INVESTIGATE: "PROCESSING",
  EXECUTE: "PROCESSING",
  ENFORCE: "PROCESSING",
  SETTLE: "PROCESSING",
  PAUSED: "PROCESSING",
  SUSPENDED: "PROCESSING",
  HOLD: "PROCESSING",
  WITHDRAWN: "CLOSURE_PENDING_ARCHIVE",
  TERMINATED_MANDATE: "CLOSURE_PENDING_ARCHIVE",
  CANCELLED_MANDATE: "CLOSURE_PENDING_ARCHIVE",
  EXEC_COMPLETED: "ARCHIVED",
  CLOSED: "ARCHIVED",
  ARCHIVED: "ARCHIVED",
};

export const CASE_HANDLING_STATUSES = (
  [
    { code: "INTAKE_REVIEWING", label: STATUS_LABELS.INTAKE_REVIEWING },
    { code: "PENDING_SIGN_OR_ACCEPT", label: STATUS_LABELS.PENDING_SIGN_OR_ACCEPT },
    { code: "PROCESSING", label: STATUS_LABELS.PROCESSING },
    { code: "CLOSURE_PENDING_ARCHIVE", label: STATUS_LABELS.CLOSURE_PENDING_ARCHIVE },
    { code: "ARCHIVED", label: STATUS_LABELS.ARCHIVED },
  ] as const
);

/**
 * 判断优先级：
 * 1. 若有 mainStatusCode → 直接映射
 * 2. 若有 lifecycleStatus → 直接映射（含旧值兼容）
 * 2. 否则 fallback：status === 'PENDING_REVIEW' → PENDING_SIGN_OR_ACCEPT 等旧逻辑
 */
export function toCaseHandlingStatus(stageCode: string, status?: string, mainStatusCode?: string, lifecycleStatus?: string): CaseHandlingStatusCode {
  const main = String(mainStatusCode || "").toUpperCase();
  if (main && MAIN_STATUS_TO_TAB[main]) return MAIN_STATUS_TO_TAB[main];

  // 兼容源：lifecycle_status
  if (lifecycleStatus && LIFECYCLE_TO_TAB[lifecycleStatus]) return LIFECYCLE_TO_TAB[lifecycleStatus];

  // Legacy fallback
  const s = String(status || "").toUpperCase();
  if (s === "PENDING_REVIEW") return "PENDING_SIGN_OR_ACCEPT";
  if (s === "CLOSED") return "ARCHIVED";

  const normalized = String(stageCode || "").toUpperCase();
  if (normalized === "CLOSED" || normalized === "ARCHIVED" || normalized === "EXEC_COMPLETED") return "ARCHIVED";
  if ((STATUS_LABELS as Record<string, string>)[normalized]) return normalized as CaseHandlingStatusCode;
  return LEGACY_STAGE_TO_STATUS[normalized] || "PROCESSING";
}

export function getCaseHandlingStatusLabel(stageCode: string, status?: string, mainStatusCode?: string, lifecycleStatus?: string): string {
  const main = String(mainStatusCode || "").toUpperCase();
  if (main && MAIN_STATUS_LABELS[main]) return MAIN_STATUS_LABELS[main];
  const code = toCaseHandlingStatus(stageCode, status, mainStatusCode, lifecycleStatus);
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
  INTAKE_REVIEWING: "INTAKE_REVIEWING",
  PENDING_SIGN_OR_ACCEPT: "PENDING_SIGN_OR_ACCEPT",
  PROCESSING: "PROCESSING",
  CLOSURE_PENDING_ARCHIVE: "CLOSURE_PENDING_ARCHIVE",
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
