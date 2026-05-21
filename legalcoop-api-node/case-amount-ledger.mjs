function parseNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function money(value) {
  const numeric = parseNumber(value) || 0;
  return Math.round((numeric + Number.EPSILON) * 100) / 100;
}

function parseJson(value, fallback = null) {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(String(value));
  } catch {
    return fallback;
  }
}

function pickDateOnly(...values) {
  for (const value of values) {
    if (!value) continue;
    if (typeof value === "string") {
      const text = value.trim();
      if (!text) continue;
      if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
      if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return text.slice(0, 10);
    }
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }
  return null;
}

async function hasTableColumn(client, schema, table, column) {
  const { rows } = await client.query(
    `SELECT EXISTS (
       SELECT 1
         FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = $2 AND column_name = $3
     ) AS exists`,
    [schema, table, column]
  );
  return !!rows[0]?.exists;
}

async function getTableColumnDataType(client, schema, table, column) {
  const { rows } = await client.query(
    `SELECT data_type
       FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2 AND column_name = $3
      LIMIT 1`,
    [schema, table, column]
  );
  return String(rows[0]?.data_type || "").trim().toLowerCase() || null;
}

const PRINCIPAL_CATEGORIES = new Set(["PRINCIPAL", "BASE_AMOUNT"]);
const GENERAL_INTEREST_CATEGORIES = new Set([
  "GENERAL_INTEREST_FIXED",
  "GENERAL_INTEREST_FLOATING",
  "GENERAL_INTEREST_FLOAT",
  "SIMPLE_INTEREST",
  "RATE_INTEREST",
  "INTEREST"
]);
const OVERDUE_INTEREST_CATEGORIES = new Set([
  "OVERDUE_INTEREST",
  "OVERDUE_INTEREST_FIXED",
  "OVERDUE_INTEREST_FLOATING",
  "PENALTY_INTEREST"
]);
const PENALTY_CATEGORIES = new Set(["PENALTY"]);
const DELAY_INTEREST_CATEGORIES = new Set(["DELAY_INTEREST", "DOUBLED_DELAY_INTEREST"]);
const REALIZATION_COST_CATEGORIES = new Set([
  "LAWYER_FEE",
  "ATTORNEY_FEE",
  "NOTARY_FEE",
  "NOTARIZATION_FEE",
  "PRESERVATION_INSURANCE_FEE",
  "PRESERVATION_INSURANCE",
  "REALIZATION_COST",
  "CREDITOR_REALIZATION_FEE"
]);
const PROCEEDINGS_COST_CATEGORIES = new Set([
  "CASE_FEE",
  "LITIGATION_FEE",
  "ARBITRATION_FEE",
  "PRESERVATION_FEE",
  "ANNOUNCEMENT_FEE",
  "PROCEDURE_FEE",
  "PROCEEDING_FEE"
]);
const EXECUTION_COST_CATEGORIES = new Set([
  "EXECUTION_FEE_ADVANCE",
  "EXECUTION_FEE",
  "APPRAISAL_FEE",
  "EVALUATION_FEE",
  "AUCTION_FEE",
  "CUSTODY_FEE",
  "EXECUTION_PROCEDURE_FEE",
  "ASSET_CUSTODY_FEE"
]);
const OTHER_COST_CATEGORIES = new Set(["OTHER_MONEY", "OTHER", "OTHER_FEE", "MISC_FEE"]);

function normalizeCategory(value) {
  return String(value || "").trim().toUpperCase();
}

function emptyBreakdown() {
  return {
    principalAmount: 0,
    generalInterestAmount: 0,
    overdueInterestAmount: 0,
    penaltyAmount: 0,
    delayInterestAmount: 0,
    doubledDelayInterestAmount: 0,
    realizationCostAmount: 0,
    proceedingsCostAmount: 0,
    executionCostAmount: 0,
    otherCostAmount: 0,
    otherFeeAmount: 0,
    executionTotalAmount: 0,
    categories: {}
  };
}

