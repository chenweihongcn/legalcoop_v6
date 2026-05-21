export const CASE_IMPORT_TEMPLATE_VERSION = "2026-05-09";
export const CASE_IMPORT_MAX_FILE_SIZE = 5 * 1024 * 1024;
export const CASE_IMPORT_MAX_ROWS = 500;
export const CASE_IMPORT_ALLOWED_EXTENSIONS = ["xls", "xlsx"];

const AGENCY_SCOPE_OPTIONS = ["全流程代理", "阶段代理", "事项代理"];
const BASE_STATUS_OPTIONS = ["有执行依据", "无执行依据"];
const AGENCY_STAGE_OPTIONS = [
  "诉前程序未启动",
  "诉前程序进行中",
  "执前程序",
  "申请执行",
  "首次执行",
  "终本本次执行管理",
  "恢复执行",
  "终结本次执行"
];
const CASE_CATEGORY_OPTIONS = ["执行案件", "诉讼及执行案件", "仲裁及执行案件", "非诉及执行案件"];
const RISK_LEVEL_OPTIONS = ["高", "中", "低"];
const EMPTY_PLACEHOLDER_VALUES = ["未知", "无", "未详", "待补", "暂无", "N/A", "NA", "-", "--", "/"];

export const CASE_IMPORT_TEMPLATE_FIELDS = [
  {
    key: "externalCaseNo",
    label: "案件编号",
    required: false,
    description: "可填写原台账编号或外部编号，便于后续核对",
    example: "LJ-2026-001"
  },
  {
    key: "caseCategory",
    label: "案件类别",
    required: false,
    description: "可留空；空白时使用本次导入设置中的案件类别",
    options: CASE_CATEGORY_OPTIONS,
    example: "执行案件"
  },
  {
    key: "clientGroup",
    label: "委托人姓名或名称",
    required: true,
    description: "支持多个主体，统一使用中文分号或英文分号分隔",
    example: "张三；李四；温州某公司"
  },
  {
    key: "clientIdentityGroup",
    label: "委托人公民身份号码或社会统一信用代码",
    required: false,
    description: "与委托人名称按顺序对应；数量不足时可留空",
    example: "3303XXXXXXXXXXXXXX；9133XXXXXXXXXXXXXX"
  },
  {
    key: "respondentGroup",
    label: "对方当事人姓名或名称",
    required: true,
    description: "支持多个主体，统一使用中文分号或英文分号分隔",
    example: "张三；李四；温州某公司"
  },
  {
    key: "respondentIdentityGroup",
    label: "对方当事人公民身份号码或社会统一信用代码",
    required: false,
    description: "与对方当事人名称按顺序对应；数量不足时可留空",
    example: "3303XXXXXXXXXXXXXX；9133XXXXXXXXXXXXXX"
  },
  {
    key: "causeCode",
    label: "案由",
    required: true,
    description: "优先填写常用案由名称；无法匹配时按填写内容保留",
    example: "民间借贷纠纷"
  },
  {
    key: "caseName",
    label: "案件名称",
    required: false,
    description: "可留空；空白时会按委托人、对方当事人和案由自动生成",
    example: "张三与李四民间借贷纠纷案"
  },
  {
    key: "executionBasisType",
    label: "执行依据种类",
    required: false,
    description: "例如民事判决书、民事调解书、民事裁定书等",
    example: "民事判决书"
  },
  {
    key: "executionBasisNo",
    label: "执行依据文号",
    required: false,
    description: "按文本填写，保留完整文号",
    example: "(2024)浙0302民初15002号"
  },
  {
    key: "executionBasisOrg",
    label: "执行依据作出机构",
    required: false,
    description: "通常为法院或仲裁机构名称",
    example: "鹿城区人民法院"
  },
  {
    key: "executionBasisDate",
    label: "执行依据作出时间",
    required: false,
    description: "建议填写 yyyy/mm/dd；7 位数字日期会自动补齐，异常值会提示核对",
    example: "2025/05/22"
  },
  {
    key: "performanceDueDays",
    label: "执行依据确定的履行期限（单位：日）",
    required: false,
    description: "纯数字；例如 10 表示十日内履行",
    example: "10"
  },
  {
    key: "debtAmountRaw",
    label: "执行依据确定的债权金额（本金部分）",
    required: false,
    description: "优先填写单个本金金额；如一格中含多笔金额，预检会提醒核对",
    example: "700000"
  },
  {
    key: "interestAmountRaw",
    label: "执行依据确定的利息金额",
    required: false,
    description: "可选；填写执行依据已确定的一般利息或截至基准日的利息金额",
    example: "56000"
  },
  {
    key: "penaltyAmountRaw",
    label: "执行依据确定的违约金",
    required: false,
    description: "可选；填写判决或约定已确定的违约金金额",
    example: "12000"
  },
  {
    key: "delayInterestAmountRaw",
    label: "迟延履行利息",
    required: false,
    description: "可选；填写已经确定或暂计的迟延履行利息",
    example: "8600"
  },
  {
    key: "otherFeeAmountRaw",
    label: "其他费用",
    required: false,
    description: "可选；填写实现债权、诉讼/保全、评估拍卖、执行等费用合计",
    example: "5000"
  },
  {
    key: "executionTotalAmountRaw",
    label: "执行总金额",
    required: false,
    description: "可选；若来源台账已有统一总额，可原样带入，系统会与分项金额共同保存",
    example: "781600"
  },
  {
    key: "calculationBaseDate",
    label: "金额计算基准日",
    required: false,
    description: "建议填写 yyyy/mm/dd；用于说明利息、迟延履行利息和执行总金额的计算口径日期",
    example: "2025/05/22"
  },
  {
    key: "executionBasisText",
    label: "执行依据主文",
    required: false,
    description: "可直接粘贴主文原文，支持换行",
    example: "被告于本判决生效之日起十日内支付原告款项 70 万元及利息损失。"
  },
  {
    key: "intakeDate",
    label: "收案时间",
    required: false,
    description: "建议填写 yyyy/mm/dd；仅填写到年月或年份时会提示核对",
    example: "2024/06/01"
  },
  {
    key: "sourceLawyerName",
    label: "案源律师",
    required: false,
    description: "优先填写成员姓名；如有同名，请改填登录名",
    example: "潘雪亮"
  },
  {
    key: "managerLawyerName",
    label: "主管律师",
    required: false,
    description: "优先填写成员姓名；如有同名，请改填登录名",
    example: "潘雪亮"
  },
  {
    key: "leadLawyerName",
    label: "主办律师",
    required: false,
    description: "优先填写成员姓名；如有同名，请改填登录名",
    example: "赵章军"
  }
];

export const CASE_IMPORT_TEMPLATE_HELPER_FIELDS = [
  {
    key: "clientIdentityNormalizedHint",
    label: "委托人证件号备注",
    required: false,
    description: "提示列，不参与导入；可记录委托人证件号的补充说明",
    example: "待补齐 / 已核对"
  },
  {
    key: "clientSubjectMatchHint",
    label: "委托人核对提示",
    required: false,
    description: "提示列，不参与导入；可记录委托人信息的核对情况",
    example: "已核对 / 待确认"
  },
  {
    key: "clientEntryHint",
    label: "委托人补充说明",
    required: false,
    description: "提示列，不参与导入；可填写委托人侧的补充说明",
    example: "证件缺失时先保留原文"
  },
  {
    key: "respondentIdentityNormalizedHint",
    label: "对方证件号备注",
    required: false,
    description: "提示列，不参与导入；可记录对方证件号的补充说明",
    example: "待补齐 / 已核对"
  },
  {
    key: "respondentSubjectMatchHint",
    label: "对方核对提示",
    required: false,
    description: "提示列，不参与导入；可记录对方当事人信息的核对情况",
    example: "已核对 / 待确认"
  },
  {
    key: "respondentEntryHint",
    label: "对方补充说明",
    required: false,
    description: "提示列，不参与导入；可填写对方当事人的补充说明",
    example: "同名主体请补充区分说明"
  },
  {
    key: "rowImportCheckHint",
    label: "本行检查结果",
    required: false,
    description: "提示列，不参与导入；可记录本行是否已完成导入前检查",
    example: "通过 / 待补 / 需人工复核"
  },
  {
    key: "importRuleHint",
    label: "填写备注",
    required: false,
    description: "提示列，不参与导入；可填写本行的补充说明",
    example: "复合金额保留原文，后续人工确认"
  },
  {
    key: "manualReviewNote",
    label: "复核备注",
    required: false,
    description: "提示列，不参与导入；供人工复核时记录备注",
    example: "证件号与姓名疑似冲突"
  },
  {
    key: "extraPromptNote",
    label: "补充备注",
    required: false,
    description: "提示列，不参与导入；可填写其他补充说明",
    example: "留空即可"
  }
];