function bucketAmountLines(lines) {
  const breakdown = emptyBreakdown();
  for (const line of Array.isArray(lines) ? lines : []) {
    const category = normalizeCategory(line?.category || line?.itemCode || line?.code);
    const amount = money(line?.amount);
    if (!category || amount === 0) continue;
    breakdown.categories[category] = money((breakdown.categories[category] || 0) + amount);
    if (PRINCIPAL_CATEGORIES.has(category)) breakdown.principalAmount = money(breakdown.principalAmount + amount);
    else if (GENERAL_INTEREST_CATEGORIES.has(category)) breakdown.generalInterestAmount = money(breakdown.generalInterestAmount + amount);
    else if (OVERDUE_INTEREST_CATEGORIES.has(category)) breakdown.overdueInterestAmount = money(breakdown.overdueInterestAmount + amount);
    else if (PENALTY_CATEGORIES.has(category)) breakdown.penaltyAmount = money(breakdown.penaltyAmount + amount);
    else if (DELAY_INTEREST_CATEGORIES.has(category) && category === "DOUBLED_DELAY_INTEREST") {
      breakdown.delayInterestAmount = money(breakdown.delayInterestAmount + amount);
      breakdown.doubledDelayInterestAmount = money(breakdown.doubledDelayInterestAmount + amount);
    } else if (DELAY_INTEREST_CATEGORIES.has(category)) {
      breakdown.delayInterestAmount = money(breakdown.delayInterestAmount + amount);
    } else if (REALIZATION_COST_CATEGORIES.has(category)) breakdown.realizationCostAmount = money(breakdown.realizationCostAmount + amount);
    else if (PROCEEDINGS_COST_CATEGORIES.has(category)) breakdown.proceedingsCostAmount = money(breakdown.proceedingsCostAmount + amount);
    else if (EXECUTION_COST_CATEGORIES.has(category)) breakdown.executionCostAmount = money(breakdown.executionCostAmount + amount);
    else if (OTHER_COST_CATEGORIES.has(category)) breakdown.otherCostAmount = money(breakdown.otherCostAmount + amount);
    else breakdown.otherCostAmount = money(breakdown.otherCostAmount + amount);
  }
  breakdown.otherFeeAmount = money(
    breakdown.realizationCostAmount +
    breakdown.proceedingsCostAmount +
    breakdown.executionCostAmount +
    breakdown.otherCostAmount
  );
  breakdown.executionTotalAmount = money(
    breakdown.principalAmount +
    breakdown.generalInterestAmount +
    breakdown.penaltyAmount +
    breakdown.delayInterestAmount +
    breakdown.otherFeeAmount
  );
  return breakdown;
}

function parseRunAmountLines(runRow) {
  const snapshot = parseJson(runRow?.input_snapshot_json, {});
  const amountLines = Array.isArray(snapshot?.amountLines) ? snapshot.amountLines : [];
  return bucketAmountLines(amountLines);
}

async function loadClaimBreakdown(client, tenantId, caseId) {
  try {
    const { rows } = await client.query(
      `SELECT category, amount
         FROM tenant_app.case_claim_items
        WHERE tenant_id = $1 AND case_id = $2 AND COALESCE(enabled, TRUE) = TRUE
        ORDER BY sort_order ASC, created_at ASC NULLS LAST, id ASC`,
      [tenantId, caseId]
    );
    return bucketAmountLines(rows);
  } catch (error) {
    if (error?.code === "42P01") return emptyBreakdown();
    throw error;
  }
}

async function loadInterestRun(client, tenantId, caseId, runId) {
  try {
    const clauses = ["tenant_id = $1", "case_id = $2"];
    const values = [tenantId, caseId];
    if (runId) {
      clauses.push(`id = $${values.length + 1}`);
      values.push(runId);
    } else {
      clauses.push(`status IN ('CONFIRMED', 'LOCKED')`);
    }
    const hasLockedAt = await hasTableColumn(client, "tenant_app", "case_interest_calc_runs", "locked_at");
    const { rows } = await client.query(
      `SELECT *
         FROM tenant_app.case_interest_calc_runs
        WHERE ${clauses.join(" AND ")}
        ORDER BY ${hasLockedAt ? "COALESCE(locked_at, confirmed_at, created_at)" : "COALESCE(confirmed_at, created_at)"} DESC,
                 created_at DESC
        LIMIT 1`,
      values
    );
    return rows[0] || null;
  } catch (error) {
    if (error?.code === "42P01") return null;
    throw error;
  }
}

async function loadDelayRun(client, tenantId, caseId, runId) {
  try {
    const clauses = ["tenant_id = $1", "case_id = $2"];
    const values = [tenantId, caseId];
    if (runId) {
      clauses.push(`id = $${values.length + 1}`);
      values.push(runId);
    } else {
      clauses.push(`(status = 'LOCKED' OR COALESCE(is_trial, TRUE) = FALSE)`);
    }
    const hasLockedAt = await hasTableColumn(client, "tenant_app", "case_delay_calc_runs", "locked_at");
    const { rows } = await client.query(
      `SELECT *
         FROM tenant_app.case_delay_calc_runs
        WHERE ${clauses.join(" AND ")}
        ORDER BY CASE WHEN status = 'LOCKED' THEN 0 ELSE 1 END,
                 ${hasLockedAt ? "COALESCE(locked_at, updated_at, created_at)" : "COALESCE(updated_at, created_at)"} DESC,
                 created_at DESC
        LIMIT 1`,
      values
    );
    return rows[0] || null;
  } catch (error) {
    if (error?.code === "42P01") return null;
    throw error;
  }
}

function toSummarySnapshot(summary) {
  return {
    version: 1,
    sourceType: summary.amountSourceType,
    sourceNote: summary.amountSourceNote || null,
    calculationBaseDate: summary.calculationBaseDate || null,
    display: {
      principalAmount: summary.principalAmount,
      interestAmount: summary.interestAmount,
      penaltyAmount: summary.penaltyAmount,
      delayInterestAmount: summary.delayInterestAmount,
      otherFeeAmount: summary.otherFeeAmount,
      executionTotalAmount: summary.executionTotalAmount,
      calculationBaseDate: summary.calculationBaseDate || null,
    },
    detailed: {
      principalAmount: summary.principalAmount,
      generalInterestAmount: summary.interestAmount,
      overdueInterestAmount: summary.overdueInterestAmount,
      penaltyAmount: summary.penaltyAmount,
      delayOrdinaryInterestAmount: summary.delayOrdinaryInterestAmount,
      doubledDelayInterestAmount: summary.doubledDelayInterestAmount,
      realizationCostAmount: summary.realizationCostAmount,
      proceedingsCostAmount: summary.proceedingsCostAmount,
      executionCostAmount: summary.executionCostAmount,
      otherCostAmount: summary.otherCostAmount,
      otherFeeAmount: summary.otherFeeAmount,
      executionTotalAmount: summary.executionTotalAmount,
    },
    sources: summary.sources,
    claimCategories: summary.claimCategories,
    engineRefs: summary.engineRefs,
  };
}

function applyPreferredValue(currentValue, preferredValue) {
  const numeric = parseNumber(preferredValue);
  return numeric === null ? currentValue : money(numeric);
}