export const CASE_IMPORT_BATCH_FIELDS = [
  {
    key: "agencyScope",
    label: "代理范围",
    required: true,
    description: "本次导入统一使用的代理范围",
    options: AGENCY_SCOPE_OPTIONS,
    example: "阶段代理"
  },
  {
    key: "baseStatus",
    label: "基础状态",
    required: false,
    requiredWhen: "当代理范围为“全流程代理”时必填",
    description: "仅在选择“全流程代理”时填写",
    options: BASE_STATUS_OPTIONS,
    example: "有执行依据"
  },
  {
    key: "agencyStage",
    label: "办理阶段",
    required: false,
    requiredWhen: "当代理范围为“阶段代理”时必填",
    description: "仅在选择“阶段代理”时填写，请从页面提供的办理阶段中选择",
    options: AGENCY_STAGE_OPTIONS,
    example: "申请执行"
  },
  {
    key: "agencyMatter",
    label: "办理事项",
    required: false,
    requiredWhen: "当代理范围为“事项代理”时必填",
    description: "仅在选择“事项代理”时填写，请从页面提供的办理事项中选择",
    example: "首轮网络查控"
  },
  {
    key: "defaultCaseCategory",
    label: "空白案件默认类别",
    required: false,
    description: "Excel 未填写案件类别时，统一按这里处理",
    options: CASE_CATEGORY_OPTIONS,
    example: "执行案件"
  },
  {
    key: "defaultRiskLevel",
    label: "空白案件默认风险等级",
    required: false,
    description: "Excel 未填写风险等级时，统一按这里处理",
    options: RISK_LEVEL_OPTIONS,
    example: "中"
  }
];

const EXPECTED_HEADERS = CASE_IMPORT_TEMPLATE_FIELDS.map((field) => field.label);
const LEGACY_COMPAT_OPTIONAL_HEADERS = new Set([
  "执行依据确定的利息金额",
  "执行依据确定的违约金",
  "迟延履行利息",
  "其他费用",
  "执行总金额",
  "金额计算基准日"
]);
const LEGACY_EXPECTED_HEADERS = EXPECTED_HEADERS.filter((header) => !LEGACY_COMPAT_OPTIONAL_HEADERS.has(header));
const ENTITY_NAME_RE = /(公司|集团|银行|事务所|中心|委员会|研究院|学院|学校|医院|合伙|合作社|基金|有限|厂|店|部|政府|协会|工作室|办事处)/;
const DATE_RE = /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/;
const CN_ID_RE = /^(\d{15}|\d{17}[0-9Xx])$/;
const USCC_RE = /^[0-9A-Z]{18}$/;
const EIGHT_DIGIT_DATE_RE = /^\d{8}$/;
const SEVEN_DIGIT_DATE_RE = /^\d{7}$/;
const MONTH_ONLY_DATE_RE = /^\d{6}$/;
const YEAR_ONLY_DATE_RE = /^\d{4}$/;

const EXECUTION_BASIS_DOC_TYPE_MAP = {
  JUDGMENT: { code: "JUDGMENT", label: "民事判决书" },
  民事判决书: { code: "JUDGMENT", label: "民事判决书" },
  判决书: { code: "JUDGMENT", label: "民事判决书" },
  RULING: { code: "RULING", label: "民事裁定书" },
  民事裁定书: { code: "RULING", label: "民事裁定书" },
  裁定书: { code: "RULING", label: "民事裁定书" },
  MEDIATION: { code: "MEDIATION", label: "民事调解书" },
  民事调解书: { code: "MEDIATION", label: "民事调解书" },
  调解书: { code: "MEDIATION", label: "民事调解书" },
  ARBITRATION_AWARD: { code: "ARBITRATION_AWARD", label: "仲裁裁决书" },
  仲裁裁决书: { code: "ARBITRATION_AWARD", label: "仲裁裁决书" },
  NOTARIAL_DEBT_DOC: { code: "NOTARIAL_DEBT_DOC", label: "公证债权文书" },
  公证债权文书: { code: "NOTARIAL_DEBT_DOC", label: "公证债权文书" },
  PAYMENT_ORDER: { code: "PAYMENT_ORDER", label: "支付令" },
  支付令: { code: "PAYMENT_ORDER", label: "支付令" },
  JUDICIAL_CONFIRMATION: { code: "JUDICIAL_CONFIRMATION", label: "司法确认" },
  司法确认: { code: "JUDICIAL_CONFIRMATION", label: "司法确认" },
  SECURITY_RIGHTS_RULING: { code: "SECURITY_RIGHTS_RULING", label: "实现担保物权裁定" },
  实现担保物权裁定: { code: "SECURITY_RIGHTS_RULING", label: "实现担保物权裁定" },
  ADMIN_DECISION: { code: "ADMIN_DECISION", label: "行政决定书" },
  行政决定书: { code: "ADMIN_DECISION", label: "行政决定书" },
  OTHER: { code: "OTHER", label: "执行依据文书" },
  执行依据文书: { code: "OTHER", label: "执行依据文书" }
};

const AGENCY_SCOPE_MAP = {
  FULL_PROCESS: "FULL_PROCESS",
  全流程代理: "FULL_PROCESS",
  全流程: "FULL_PROCESS",
  阶段流程: "STAGE_PROCESS",
  STAGE_PROCESS: "STAGE_PROCESS",
  阶段代理: "STAGE_PROCESS",
  阶段: "STAGE_PROCESS",
  MATTER_PROCESS: "MATTER_PROCESS",
  事项代理: "MATTER_PROCESS",
  分事项代理: "MATTER_PROCESS",
  事项: "MATTER_PROCESS"
};

const BASE_STATUS_MAP = {
  HAS_ENFORCEMENT_BASIS: "HAS_ENFORCEMENT_BASIS",
  有执行依据: "HAS_ENFORCEMENT_BASIS",
  有依据: "HAS_ENFORCEMENT_BASIS",
  NO_ENFORCEMENT_BASIS: "NO_ENFORCEMENT_BASIS",
  无执行依据: "NO_ENFORCEMENT_BASIS",
  无依据: "NO_ENFORCEMENT_BASIS"
};

const AGENCY_STAGE_MAP = {
  PRE_PROCEDURE_NOT_STARTED: { code: "PRE_PROCEDURE_NOT_STARTED", label: "诉前程序未启动" },
  诉前程序未启动: { code: "PRE_PROCEDURE_NOT_STARTED", label: "诉前程序未启动" },
  PRE_PROCEDURE_ONGOING: { code: "PRE_PROCEDURE_ONGOING", label: "诉前程序进行中" },
  诉前程序进行中: { code: "PRE_PROCEDURE_ONGOING", label: "诉前程序进行中" },
  PRE_EXECUTION: { code: "PRE_EXECUTION", label: "执前程序" },
  执前程序: { code: "PRE_EXECUTION", label: "执前程序" },
  EXECUTION_APPLICATION: { code: "EXECUTION_APPLICATION", label: "申请执行" },
  申请执行: { code: "EXECUTION_APPLICATION", label: "申请执行" },
  FIRST_ENFORCEMENT: { code: "FIRST_ENFORCEMENT", label: "首次执行" },
  首次执行: { code: "FIRST_ENFORCEMENT", label: "首次执行" },
  POST_TERMINATION_THIS_TIME_MANAGING: { code: "POST_TERMINATION_THIS_TIME_MANAGING", label: "终本本次执行管理" },
  终本本次执行管理: { code: "POST_TERMINATION_THIS_TIME_MANAGING", label: "终本本次执行管理" },
  RESTORED_ENFORCEMENT: { code: "RESTORED_ENFORCEMENT", label: "恢复执行" },
  恢复执行: { code: "RESTORED_ENFORCEMENT", label: "恢复执行" },
  POST_TERMINATED_EXECUTION: { code: "POST_TERMINATED_EXECUTION", label: "终结本次执行" },
  终结本次执行: { code: "POST_TERMINATED_EXECUTION", label: "终结本次执行" }
};

const CASE_CATEGORY_LABELS = {
  EXECUTION: "执行案件",
  LITIGATION_EXECUTION: "诉讼及执行案件",
  ARBITRATION_EXECUTION: "仲裁及执行案件",
  NON_LITIGATION_EXECUTION: "非诉及执行案件"
};