export async function computeCaseAmountSummary(client, {
  tenantId,
  caseId,
  caseRow = null,
  preferredSummary = null,
  sourceType = null,
  sourceNote = null,
  interestCalcRunId = null,
  delayCalcRunId = null,
} = {}) {
  const resolvedCaseRow = caseRow || (await client.query(
    `SELECT * FROM tenant_app.cases WHERE tenant_id = $1 AND id = $2 LIMIT 1`,
    [tenantId, caseId]
  )).rows[0] || null;
  if (!resolvedCaseRow) {
    throw new Error(`case not found: ${caseId}`);
  }
  const stageData = parseJson(resolvedCaseRow.stage_data, {});
  const legacyLedger = stageData?.amountLedger && typeof stageData.amountLedger === "object" ? stageData.amountLedger : {};
  const claimBreakdown = await loadClaimBreakdown(client, tenantId, caseId);
  const interestRun = await loadInterestRun(client, tenantId, caseId, interestCalcRunId);
  const delayRun = await loadDelayRun(client, tenantId, caseId, delayCalcRunId);
  const interestRunBreakdown = interestRun ? parseRunAmountLines(interestRun) : emptyBreakdown();

  let principalAmount = claimBreakdown.principalAmount || money(resolvedCaseRow.principal_amount) || money(legacyLedger.principalAmount);
  let interestAmount = claimBreakdown.generalInterestAmount || money(resolvedCaseRow.interest_amount) || money(legacyLedger.interestAmount);
  let overdueInterestAmount = claimBreakdown.overdueInterestAmount || money(legacyLedger.overdueInterestAmount);
  let penaltyAmount = claimBreakdown.penaltyAmount || money(resolvedCaseRow.penalty_amount) || money(legacyLedger.penaltyAmount);
  let delayInterestAmount = claimBreakdown.delayInterestAmount || money(resolvedCaseRow.delay_interest_amount) || money(legacyLedger.delayInterestAmount);
  let otherFeeAmount = claimBreakdown.otherFeeAmount || money(resolvedCaseRow.other_fee_amount) || money(legacyLedger.otherFeeAmount);
  let delayOrdinaryInterestAmount = money(legacyLedger.delayOrdinaryInterestAmount);
  let doubledDelayInterestAmount = claimBreakdown.doubledDelayInterestAmount || money(legacyLedger.doubledDelayInterestAmount);
  const realizationCostAmount = claimBreakdown.realizationCostAmount || money(legacyLedger.realizationCostAmount);
  const proceedingsCostAmount = claimBreakdown.proceedingsCostAmount || money(legacyLedger.proceedingsCostAmount);
  const executionCostAmount = claimBreakdown.executionCostAmount || money(legacyLedger.executionCostAmount);
  const otherCostAmount = claimBreakdown.otherCostAmount || money(legacyLedger.otherCostAmount);
  let calculationBaseDate = pickDateOnly(
    preferredSummary?.calculationBaseDate,
    resolvedCaseRow.calculation_base_date,
    stageData?.calculationBaseDate,
    legacyLedger?.calculationBaseDate,
    interestRun?.calc_date,
    delayRun?.as_of_date
  );

  const sources = {
    principal: claimBreakdown.principalAmount > 0 ? "CLAIM_ITEMS" : "CASE_FIELD",
    interest: claimBreakdown.generalInterestAmount > 0 ? "CLAIM_ITEMS" : "CASE_FIELD",
    penalty: claimBreakdown.penaltyAmount > 0 ? "CLAIM_ITEMS" : "CASE_FIELD",
    delayInterest: claimBreakdown.delayInterestAmount > 0 ? "CLAIM_ITEMS" : "CASE_FIELD",
    otherFee: claimBreakdown.otherFeeAmount > 0 ? "CLAIM_ITEMS" : "CASE_FIELD"
  };

  if (interestRun) {
    const runOverdueAmount = money(parseNumber(interestRun.total_overdue) ?? interestRunBreakdown.overdueInterestAmount);
    principalAmount = money(parseNumber(interestRun.total_principal) ?? interestRunBreakdown.principalAmount ?? principalAmount);
    interestAmount = money((parseNumber(interestRun.total_interest) ?? interestRunBreakdown.generalInterestAmount ?? interestAmount) + runOverdueAmount);
    penaltyAmount = money(parseNumber(interestRun.penalty_total) ?? interestRunBreakdown.penaltyAmount ?? penaltyAmount);
    delayInterestAmount = money(parseNumber(interestRun.delay_interest_total) ?? interestRunBreakdown.delayInterestAmount ?? delayInterestAmount);
    otherFeeAmount = money(interestRunBreakdown.otherFeeAmount || parseNumber(interestRun.total_fees) || otherFeeAmount);
    overdueInterestAmount = runOverdueAmount;
    delayOrdinaryInterestAmount = money(delayOrdinaryInterestAmount || 0);
    doubledDelayInterestAmount = money(interestRunBreakdown.doubledDelayInterestAmount || doubledDelayInterestAmount);
    calculationBaseDate = pickDateOnly(interestRun.calc_date, calculationBaseDate);
    sources.principal = "INTEREST_CALC_RUN";
    sources.interest = "INTEREST_CALC_RUN";
    sources.penalty = "INTEREST_CALC_RUN";
    sources.delayInterest = "INTEREST_CALC_RUN";
    sources.otherFee = interestRunBreakdown.otherFeeAmount > 0 ? "INTEREST_CALC_RUN" : sources.otherFee;
  }

  if (delayRun) {
    const delayGeneral = money(parseNumber(delayRun.general_interest_total));
    const delayDoubled = money(parseNumber(delayRun.doubled_interest_total));
    delayOrdinaryInterestAmount = delayGeneral;
    doubledDelayInterestAmount = delayDoubled;
    delayInterestAmount = money(delayGeneral + delayDoubled);
    calculationBaseDate = pickDateOnly(delayRun.as_of_date, calculationBaseDate);
    sources.delayInterest = "DELAY_CALC_RUN";
  }

  principalAmount = applyPreferredValue(principalAmount, preferredSummary?.principalAmount);
  interestAmount = applyPreferredValue(interestAmount, preferredSummary?.interestAmount);
  penaltyAmount = applyPreferredValue(penaltyAmount, preferredSummary?.penaltyAmount);
  delayInterestAmount = applyPreferredValue(delayInterestAmount, preferredSummary?.delayInterestAmount);
  otherFeeAmount = applyPreferredValue(otherFeeAmount, preferredSummary?.otherFeeAmount);
  overdueInterestAmount = applyPreferredValue(overdueInterestAmount, preferredSummary?.overdueInterestAmount);
  delayOrdinaryInterestAmount = applyPreferredValue(delayOrdinaryInterestAmount, preferredSummary?.delayOrdinaryInterestAmount);
  doubledDelayInterestAmount = applyPreferredValue(doubledDelayInterestAmount, preferredSummary?.doubledDelayInterestAmount);

  let executionTotalAmount = money(principalAmount + interestAmount + penaltyAmount + delayInterestAmount + otherFeeAmount);
  if (parseNumber(preferredSummary?.executionTotalAmount) !== null) {
    executionTotalAmount = money(preferredSummary.executionTotalAmount);
  } else if (executionTotalAmount === 0 && parseNumber(resolvedCaseRow.execution_total_amount) !== null) {
    executionTotalAmount = money(resolvedCaseRow.execution_total_amount);
  } else if (executionTotalAmount === 0 && money(legacyLedger.executionTotalAmount) > 0) {
    executionTotalAmount = money(legacyLedger.executionTotalAmount);
  }

  const amountSourceType = sourceType || (interestRun ? "INTEREST_CALC_RUN" : delayRun ? "DELAY_CALC_RUN" : claimBreakdown.executionTotalAmount > 0 ? "CLAIM_ITEMS" : "CASE_FIELDS");
  const amountSourceNote = String(sourceNote || resolvedCaseRow.amount_source_note || legacyLedger.amountSourceNote || "").trim() || null;
  const executionTotalMismatch = parseNumber(preferredSummary?.executionTotalAmount) !== null && Math.abs(money(preferredSummary.executionTotalAmount) - money(principalAmount + interestAmount + penaltyAmount + delayInterestAmount + otherFeeAmount)) > 0.01;

  return {
    principalAmount,
    interestAmount,
    overdueInterestAmount,
    penaltyAmount,
    delayInterestAmount,
    delayOrdinaryInterestAmount,
    doubledDelayInterestAmount,
    realizationCostAmount,
    proceedingsCostAmount,
    executionCostAmount,
    otherCostAmount,
    otherFeeAmount,
    executionTotalAmount,
    calculationBaseDate,
    amountSourceType,
    amountSourceNote,
    claimCategories: claimBreakdown.categories,
    engineRefs: {
      interestCalcRunId: interestRun?.id || null,
      delayCalcRunId: delayRun?.id || null,
    },
    sources,
    executionTotalMismatch,
  };
}