const CASE_CATEGORY_MAP = {
  EXECUTION: "EXECUTION",
  执行案件: "EXECUTION",
  LITIGATION_EXECUTION: "LITIGATION_EXECUTION",
  诉讼及执行案件: "LITIGATION_EXECUTION",
  ARBITRATION_EXECUTION: "ARBITRATION_EXECUTION",
  仲裁及执行案件: "ARBITRATION_EXECUTION",
  NON_LITIGATION_EXECUTION: "NON_LITIGATION_EXECUTION",
  非诉及执行案件: "NON_LITIGATION_EXECUTION"
};

const RISK_LEVEL_MAP = {
  HIGH: { code: "HIGH", label: "高" },
  高: { code: "HIGH", label: "高" },
  MEDIUM: { code: "MEDIUM", label: "中" },
  NORMAL: { code: "MEDIUM", label: "中" },
  中: { code: "MEDIUM", label: "中" },
  LOW: { code: "LOW", label: "低" },
  低: { code: "LOW", label: "低" }
};

function normalizeText(value) {
  if (value === null || value === void 0) return "";
  return String(value).replace(/\r?\n/g, " ").trim();
}

function normalizeLookupKey(value) {
  return normalizeText(value).replace(/\s+/g, "").toLowerCase();
}

function isPlaceholderValue(value) {
  const lookupKey = normalizeLookupKey(value);
  return EMPTY_PLACEHOLDER_VALUES.some((item) => normalizeLookupKey(item) === lookupKey);
}

function addIssue(issues, field, message, value = "") {
  issues.push({
    field,
    message,
    value: normalizeText(value)
  });
}

function addWarning(warnings, field, message, value = "") {
  warnings.push({
    field,
    message,
    value: normalizeText(value)
  });
}

function isBlank(value) {
  return !normalizeText(value);
}