export async function syncCaseAmountSummary(client, {
  tenantId,
  caseId,
  caseRow = null,
  preferredSummary = null,
  sourceType = null,
  sourceNote = null,
  interestCalcRunId = null,
  delayCalcRunId = null,
} = {}) {
  const summary = await computeCaseAmountSummary(client, {
    tenantId,
    caseId,
    caseRow,
    preferredSummary,
    sourceType,
    sourceNote,
    interestCalcRunId,
    delayCalcRunId,
  });

  const snapshotJson = JSON.stringify(toSummarySnapshot(summary));
  if (await hasTableColumn(client, "tenant_app", "cases", "stage_data")) {
    const stageDataType = await getTableColumnDataType(client, "tenant_app", "cases", "stage_data");
    const stageDataExpr = stageDataType === "json"
      ? `(COALESCE(stage_data::jsonb, '{}'::jsonb) || jsonb_build_object('amountLedger', $3::jsonb))::json`
      : `COALESCE(stage_data, '{}'::jsonb) || jsonb_build_object('amountLedger', $3::jsonb)`;
    await client.query(
      `UPDATE tenant_app.cases
          SET stage_data = ${stageDataExpr}
        WHERE tenant_id = $1 AND id = $2`,
      [tenantId, caseId, snapshotJson]
    );
  }

  const updates = [];
  const values = [];
  const push = async (column, value, cast = "") => {
    if (!(await hasTableColumn(client, "tenant_app", "cases", column))) return;
    values.push(value);
    updates.push(`${column} = $${values.length}${cast ? `::${cast}` : ""}`);
  };

  await push("principal_amount", summary.principalAmount);
  await push("interest_amount", summary.interestAmount);
  await push("penalty_amount", summary.penaltyAmount);
  await push("delay_interest_amount", summary.delayInterestAmount);
  await push("other_fee_amount", summary.otherFeeAmount);
  await push("execution_total_amount", summary.executionTotalAmount);
  await push("calculation_base_date", summary.calculationBaseDate);
  await push("amount_source_type", summary.amountSourceType);
  await push("amount_source_note", summary.executionTotalMismatch
    ? `${summary.amountSourceNote || ""}${summary.amountSourceNote ? "；" : ""}执行总金额与分项合计不一致，已按显式总额保留。`
    : summary.amountSourceNote);
  await push("amount_summary_json", snapshotJson, "jsonb");

  if (updates.length > 0) {
    const hasUpdatedAt = await hasTableColumn(client, "tenant_app", "cases", "updated_at");
    const sql = `UPDATE tenant_app.cases
                    SET ${updates.join(", ")}${hasUpdatedAt ? ", updated_at = NOW()" : ""}
                  WHERE tenant_id = $${values.length + 1} AND id = $${values.length + 2}`;
    values.push(tenantId, caseId);
    await client.query(sql, values);
  }

  return summary;
}