function normalizeAmount(value) {
  const raw = normalizeText(value);
  if (!raw) return null;
  const normalized = raw.replace(/[，,￥¥\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

function normalizeDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
  }
  if (typeof value === "number" && Number.isFinite(value) && value > 20000 && value < 60000) {
    const excelDate = new Date(Math.round((value - 25569) * 86400 * 1000));
    if (!Number.isNaN(excelDate.getTime())) {
      return `${excelDate.getUTCFullYear()}-${pad2(excelDate.getUTCMonth() + 1)}-${pad2(excelDate.getUTCDate())}`;
    }
  }
  const raw = normalizeText(value);
  if (!raw) return "";
  if (!DATE_RE.test(raw)) return "";
  const parts = raw.split(/[-/.]/).map((part) => Number(part));
  const [year, month, day] = parts;
  if (!year || !month || !day) return "";
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    return "";
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function tryBuildDate(year, month, day) {
  const normalizedYear = Number(year);
  const normalizedMonth = Number(month);
  const normalizedDay = Number(day);
  if (!normalizedYear || !normalizedMonth || !normalizedDay) return "";
  const date = new Date(Date.UTC(normalizedYear, normalizedMonth - 1, normalizedDay));
  if (
    date.getUTCFullYear() !== normalizedYear ||
    date.getUTCMonth() + 1 !== normalizedMonth ||
    date.getUTCDate() !== normalizedDay
  ) {
    return "";
  }
  return `${normalizedYear}-${pad2(normalizedMonth)}-${pad2(normalizedDay)}`;
}

function resolveFlexibleDate(value) {
  if (value instanceof Date || typeof value === "number") {
    const normalized = normalizeDate(value);
    return {
      raw: normalizeText(value),
      normalized,
      precision: normalized ? "day" : "invalid",
      autoFixed: false
    };
  }
  const raw = normalizeText(value).replace(/\s+/g, "");
  if (!raw || isPlaceholderValue(raw)) {
    return { raw: "", normalized: "", precision: "empty", autoFixed: false };
  }
  if (DATE_RE.test(raw)) {
    const normalized = normalizeDate(raw);
    return {
      raw,
      normalized,
      precision: normalized ? "day" : "invalid",
      autoFixed: false
    };
  }
  if (EIGHT_DIGIT_DATE_RE.test(raw)) {
    const normalized = tryBuildDate(raw.slice(0, 4), raw.slice(4, 6), raw.slice(6, 8));
    return {
      raw,
      normalized,
      precision: normalized ? "day" : "invalid",
      autoFixed: false
    };
  }
  if (SEVEN_DIGIT_DATE_RE.test(raw)) {
    const year = raw.slice(0, 4);
    const rest = raw.slice(4);
    const candidates = [
      tryBuildDate(year, rest.slice(0, 1), rest.slice(1)),
      tryBuildDate(year, rest.slice(0, 2), rest.slice(2))
    ].filter(Boolean);
    return {
      raw,
      normalized: candidates[0] || "",
      precision: candidates[0] ? "day" : "invalid",
      autoFixed: !!candidates[0]
    };
  }
  if (MONTH_ONLY_DATE_RE.test(raw)) {
    return { raw, normalized: "", precision: "month", autoFixed: false };
  }
  if (YEAR_ONLY_DATE_RE.test(raw)) {
    return { raw, normalized: "", precision: "year", autoFixed: false };
  }
  return { raw, normalized: "", precision: "invalid", autoFixed: false };
}

function normalizePositiveInteger(value) {
  const raw = normalizeText(value).replace(/\s+/g, "");
  if (!raw || isPlaceholderValue(raw)) return null;
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function isValidPhone(value) {
  const raw = normalizeText(value);
  if (!raw) return true;
  const normalized = raw.replace(/[\s-]/g, "");
  return /^1\d{10}$/.test(normalized) || /^0\d{9,11}$/.test(normalized) || /^\d{7,20}$/.test(normalized);
}

function isValidIdentity(value) {
  const raw = normalizeText(value).toUpperCase();
  if (!raw) return true;
  if (CN_ID_RE.test(raw)) return true;
  if (USCC_RE.test(raw)) return true;
  return false;
}

function looksLikeUscc(value) {
  const raw = normalizeText(value).toUpperCase();
  return USCC_RE.test(raw) && /[A-Z]/.test(raw);
}

function inferSubjectKind(name, identity) {
  const normalizedName = normalizeText(name);
  const normalizedIdentity = normalizeText(identity).toUpperCase();
  if (looksLikeUscc(normalizedIdentity)) return "LEGAL_PERSON";
  if (ENTITY_NAME_RE.test(normalizedName)) return "LEGAL_PERSON";
  return "NATURAL_PERSON";
}

function resolveMappedValue(rawValue, mapping) {
  const raw = normalizeText(rawValue);
  if (!raw) return null;
  return mapping[raw] || mapping[raw.toUpperCase()] || null;
}

function resolveAgencyStage(rawValue) {
  const raw = normalizeText(rawValue);
  if (!raw) return null;
  return AGENCY_STAGE_MAP[raw] || AGENCY_STAGE_MAP[raw.toUpperCase()] || null;
}

function resolveRiskLevel(rawValue) {
  const raw = normalizeText(rawValue);
  if (!raw) return { code: "MEDIUM", label: "中" };
  return RISK_LEVEL_MAP[raw] || RISK_LEVEL_MAP[raw.toUpperCase()] || null;
}

function resolveCaseCategory(rawValue) {
  const raw = normalizeText(rawValue);
  if (!raw) return { code: "EXECUTION", label: CASE_CATEGORY_LABELS.EXECUTION };
  const mapped = CASE_CATEGORY_MAP[raw] || CASE_CATEGORY_MAP[raw.toUpperCase()] || null;
  if (mapped) return { code: mapped, label: CASE_CATEGORY_LABELS[mapped] || raw };
  if (/仲裁/.test(raw)) return { code: "ARBITRATION_EXECUTION", label: CASE_CATEGORY_LABELS.ARBITRATION_EXECUTION };
  if (/非诉/.test(raw)) return { code: "NON_LITIGATION_EXECUTION", label: CASE_CATEGORY_LABELS.NON_LITIGATION_EXECUTION };
  if (/诉讼/.test(raw)) return { code: "LITIGATION_EXECUTION", label: CASE_CATEGORY_LABELS.LITIGATION_EXECUTION };
  if (/执行/.test(raw)) return { code: "EXECUTION", label: CASE_CATEGORY_LABELS.EXECUTION };
  return null;
}

function sanitizeReferenceText(value) {
  const raw = normalizeText(value).replace(/^'+/, "").trim();
  return isPlaceholderValue(raw) ? "" : raw;
}

function sanitizeGroupedNameToken(value) {
  const raw = normalizeText(value).replace(/^'+/, "").replace(/\s+/g, " ").trim();
  return isPlaceholderValue(raw) ? "" : raw;
}

function sanitizeIdentityToken(value) {
  const raw = normalizeText(value).replace(/^'+/, "").replace(/[。.]$/, "").replace(/\s+/g, "").trim();
  if (!raw || isPlaceholderValue(raw)) return "";
  return raw.toUpperCase();
}

function splitGroupedValues(value) {
  const raw = normalizeText(value);
  if (!raw) return [];
  return raw.split(/[；;]/).map((item) => normalizeText(item)).filter(Boolean);
}

function formatGroupedNames(subjects) {
  return (Array.isArray(subjects) ? subjects : []).map((subject) => normalizeText(subject?.name)).filter(Boolean).join("；");
}

function formatTitleParty(subjects) {
  const list = (Array.isArray(subjects) ? subjects : []).map((subject) => normalizeText(subject?.name)).filter(Boolean);
  if (!list.length) return "";
  if (list.length === 1) return list[0];
  return `${list[0]}等`;
}

function pushFlexibleDateWarnings(warnings, fieldLabel, dateInfo) {
  if (!dateInfo?.raw) return;
  if (dateInfo.autoFixed && dateInfo.normalized) {
    addWarning(warnings, fieldLabel, `已按 ${dateInfo.normalized} 自动归一化 7 位日期`, dateInfo.raw);
    return;
  }
  if (dateInfo.precision === "month") {
    addWarning(warnings, fieldLabel, "只填写到月份，请导入后补充完整日期", dateInfo.raw);
    return;
  }
  if (dateInfo.precision === "year") {
    addWarning(warnings, fieldLabel, "只填写到年份，请导入后补充完整日期", dateInfo.raw);
    return;
  }
  if (dateInfo.precision === "invalid") {
    addWarning(warnings, fieldLabel, "日期格式无法识别，请核对后再导入或导入后补充", dateInfo.raw);
  }
}

function parseExecutionBasisType(rawValue) {
  const raw = sanitizeReferenceText(rawValue);
  if (!raw) return null;
  const direct = EXECUTION_BASIS_DOC_TYPE_MAP[raw] || EXECUTION_BASIS_DOC_TYPE_MAP[raw.toUpperCase()];
  if (direct) return direct;
  if (/调解/.test(raw)) return EXECUTION_BASIS_DOC_TYPE_MAP.MEDIATION;
  if (/裁定/.test(raw)) return EXECUTION_BASIS_DOC_TYPE_MAP.RULING;
  if (/仲裁/.test(raw)) return EXECUTION_BASIS_DOC_TYPE_MAP.ARBITRATION_AWARD;
  if (/判决/.test(raw)) return EXECUTION_BASIS_DOC_TYPE_MAP.JUDGMENT;
  if (/支付令/.test(raw)) return EXECUTION_BASIS_DOC_TYPE_MAP.PAYMENT_ORDER;
  if (/公证/.test(raw)) return EXECUTION_BASIS_DOC_TYPE_MAP.NOTARIAL_DEBT_DOC;
  if (/司法确认/.test(raw)) return EXECUTION_BASIS_DOC_TYPE_MAP.JUDICIAL_CONFIRMATION;
  if (/担保物权/.test(raw)) return EXECUTION_BASIS_DOC_TYPE_MAP.SECURITY_RIGHTS_RULING;
  if (/行政/.test(raw)) return EXECUTION_BASIS_DOC_TYPE_MAP.ADMIN_DECISION;
  return {
    ...EXECUTION_BASIS_DOC_TYPE_MAP.OTHER,
    label: raw
  };
}

function parsePartyGroup(nameRawValue, identityRawValue, nameFieldLabel, identityFieldLabel, warnings) {
  const names = splitGroupedValues(nameRawValue).map((item) => sanitizeGroupedNameToken(item)).filter(Boolean);
  const rawIdentityTokens = splitGroupedValues(identityRawValue);
  const identities = rawIdentityTokens.map((token) => {
    const cleaned = sanitizeIdentityToken(token);
    if (cleaned && !isValidIdentity(cleaned)) {
      addWarning(warnings, identityFieldLabel, "证件号格式无法识别，本次会按未填写处理", token);
      return "";
    }
    return cleaned;
  });
  if (identities.length > names.length) {
    addWarning(warnings, identityFieldLabel, `有 ${identities.length - names.length} 个证件号未找到对应主体，多余内容本次不会导入`, identities.slice(names.length).join("；"));
  }
  if (names.length > identities.length && identities.length > 0) {
    addWarning(warnings, identityFieldLabel, "部分主体未填写证件号，本次会按空值导入", identityRawValue);
  }
  return names.map((name, index) => ({
    name,
    identity: identities[index] || "",
    matchIdentity: identities[index] || ""
  }));
}

function suppressConflictingPartyIdentityAnchors(subjectGroups, warnings) {
  const seenByIdentity = new Map();
  for (const subject of Array.isArray(subjectGroups) ? subjectGroups : []) {
    const matchIdentity = sanitizeIdentityToken(subject?.matchIdentity || subject?.identity);
    const subjectName = normalizeText(subject?.name);
    if (!matchIdentity || !subjectName) continue;
    const identityKey = normalizeLookupKey(matchIdentity);
    const nameKey = normalizeLookupKey(subjectName);
    const existing = seenByIdentity.get(identityKey);
    if (!existing) {
      seenByIdentity.set(identityKey, {
        nameKey,
        subject,
        subjectName,
        warned: false
      });
      continue;
    }
    if (existing.nameKey === nameKey) continue;
    if (!existing.warned) {
      addWarning(
        warnings,
        "当事人证件号",
        "同一证件号对应多个不同主体名称，请先核对；该证件号本次不参与自动匹配",
        `${matchIdentity}: ${existing.subjectName} / ${subjectName}`
      );
      existing.warned = true;
      existing.subject.matchIdentity = "";
    }
    subject.matchIdentity = "";
  }
}

function validateBatchConfig(batchConfig, ctx) {
  const issues = [];
  const agencyScopeRaw = batchConfig?.agencyScope;
  const agencyScope = resolveMappedValue(agencyScopeRaw, AGENCY_SCOPE_MAP);
  if (!agencyScope) {
    addIssue(issues, "代理范围", "请选择本次导入适用的代理范围", agencyScopeRaw);
  }

  const baseStatusRaw = batchConfig?.baseStatus;
  const baseStatus = resolveMappedValue(baseStatusRaw, BASE_STATUS_MAP);
  if (agencyScope === "FULL_PROCESS" && !baseStatus) {
    addIssue(issues, "基础状态", "已选择全流程代理，请补充基础状态", baseStatusRaw);
  }

  const agencyStageRaw = batchConfig?.agencyStage;
  const agencyStage = agencyScope === "STAGE_PROCESS" ? resolveAgencyStage(agencyStageRaw) : null;
  if (agencyScope === "STAGE_PROCESS" && !agencyStage) {
    addIssue(issues, "办理阶段", "已选择阶段代理，请补充办理阶段", agencyStageRaw);
  }

  const agencyMatterRaw = batchConfig?.agencyMatter;
  const agencyMatter = agencyScope === "MATTER_PROCESS" ? resolveMatterCode(agencyMatterRaw, ctx, issues) : null;
  if (agencyScope === "MATTER_PROCESS" && !agencyMatter) {
    addIssue(issues, "办理事项", "已选择事项代理，请补充办理事项", agencyMatterRaw);
  }

  const defaultCaseCategoryRaw = batchConfig?.defaultCaseCategory || batchConfig?.caseCategory || "";
  const defaultCaseCategory = resolveCaseCategory(defaultCaseCategoryRaw || "执行案件");
  if (defaultCaseCategoryRaw && !defaultCaseCategory) {
    addIssue(issues, "空白案件默认类别", "请选择模板提供的案件类别", defaultCaseCategoryRaw);
  }

  const defaultRiskLevelRaw = batchConfig?.defaultRiskLevel || batchConfig?.riskLevel || "";
  const defaultRiskLevel = resolveRiskLevel(defaultRiskLevelRaw || "中");
  if (defaultRiskLevelRaw && !defaultRiskLevel) {
    addIssue(issues, "空白案件默认风险等级", "请选择高、中或低", defaultRiskLevelRaw);
  }

  return {
    issues,
    normalized: {
      agencyScope: agencyScope || null,
      agencyScopeLabel: sanitizeReferenceText(agencyScopeRaw),
      baseStatus: baseStatus || null,
      baseStatusLabel: sanitizeReferenceText(baseStatusRaw),
      agencyStage: agencyStage?.code || null,
      agencyStageLabel: agencyStage?.label || "",
      agencyMatter: agencyMatter || null,
      agencyMatterLabel: sanitizeReferenceText(agencyMatterRaw),
      defaultCaseCategory: defaultCaseCategory?.code || "EXECUTION",
      defaultCaseCategoryLabel: defaultCaseCategory?.label || CASE_CATEGORY_LABELS.EXECUTION,
      defaultRiskLevel: defaultRiskLevel?.code || "MEDIUM",
      defaultRiskLevelLabel: defaultRiskLevel?.label || "中"
    }
  };
}

function buildHeaderValidation(headers) {
  const actual = Array.isArray(headers) ? headers.map((item) => normalizeText(item)) : [];
  const actualNormalized = actual.map((item) => normalizeLookupKey(item));
  const analyzeHeaders = (expected, matchedProfile) => {
    const expectedNormalized = expected.map((item) => normalizeLookupKey(item));
    const relevantActual = actual.slice(0, expected.length);
    const relevantActualNormalized = actualNormalized.slice(0, expected.length);
    const ignoredTrailing = actual.slice(expected.length).filter((header) => normalizeText(header));
    const missing = expected.filter((header, index) => !relevantActualNormalized.includes(expectedNormalized[index]));
    const unexpected = relevantActual.filter((header) => !expectedNormalized.includes(normalizeLookupKey(header)));
    const misordered = [];
    for (let index = 0; index < expected.length; index++) {
      if (expectedNormalized[index] === relevantActualNormalized[index]) continue;
      if (expected[index] || relevantActual[index]) {
        misordered.push({
          index: index + 1,
          expected: expected[index] || "",
          actual: relevantActual[index] || ""
        });
      }
    }
    return {
      valid: missing.length === 0 && unexpected.length === 0 && misordered.length === 0,
      expected,
      actual,
      missing,
      unexpected,
      misordered,
      ignoredTrailing,
      matchedProfile
    };
  };

  const currentProfile = analyzeHeaders(EXPECTED_HEADERS, "current");
  if (currentProfile.valid) {
    return currentProfile;
  }

  const legacyProfile = analyzeHeaders(LEGACY_EXPECTED_HEADERS, "legacy-principal-only");
  if (legacyProfile.valid) {
    return legacyProfile;
  }

  return {
    ...currentProfile,
    matchedProfile: null,
    alternateProfiles: [
      {
        matchedProfile: legacyProfile.matchedProfile,
        expected: legacyProfile.expected,
        missing: legacyProfile.missing,
        unexpected: legacyProfile.unexpected,
        misordered: legacyProfile.misordered
      }
    ]
  };
}

function validateFileMeta(fileMeta) {
  const issues = [];
  const fileName = normalizeText(fileMeta?.name);
  const ext = normalizeText(fileMeta?.ext || fileName.split(".").pop()).toLowerCase();
  const size = Number(fileMeta?.size || 0);
  if (!CASE_IMPORT_ALLOWED_EXTENSIONS.includes(ext)) {
    issues.push({ field: "文件格式", message: "仅支持 .xls / .xlsx 文件", value: fileName || ext });
  }
  if (size <= 0) {
    issues.push({ field: "文件大小", message: "文件为空或无法识别文件大小", value: String(size || "") });
  } else if (size > CASE_IMPORT_MAX_FILE_SIZE) {
    issues.push({ field: "文件大小", message: `文件大小不能超过 ${Math.round(CASE_IMPORT_MAX_FILE_SIZE / 1024 / 1024)}MB`, value: String(size) });
  }
  return issues;
}

async function loadImportLookupContext(client, tenantId) {
  const userResult = await client.query(
    `SELECT user_id, display_name, login_name, role_code
       FROM tenant_app.tenant_users
      WHERE tenant_id = $1
        AND COALESCE(status, 'ACTIVE') = 'ACTIVE'`,
    [tenantId]
  ).catch(() => ({ rows: [] }));

  let matterResult = { rows: [] };
  try {
    matterResult = await client.query(
      `SELECT matter_code AS code, name_zh AS name
         FROM platform_app.standard_matter_item_dict
        WHERE COALESCE(status, 'ENABLED') = 'ENABLED'
          AND COALESCE(intake_enabled, TRUE) = TRUE
        ORDER BY category_code, sort_order, matter_code`
    );
  } catch {
    try {
      matterResult = await client.query(
        `SELECT code, name
           FROM tenant_app.matter_dict
          WHERE tenant_id = $1
            AND COALESCE(status, 'ENABLED') = 'ENABLED'
            AND parent_code IS NULL
          ORDER BY sort_order, code`,
        [tenantId]
      );
    } catch {
      matterResult = await client.query(
        `SELECT code, name
           FROM platform_app.matter_dict
          WHERE COALESCE(status, 'ENABLED') = 'ENABLED'
            AND parent_code IS NULL
          ORDER BY sort_order, code`
      ).catch(() => ({ rows: [] }));
    }
  }

  const causeResult = await client.query(
    `SELECT code, name
       FROM platform_app.cause_of_action_dict
      WHERE COALESCE(status, 'ENABLED') = 'ENABLED'
      ORDER BY level, sort_order, code`
  ).catch(() => ({ rows: [] }));

  const usersByUserId = /* @__PURE__ */ new Map();
  const usersByLoginName = /* @__PURE__ */ new Map();
  const usersByDisplayName = /* @__PURE__ */ new Map();
  for (const row of userResult.rows) {
    const item = {
      userId: normalizeText(row.user_id),
      displayName: normalizeText(row.display_name),
      loginName: normalizeText(row.login_name),
      roleCode: normalizeText(row.role_code)
    };
    if (!item.userId) continue;
    usersByUserId.set(normalizeLookupKey(item.userId), item);
    if (item.loginName) usersByLoginName.set(normalizeLookupKey(item.loginName), item);
    const displayKey = normalizeLookupKey(item.displayName);
    if (displayKey) {
      const list = usersByDisplayName.get(displayKey) || [];
      list.push(item);
      usersByDisplayName.set(displayKey, list);
    }
  }

  const mattersByCode = /* @__PURE__ */ new Map();
  const mattersByName = /* @__PURE__ */ new Map();
  const matterOptions = [];
  const seenMatterNames = /* @__PURE__ */ new Set();
  for (const row of matterResult.rows) {
    const item = {
      code: normalizeText(row.code),
      name: normalizeText(row.name)
    };
    if (!item.code) continue;
    mattersByCode.set(normalizeLookupKey(item.code), item);
    const nameKey = normalizeLookupKey(item.name);
    if (nameKey) {
      const list = mattersByName.get(nameKey) || [];
      list.push(item);
      mattersByName.set(nameKey, list);
      if (!seenMatterNames.has(nameKey)) {
        seenMatterNames.add(nameKey);
        matterOptions.push(item.name);
      }
    }
  }

  const causesByCode = /* @__PURE__ */ new Map();
  const causesByName = /* @__PURE__ */ new Map();
  const causeOptions = [];
  const seenCauseNames = /* @__PURE__ */ new Set();
  for (const row of causeResult.rows) {
    const item = {
      code: normalizeText(row.code).toUpperCase(),
      name: normalizeText(row.name)
    };
    if (!item.code) continue;
    causesByCode.set(normalizeLookupKey(item.code), item);
    const nameKey = normalizeLookupKey(item.name);
    if (nameKey) {
      causesByName.set(nameKey, item);
      if (!seenCauseNames.has(nameKey)) {
        seenCauseNames.add(nameKey);
        causeOptions.push(item.name);
      }
    }
  }

  return {
    usersByUserId,
    usersByLoginName,
    usersByDisplayName,
    mattersByCode,
    mattersByName,
    matterOptions,
    causesByCode,
    causesByName,
    causeOptions
  };
}

function resolveTenantUserId(rawValue, ctx, fieldLabel, issues, warnings) {
  const raw = normalizeText(rawValue);
  if (!raw) return null;
  const lookupKey = normalizeLookupKey(raw);
  const byUserId = ctx.usersByUserId.get(lookupKey);
  if (byUserId) return byUserId.userId;
  const byLoginName = ctx.usersByLoginName.get(lookupKey);
  if (byLoginName) return byLoginName.userId;
  const byDisplayName = ctx.usersByDisplayName.get(lookupKey) || [];
  if (byDisplayName.length === 1) return byDisplayName[0].userId;
  if (byDisplayName.length > 1) {
    addWarning(warnings || issues, fieldLabel, "匹配到多名成员，暂未自动分配，请改填更准确的姓名或登录名", raw);
    return null;
  }
  addWarning(warnings || issues, fieldLabel, "未找到对应成员，本次不会自动分配，请核对姓名或登录名", raw);
  return null;
}

function splitReferenceNames(rawValue) {
  const raw = normalizeText(rawValue);
  if (!raw) return [];
  return Array.from(new Set(
    raw
      .split(/[、,，;；\n\r]+/)
      .map((item) => normalizeText(item))
      .filter(Boolean)
  ));
}

function resolveTenantUserIds(rawValue, ctx, fieldLabel, issues, warnings) {
  return splitReferenceNames(rawValue)
    .map((item) => resolveTenantUserId(item, ctx, fieldLabel, issues, warnings))
    .filter(Boolean);
}

function resolveMatterCode(rawValue, ctx, issues) {
  const raw = normalizeText(rawValue);
  if (!raw) return null;
  const lookupKey = normalizeLookupKey(raw);
  const byCode = ctx.mattersByCode.get(lookupKey);
  if (byCode) return byCode.code;
  const byName = ctx.mattersByName.get(lookupKey) || [];
  if (byName.length === 1) return byName[0].code;
  if (byName.length > 1) {
    addIssue(issues, "办理事项", "找到多个同名办理事项，请先联系管理员核对后再导入", raw);
    return null;
  }
  addIssue(issues, "办理事项", "未找到对应的办理事项，请从页面提供的选项中选择", raw);
  return null;
}

function resolveCauseValue(rawValue, ctx) {
  const raw = normalizeText(rawValue);
  if (!raw) return "";
  const lookupKey = normalizeLookupKey(raw);
  const byCode = ctx.causesByCode.get(lookupKey);
  if (byCode) return byCode.code;
  const byName = ctx.causesByName.get(lookupKey);
  if (byName) return byName.code;
  return raw;
}

function buildAutoCaseName({ explicitName, applicantSubjects, clientName, respondentSubjects, causeText, caseCategoryLabel }) {
  const explicit = normalizeText(explicitName);
  if (explicit) return explicit;
  const plaintiff = formatTitleParty(applicantSubjects) || normalizeText(clientName);
  const respondent = formatTitleParty(respondentSubjects);
  const cause = normalizeText(causeText);
  const suffix = normalizeText(caseCategoryLabel).replace(/案件$/, "案") || "案";
  if (!plaintiff || !cause) return "";
  if (respondent) return `${plaintiff}与${respondent}${cause}${suffix}`;
  return `${plaintiff}${cause}${suffix}`;
}

function buildSubjectPayload(type, subject) {
  const subjectName = normalizeText(subject?.name);
  if (!subjectName) return null;
  const identitySource = subject && Object.prototype.hasOwnProperty.call(subject, "matchIdentity")
    ? subject.matchIdentity
    : subject?.identity;
  const identity = sanitizeIdentityToken(identitySource);
  return {
    type,
    name: subjectName,
    idNumberOrUscc: identity || void 0,
    subjectKind: inferSubjectKind(subjectName, identity),
    sourceType: "CASE_EXCEL_IMPORT"
  };
}

function buildClaimItemsFromAmounts(rowData) {
  const items = [];
  const pushItem = (category, label, amount) => {
    if (amount === null || amount === undefined) return;
    items.push({
      category,
      label,
      amountMode: "FIXED",
      amount: String(amount),
      note: "Excel 导入"
    });
  };
  pushItem("PRINCIPAL", "本金", rowData.principalAmount);
  pushItem("GENERAL_INTEREST_FIXED", "一般利息", rowData.interestAmount);
  pushItem("PENALTY", "违约金", rowData.penaltyAmount);
  pushItem("DELAY_INTEREST", "迟延履行利息", rowData.delayInterestAmount);
  pushItem("OTHER_MONEY", "其他费用", rowData.otherFeeAmount);
  return items;
}

function buildImportPayload(rowData) {
  const applicantSnapshotSubjects = rowData.applicantSubjects.map((subject) => ({
    name: normalizeText(subject?.name),
    identity: sanitizeIdentityToken(subject?.identity)
  }));
  const respondentSnapshotSubjects = rowData.respondentSubjects.map((subject) => ({
    name: normalizeText(subject?.name),
    identity: sanitizeIdentityToken(subject?.identity)
  }));
  const clientInfo = {
    clientName: rowData.clientName
  };

  const subjects = [
    ...rowData.applicantSubjects.map((subject) => buildSubjectPayload("applicant", subject)).filter(Boolean),
    ...rowData.respondentSubjects.map((subject) => buildSubjectPayload("respondent", subject)).filter(Boolean)
  ];

  const legalBasis = {
    docName: rowData.executionBasisTypeLabel || "执行依据文书",
    docNo: rowData.executionBasisNo || null,
    makingCourt: rowData.executionBasisOrg || null,
    makingDate: rowData.executionBasisDate || null,
    judgmentContent: rowData.executionBasisText || null
  };
  const hasLegalBasis = Object.values(legalBasis).some((value) => normalizeText(value));

  const intakeSnapshot = {
    source: "LIANGJIAN_TEMPLATE_IMPORT",
    templateVersion: CASE_IMPORT_TEMPLATE_VERSION,
    batchConfig: {
      agencyScope: rowData.agencyScope,
      agencyScopeLabel: rowData.agencyScopeLabel,
      baseStatus: rowData.baseStatus || null,
      baseStatusLabel: rowData.baseStatusLabel || null,
      agencyStage: rowData.agencyStage || null,
      agencyStageLabel: rowData.agencyStageLabel || null,
      agencyMatter: rowData.agencyMatter || null,
      agencyMatterLabel: rowData.agencyMatterLabel || null,
      caseCategory: rowData.caseCategory,
      caseCategoryLabel: rowData.caseCategoryLabel,
      riskLevel: rowData.riskLevel,
      riskLevelLabel: rowData.riskLevelLabel
    },
    importData: {
      externalCaseNo: rowData.externalCaseNo || null,
      executionBasisTypeLabel: rowData.executionBasisTypeLabel || null,
      executionBasisNo: rowData.executionBasisNo || null,
      executionBasisOrg: rowData.executionBasisOrg || null,
      executionBasisDateRaw: rowData.executionBasisDateRaw || null,
      performanceDueDays: rowData.performanceDueDays || null,
      debtAmountRaw: rowData.debtAmountRaw || null,
      interestAmountRaw: rowData.interestAmountRaw || null,
      penaltyAmountRaw: rowData.penaltyAmountRaw || null,
      delayInterestAmountRaw: rowData.delayInterestAmountRaw || null,
      otherFeeAmountRaw: rowData.otherFeeAmountRaw || null,
      executionTotalAmountRaw: rowData.executionTotalAmountRaw || null,
      calculationBaseDateRaw: rowData.calculationBaseDateRaw || null,
      executionBasisText: rowData.executionBasisText || null,
      intakeDateRaw: rowData.intakeDateRaw || null,
      sourceLawyerName: rowData.sourceLawyerName || null,
      managerLawyerName: rowData.managerLawyerName || null,
      leadLawyerName: rowData.leadLawyerName || null,
      assistantLawyerNames: rowData.assistantLawyerNames || null,
      applicantSubjects: applicantSnapshotSubjects,
      respondentSubjects: respondentSnapshotSubjects
    },
    warnings: rowData.warnings
  };

  return {
    intakeMode: "STANDARD",
    caseType: rowData.agencyScope,
    agencyScope: rowData.agencyScope,
    baseStatus: rowData.baseStatus || void 0,
    agencyStage: rowData.agencyStage || void 0,
    agencyMatter: rowData.agencyMatter || void 0,
    caseName: rowData.caseName || "",
    clientName: rowData.clientName,
    clientInfo,
    baseInfo: {
      caseName: rowData.caseName || void 0,
      intakeDate: rowData.intakeDate || void 0,
      summary: rowData.summary || void 0
    },
    executionBasisNo: rowData.executionBasisNo || void 0,
    creditorDocType: rowData.executionBasisTypeCode || void 0,
    legalBasis: hasLegalBasis ? legalBasis : void 0,
    calculationBaseDate: rowData.calculationBaseDate || void 0,
    causeCode: rowData.causeCode,
    caseCategory: rowData.caseCategory,
    summary: rowData.summary || void 0,
    riskLevel: rowData.riskLevel,
    ...(rowData.interestAmount !== null ? { interestAmount: String(rowData.interestAmount) } : {}),
    ...(rowData.penaltyAmount !== null ? { penaltyAmount: String(rowData.penaltyAmount) } : {}),
    ...(rowData.delayInterestAmount !== null ? { delayInterestAmount: String(rowData.delayInterestAmount) } : {}),
    ...(rowData.otherFeeAmount !== null ? { otherFeeAmount: String(rowData.otherFeeAmount) } : {}),
    ...(rowData.executionTotalAmount !== null ? { executionTotalAmount: String(rowData.executionTotalAmount) } : {}),
    ...(rowData.principalAmount !== null ? {
      principalAmount: String(rowData.principalAmount),
      targetAmount: rowData.principalAmount,
      targetAmountType: "EXACT"
    } : {}),
    status: "ACTIVE",
    filingCourt: rowData.filingCourt || void 0,
    sourceLawyerId: rowData.sourceLawyerId || void 0,
    managerLawyerId: rowData.managerLawyerId || void 0,
    leadLawyerId: rowData.leadLawyerId || void 0,
    ...(rowData.assistantLawyerIds?.length ? {
      roleAssignments: {
        assistantIds: rowData.assistantLawyerIds
      }
    } : {}),
    applicantSameAsClient: true,
    subjects,
    ...(buildClaimItemsFromAmounts(rowData).length ? { claimItems: buildClaimItemsFromAmounts(rowData) } : {}),
    intakeSnapshot: JSON.stringify(intakeSnapshot),
    submitIntent: "RETURN_LIST"
  };
}

function getRowValue(row, label) {
  if (!row || typeof row !== "object") return "";
  return row[label];
}

function evaluateImportRow(row, rowIndex, ctx, batchConfig) {
  const issues = [];
  const warnings = [];
  const rowNo = rowIndex + 2;

  const externalCaseNo = sanitizeReferenceText(getRowValue(row, "案件编号"));
  const rowCaseCategoryRaw = sanitizeReferenceText(getRowValue(row, "案件类别"));
  const caseCategoryResolved = rowCaseCategoryRaw
    ? resolveCaseCategory(rowCaseCategoryRaw)
    : { code: batchConfig.defaultCaseCategory, label: batchConfig.defaultCaseCategoryLabel };
  if (rowCaseCategoryRaw && !caseCategoryResolved) {
    addIssue(issues, "案件类别", "案件类别填写有误，请使用模板提供的案件类别", rowCaseCategoryRaw);
  }

  const applicantSubjects = parsePartyGroup(
    getRowValue(row, "委托人姓名或名称"),
    getRowValue(row, "委托人公民身份号码或社会统一信用代码"),
    "委托人姓名或名称",
    "委托人公民身份号码或社会统一信用代码",
    warnings
  );
  if (!applicantSubjects.length) {
    addIssue(issues, "委托人姓名或名称", "至少需要 1 个有效委托人主体", getRowValue(row, "委托人姓名或名称"));
  }

  const respondentSubjects = parsePartyGroup(
    getRowValue(row, "对方当事人姓名或名称"),
    getRowValue(row, "对方当事人公民身份号码或社会统一信用代码"),
    "对方当事人姓名或名称",
    "对方当事人公民身份号码或社会统一信用代码",
    warnings
  );
  if (!respondentSubjects.length) {
    addIssue(issues, "对方当事人姓名或名称", "至少需要 1 个有效对方主体", getRowValue(row, "对方当事人姓名或名称"));
  }

  suppressConflictingPartyIdentityAnchors([...applicantSubjects, ...respondentSubjects], warnings);

  const clientName = formatGroupedNames(applicantSubjects);
  const causeRaw = sanitizeReferenceText(getRowValue(row, "案由"));
  if (!causeRaw) addIssue(issues, "案由", "不能为空");
  const causeCode = resolveCauseValue(causeRaw, ctx);

  const executionBasisTypeRaw = sanitizeReferenceText(getRowValue(row, "执行依据种类"));
  const executionBasisType = parseExecutionBasisType(executionBasisTypeRaw);
  if (executionBasisTypeRaw && executionBasisType?.code === "OTHER" && executionBasisType.label === executionBasisTypeRaw) {
    addWarning(warnings, "执行依据种类", "未匹配到常用文书类型，将按填写内容保留", executionBasisTypeRaw);
  }

  const executionBasisNo = sanitizeReferenceText(getRowValue(row, "执行依据文号"));
  const executionBasisOrg = sanitizeReferenceText(getRowValue(row, "执行依据作出机构"));
  const executionBasisDateInfo = resolveFlexibleDate(getRowValue(row, "执行依据作出时间"));
  pushFlexibleDateWarnings(warnings, "执行依据作出时间", executionBasisDateInfo);

  const performanceDueDaysRaw = sanitizeReferenceText(getRowValue(row, "执行依据确定的履行期限（单位：日）"));
  const performanceDueDays = normalizePositiveInteger(performanceDueDaysRaw);
  if (performanceDueDaysRaw && performanceDueDays === null) {
    addWarning(warnings, "执行依据确定的履行期限（单位：日）", "履行期限不是有效天数，请核对后再导入或导入后补充", performanceDueDaysRaw);
  }

  const debtAmountRaw = sanitizeReferenceText(getRowValue(row, "执行依据确定的债权金额（本金部分）"));
  const principalAmount = debtAmountRaw ? normalizeAmount(debtAmountRaw) : null;
  if (debtAmountRaw && principalAmount === null) {
    addWarning(warnings, "执行依据确定的债权金额（本金部分）", "金额不是单个本金数字，请核对后再导入或导入后补充", debtAmountRaw);
  }

  const interestAmountRaw = sanitizeReferenceText(getRowValue(row, "执行依据确定的利息金额"));
  const interestAmount = interestAmountRaw ? normalizeAmount(interestAmountRaw) : null;
  if (interestAmountRaw && interestAmount === null) {
    addWarning(warnings, "执行依据确定的利息金额", "利息金额不是有效数字，请核对后再导入或导入后补充", interestAmountRaw);
  }

  const penaltyAmountRaw = sanitizeReferenceText(getRowValue(row, "执行依据确定的违约金"));
  const penaltyAmount = penaltyAmountRaw ? normalizeAmount(penaltyAmountRaw) : null;
  if (penaltyAmountRaw && penaltyAmount === null) {
    addWarning(warnings, "执行依据确定的违约金", "违约金不是有效数字，请核对后再导入或导入后补充", penaltyAmountRaw);
  }

  const delayInterestAmountRaw = sanitizeReferenceText(getRowValue(row, "迟延履行利息"));
  const delayInterestAmount = delayInterestAmountRaw ? normalizeAmount(delayInterestAmountRaw) : null;
  if (delayInterestAmountRaw && delayInterestAmount === null) {
    addWarning(warnings, "迟延履行利息", "迟延履行利息不是有效数字，请核对后再导入或导入后补充", delayInterestAmountRaw);
  }

  const otherFeeAmountRaw = sanitizeReferenceText(getRowValue(row, "其他费用"));
  const otherFeeAmount = otherFeeAmountRaw ? normalizeAmount(otherFeeAmountRaw) : null;
  if (otherFeeAmountRaw && otherFeeAmount === null) {
    addWarning(warnings, "其他费用", "其他费用不是有效数字，请核对后再导入或导入后补充", otherFeeAmountRaw);
  }

  const executionTotalAmountRaw = sanitizeReferenceText(getRowValue(row, "执行总金额"));
  const executionTotalAmount = executionTotalAmountRaw ? normalizeAmount(executionTotalAmountRaw) : null;
  if (executionTotalAmountRaw && executionTotalAmount === null) {
    addWarning(warnings, "执行总金额", "执行总金额不是有效数字，请核对后再导入或导入后补充", executionTotalAmountRaw);
  }

  const calculationBaseDateInfo = resolveFlexibleDate(getRowValue(row, "金额计算基准日"));
  pushFlexibleDateWarnings(warnings, "金额计算基准日", calculationBaseDateInfo);

  const executionBasisText = normalizeText(getRowValue(row, "执行依据主文"));
  const intakeDateInfo = resolveFlexibleDate(getRowValue(row, "收案时间"));
  pushFlexibleDateWarnings(warnings, "收案时间", intakeDateInfo);

  const sourceLawyerName = sanitizeReferenceText(getRowValue(row, "案源律师"));
  const managerLawyerName = sanitizeReferenceText(getRowValue(row, "主管律师"));
  const leadLawyerName = sanitizeReferenceText(getRowValue(row, "主办律师"));
  const assistantLawyerNames = sanitizeReferenceText(getRowValue(row, "协办律师"));
  const sourceLawyerId = resolveTenantUserId(sourceLawyerName, ctx, "案源律师", issues, warnings);
  const managerLawyerId = resolveTenantUserId(managerLawyerName, ctx, "主管律师", issues, warnings);
  const leadLawyerId = resolveTenantUserId(leadLawyerName, ctx, "主办律师", issues, warnings);
  const assistantLawyerIds = resolveTenantUserIds(assistantLawyerNames, ctx, "协办律师", issues, warnings);

  const explicitCaseName = sanitizeReferenceText(getRowValue(row, "案件名称"));
  const finalCaseName = buildAutoCaseName({
    explicitName: explicitCaseName,
    applicantSubjects,
    clientName,
    respondentSubjects,
    causeText: causeRaw,
    caseCategoryLabel: caseCategoryResolved?.label || batchConfig.defaultCaseCategoryLabel || "执行案件"
  });
  if (!finalCaseName) {
    addIssue(issues, "案件名称", "案件名称为空，且无法根据主体与案由自动生成", explicitCaseName);
  }

  const summary = executionBasisText || [executionBasisTypeRaw, executionBasisNo, executionBasisOrg].filter(Boolean).join(" ") || void 0;
  const normalizedRow = {
    externalCaseNo,
    caseName: finalCaseName,
    clientName,
    agencyScope: batchConfig.agencyScope,
    agencyScopeLabel: batchConfig.agencyScopeLabel,
    baseStatus: batchConfig.baseStatus,
    baseStatusLabel: batchConfig.baseStatusLabel,
    agencyStage: batchConfig.agencyStage,
    agencyStageLabel: batchConfig.agencyStageLabel,
    agencyMatter: batchConfig.agencyMatter,
    agencyMatterLabel: batchConfig.agencyMatterLabel,
    caseCategory: caseCategoryResolved?.code || batchConfig.defaultCaseCategory,
    caseCategoryLabel: caseCategoryResolved?.label || batchConfig.defaultCaseCategoryLabel,
    causeCode,
    causeDisplay: causeRaw,
    intakeDate: intakeDateInfo.normalized || "",
    intakeDateRaw: intakeDateInfo.raw,
    calculationBaseDate: calculationBaseDateInfo.normalized || "",
    calculationBaseDateRaw: calculationBaseDateInfo.raw,
    principalAmount,
    debtAmountRaw,
    interestAmount,
    interestAmountRaw,
    penaltyAmount,
    penaltyAmountRaw,
    delayInterestAmount,
    delayInterestAmountRaw,
    otherFeeAmount,
    otherFeeAmountRaw,
    executionTotalAmount,
    executionTotalAmountRaw,
    riskLevel: batchConfig.defaultRiskLevel,
    riskLevelLabel: batchConfig.defaultRiskLevelLabel,
    sourceLawyerId,
    sourceLawyerName,
    managerLawyerId,
    managerLawyerName,
    leadLawyerId,
    leadLawyerName,
    assistantLawyerIds,
    assistantLawyerNames,
    filingCourt: executionBasisOrg,
    summary,
    executionBasisTypeCode: executionBasisType?.code || "",
    executionBasisTypeLabel: executionBasisType?.label || executionBasisTypeRaw,
    executionBasisNo,
    executionBasisOrg,
    executionBasisDate: executionBasisDateInfo.normalized || "",
    executionBasisDateRaw: executionBasisDateInfo.raw,
    performanceDueDays,
    executionBasisText,
    applicantSubjects,
    respondentSubjects,
    warnings
  };

  return {
    rowNo,
    status: issues.length ? "invalid" : "valid",
    caseName: finalCaseName,
    clientName,
    preview: {
      caseName: finalCaseName,
      clientName,
      agencyScopeLabel: normalizedRow.agencyScopeLabel,
      stageOrMatterLabel: normalizedRow.agencyStageLabel || normalizedRow.agencyMatterLabel || normalizedRow.baseStatusLabel || "",
      caseCategoryLabel: normalizedRow.caseCategoryLabel,
      riskLevelLabel: normalizedRow.riskLevelLabel,
      principalAmount: normalizedRow.executionTotalAmount || normalizedRow.principalAmount || 0,
      applicantName: formatGroupedNames(applicantSubjects),
      respondentName: formatGroupedNames(respondentSubjects)
    },
    issues,
    warnings,
    payload: issues.length ? null : buildImportPayload(normalizedRow)
  };
}

function buildTemplateFields(lookupCtx) {
  return CASE_IMPORT_TEMPLATE_FIELDS.map((field) => {
    if (field.key === "causeCode") {
      return {
        ...field,
        options: Array.isArray(lookupCtx?.causeOptions) && lookupCtx.causeOptions.length ? lookupCtx.causeOptions : field.options
      };
    }
    return field;
  });
}

function buildBatchFields(lookupCtx) {
  return CASE_IMPORT_BATCH_FIELDS.map((field) => {
    if (field.key === "agencyMatter") {
      return {
        ...field,
        options: Array.isArray(lookupCtx?.matterOptions) && lookupCtx.matterOptions.length ? lookupCtx.matterOptions : field.options
      };
    }
    return field;
  });
}

export async function getCaseImportTemplateMeta({ client, tenantId } = {}) {
  const lookupCtx = client && tenantId ? await loadImportLookupContext(client, tenantId) : null;
  return {
    version: CASE_IMPORT_TEMPLATE_VERSION,
    sheetName: "案件导入模板",
    allowedExtensions: CASE_IMPORT_ALLOWED_EXTENSIONS,
    maxFileSize: CASE_IMPORT_MAX_FILE_SIZE,
    maxRows: CASE_IMPORT_MAX_ROWS,
    fields: buildTemplateFields(lookupCtx),
    helperFields: CASE_IMPORT_TEMPLATE_HELPER_FIELDS,
    batchFields: buildBatchFields(lookupCtx),
    notes: [
      "请先下载当前模板，只填写前 19 列案件信息；后面的提示列仅供填写时参考。",
      "本次导入的代理范围、办理阶段或办理事项、案件类别和风险等级，请在页面上统一选择。",
      "委托人和对方当事人支持使用中文分号或英文分号分隔；证件号不清楚时可先留空。",
      "证件号、金额、日期等信息请尽量按模板示例填写。",
      "上传后请先完成预检，确认无误再正式导入。"
    ]
  };
}

export async function precheckCaseImport({ client, tenantId, fileMeta, headers, rows, batchConfig }) {
  const fileIssues = validateFileMeta(fileMeta);
  const headerValidation = buildHeaderValidation(headers);
  const allRows = Array.isArray(rows) ? rows : [];
  const limitedRows = allRows.slice(0, CASE_IMPORT_MAX_ROWS);
  if (allRows.length > CASE_IMPORT_MAX_ROWS) {
    fileIssues.push({
      field: "导入行数",
      message: `单次最多导入 ${CASE_IMPORT_MAX_ROWS} 行，请拆分后重试`,
      value: String(allRows.length)
    });
  }

  let rowResults = [];
  if (fileIssues.length === 0 && headerValidation.valid) {
    const ctx = await loadImportLookupContext(client, tenantId);
    const batchValidation = validateBatchConfig(batchConfig, ctx);
    fileIssues.push(...batchValidation.issues);
    if (batchValidation.issues.length === 0) {
      rowResults = limitedRows.map((row, index) => evaluateImportRow(row, index, ctx, batchValidation.normalized));
    }
  }

  const validRows = rowResults.filter((row) => row.status === "valid");
  const invalidRows = rowResults.filter((row) => row.status === "invalid");
  const warningCount = rowResults.reduce((sum, row) => sum + (Array.isArray(row?.warnings) ? row.warnings.length : 0), 0);

  return {
    templateVersion: CASE_IMPORT_TEMPLATE_VERSION,
    fileMeta: {
      name: normalizeText(fileMeta?.name),
      size: Number(fileMeta?.size || 0),
      ext: normalizeText(fileMeta?.ext || "").toLowerCase()
    },
    headerValidation,
    fileIssues,
    summary: {
      totalRows: limitedRows.length,
      validCount: validRows.length,
      invalidCount: invalidRows.length,
      fileIssueCount: fileIssues.length,
      headerValid: headerValidation.valid,
      warningCount
    },
    rows: rowResults,
    validRows,
    invalidRows
  };
}

export function sanitizeCaseImportReport(report) {
  const stripPayload = (row) => {
    if (!row) return row;
    const { payload, ...rest } = row;
    return rest;
  };
  return {
    templateVersion: report.templateVersion,
    fileMeta: report.fileMeta,
    headerValidation: report.headerValidation,
    fileIssues: report.fileIssues,
    summary: report.summary,
    rows: Array.isArray(report.rows) ? report.rows.map(stripPayload) : [],
    validRows: Array.isArray(report.validRows) ? report.validRows.map(stripPayload) : [],
    invalidRows: Array.isArray(report.invalidRows) ? report.invalidRows.map(stripPayload) : []
  };
}