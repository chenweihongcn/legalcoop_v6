/**
 * Case Create Pipeline v3 — 11-Step Orchestration Engine
 * Based on: LegalCoop_新建案件引擎闭环规范_v1.0.md §11
 *
 * This module exports `runCreateCasePipeline(pool, req)` which executes
 * all 11 steps inside a single DB transaction.
 */

// ── helpers (inline, no external deps) ──

function genId(prefix, len = 8) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `${prefix}-${s}`;
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      try { resolve(JSON.parse(data || "{}")); }
      catch { resolve({}); }
    });
    req.on("error", reject);
  });
}

async function hasTableColumn(client, schema, table, column) {
  const result = await client.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = $2 AND column_name = $3
     ) AS exists`,
    [schema, table, column]
  );
  return !!result.rows[0]?.exists;
}

async function hasTable(client, qualifiedTableName) {
  const result = await client.query(`SELECT to_regclass($1) IS NOT NULL AS exists`, [qualifiedTableName]);
  return !!result.rows[0]?.exists;
}

// ── Validation helpers ──

const VALID_CASE_TYPES = ["FULL_PROCESS", "SINGLE_MATTER"];
const VALID_INTAKE_MODES = ["QUICK", "STANDARD", "PROFESSIONAL"];
const VALID_STAGES = [
  "PRE_PROCEDURE_NOT_STARTED", "PRE_PROCEDURE_ONGOING", "PRE_EXECUTION",
  "EXECUTION_APPLICATION", "FIRST_ENFORCEMENT", "POST_TERMINATION_THIS_TIME_MANAGING",
  "RESTORED_ENFORCEMENT", "POST_TERMINATED_EXECUTION"
];

function normalizeCaseType(raw) {
  const s = String(raw || "").trim().toUpperCase();
  if (!s) return "";
  if (s.includes("SINGLE_MATTER")) return "SINGLE_MATTER";
  if (s.includes("FULL_PROCESS")) return "FULL_PROCESS";
  if (s === "SINGLE") return "SINGLE_MATTER";
  if (s === "FULL") return "FULL_PROCESS";
  return s;
}

function sanitizeSingleMatterSelection(profile) {
  const mainItemCode = String(profile?.mainItemCode || "").trim();
  const rawSubCodes = Array.isArray(profile?.subItemCodes) ? profile.subItemCodes : [];
  const subItemCodes = [...new Set(
    rawSubCodes
      .map((code) => String(code || "").trim())
      .filter(Boolean)
  )].filter((code) => code !== mainItemCode);

  return {
    mainItemCode,
    subItemCodes: [],
    hasExtraSelections: subItemCodes.length > 0,
  };
}

function mapMainStatusToLawyerEntryStage(mainStatusCode) {
  const map = {
    PRE_PROCEDURE_NOT_STARTED: "PRE_PROCEDURE_NOT_STARTED_ENTRY",
    PRE_PROCEDURE_ONGOING: "PRE_PROCEDURE_ONGOING_ENTRY",
    PRE_EXECUTION: "PRE_EXECUTION_ENTRY",
    EXECUTION_APPLICATION: "EXECUTION_APPLICATION_ENTRY",
    FIRST_ENFORCEMENT: "FIRST_ENFORCEMENT_ENTRY",
    POST_TERMINATION_THIS_TIME_MANAGING: "POST_TERMINATION_THIS_TIME_MANAGING_ENTRY",
    RESTORED_ENFORCEMENT: "RESTORED_ENFORCEMENT_ENTRY",
    POST_TERMINATED_EXECUTION: "POST_TERMINATED_EXECUTION_ENTRY",
  };
  return map[String(mainStatusCode || "").trim().toUpperCase()] || null;
}

// ── Pipeline Steps ──

/**
 * Step 1: Validate + Sanitize
 */
function step1_validateAndSanitize(ctx) {
  const { payload } = ctx;
  const errors = [];
  payload.caseType = normalizeCaseType(payload.caseType);

  if (!payload.caseType || !VALID_CASE_TYPES.includes(payload.caseType)) {
    errors.push("caseType 必须为 FULL_PROCESS 或 SINGLE_MATTER");
  }
  if (!payload.intakeMode || !VALID_INTAKE_MODES.includes(payload.intakeMode)) {
    errors.push("intakeMode 必须为 QUICK, STANDARD 或 PROFESSIONAL");
  }

  if (payload.caseType === "FULL_PROCESS") {
    if (payload.fullProcessProfile?.entryStage && !VALID_STAGES.includes(payload.fullProcessProfile.entryStage)) {
      errors.push("全流程案件接入起点不合法");
    }
  }
  if (payload.caseType === "SINGLE_MATTER") {
    const sanitized = sanitizeSingleMatterSelection(payload.singleMatterProfile || {});
    if (!sanitized.mainItemCode) {
      errors.push("单一事项案件必须选择 1 个可建档主事项");
    }
    if (sanitized.hasExtraSelections) {
      errors.push("单一事项案件只能选择 1 个可建档主事项，不允许附加子事项");
    }
    if (payload.singleMatterProfile) {
      payload.singleMatterProfile.mainItemCode = sanitized.mainItemCode;
      payload.singleMatterProfile.subItemCodes = sanitized.subItemCodes;
    }
  }

  if (!payload.baseInfo?.caseName?.trim()) errors.push("案件名称不能为空");
  if (!payload.clientInfo?.clientName?.trim()) errors.push("委托客户名称不能为空");

  payload.roleAssignments = payload.roleAssignments || { principalId: "", assistantIds: [] };

  if (errors.length > 0) {
    const err = new Error(errors.join("; "));
    err.statusCode = 400;
    throw err;
  }

  // Sanitize: strip fields not visible in current intake_mode
  if (payload.intakeMode === "QUICK") {
    payload.claimItems = [];
    payload.clues = payload.clues?.slice(0, 1) || [];
    payload.assets = [];
  }

  return payload;
}

/**
 * Step 2: Create case main record
 */
async function step2_createCaseRecord(client, ctx) {
  const { tenantId, userId, payload } = ctx;
  const caseId = genId("CASE");
  const caseNo = ctx.caseNo; // Already generated outside the transaction to prevent pg abort on missing sequence

  const isFullProcess = payload.caseType === "FULL_PROCESS";
  const processEntryStage = isFullProcess ? payload.fullProcessProfile?.entryStage : null;
  const mainItemCode = !isFullProcess ? payload.singleMatterProfile?.mainItemCode : null;
  const principalId = payload.roleAssignments?.principalId?.trim() || userId;

  await client.query(
    `INSERT INTO tenant_app.cases
      (id, tenant_id, case_no, case_title, client_name, stage_code, case_type, intake_mode,
       process_entry_stage, current_stage, main_item_code,
       case_close_rule, collection_goal, source_action,
       battle_center_initialized, intake_initialized,
       principal_id, owner_user_id, case_status,
       principal_amount, currency_code, client_visible,
       track_investigation_open,
       created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,NOW(),NOW())`,
    [
      caseId, tenantId, caseNo,
      payload.baseInfo.caseName.trim(),                                     // case_title
      payload.clientInfo?.clientName?.trim() || "未命名客户",                 // client_name (NOT NULL)
      processEntryStage || "INTAKE",                                        // stage_code
      payload.caseType,                                                     // case_type
      payload.intakeMode,                                                   // intake_mode
      processEntryStage,                                                    // process_entry_stage
      processEntryStage,                                                    // current_stage
      mainItemCode,                                                         // main_item_code
      isFullProcess ? "STAGE_COMPLETION" : "ITEM_COMPLETION",               // case_close_rule
      isFullProcess,                                                        // collection_goal
      "CREATE_CASE",                                                        // source_action
      false,                                                                // battle_center_initialized
      false,                                                                // intake_initialized
      principalId,                                                          // principal_id
      userId,                                                               // owner_user_id
      "ACTIVE",                                                             // case_status
      payload.baseInfo.amount || 0,                                         // principal_amount
      "CNY",                                                                // currency_code
      false,                                                                // client_visible
      true,                                                                 // track_investigation_open
    ]
  );

  ctx.caseId = caseId;
  ctx.caseNo = caseNo;
  return { caseId, caseNo };
}

/**
 * Step 3: Link parties (subjects)
 */
async function step3_linkParties(client, ctx) {
  const { tenantId, userId, payload, caseId } = ctx;
  const parties = Array.isArray(payload.parties) ? payload.parties : [];
  let partyCount = 0;

  for (const party of parties) {
    if (!party.name?.trim()) continue;

    // Create subject record
    const subjectId = genId("SUB");
    let subjectKind = "NATURAL_PERSON";
    if (party.type === "LEGAL_ENTITY" || party.type === "COMPANY") subjectKind = "ENTERPRISE";
    else if (party.type === "NON_LEGAL_ENTITY" || party.type === "OTHER") subjectKind = "OTHER_ORG";
    else if (party.type === "NATURAL_PERSON" || party.type === "INDIVIDUAL") subjectKind = "NATURAL_PERSON";

    await client.query(
      `INSERT INTO tenant_app.subjects
        (id, tenant_id, name, subject_kind, id_no_masked, mobile_masked, source_type, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE')`,
      [
        subjectId, tenantId, party.name.trim(), subjectKind,
        party.idNumberOrUscc || null,
        party.phone || null,
        party.sourceType || "MANUAL"
      ]
    );

    // Create case_parties linkage
    const partyId = genId("CP");
    const roleMap = {
      "RIGHT_OWNER": "APPLICANT", "APPLICANT": "APPLICANT",
      "OPPOSITE": "RESPONDENT", "RESPONDENT": "RESPONDENT",
      "GUARANTOR": "GUARANTOR"
    };
    const roleInCase = roleMap[(party.role || "").toUpperCase()] || "RELATED";

    await client.query(
      `INSERT INTO tenant_app.case_parties
        (id, tenant_id, case_id, subject_id, role_in_case, party_type, is_primary, source_type, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [partyId, tenantId, caseId, subjectId, roleInCase, party.type || "NATURAL_PERSON", partyCount === 0, party.sourceType || "MANUAL", userId]
    );
    partyCount++;
  }

  ctx.partyCount = partyCount;
}

/**
 * Step 4: Create business profile (dynamic data stored as JSONB on cases)
 */
async function step4_createBusinessProfile(client, ctx) {
  const { tenantId, caseId, payload } = ctx;
  const businessData = payload.businessData || {};

  // Store business data + client info as enrichment on the case
  if (Object.keys(businessData).length > 0 || payload.clientInfo) {
    const enrichment = {
      clientInfo: payload.clientInfo || {},
      businessData,
      causeOfAction: payload.baseInfo?.causeOfAction || null,
      filingCourt: payload.baseInfo?.filingCourt || null,
      intakeDate: payload.baseInfo?.intakeDate || null,
      amountValueType: payload.baseInfo?.amountValueType || "EXACT",
    };

    const hasCaseStageData = await hasTableColumn(client, "tenant_app", "cases", "stage_data");
    if (!hasCaseStageData) {
      console.warn("[pipeline] tenant_app.cases.stage_data not found, skipping business profile enrichment");
      return;
    }

    // Use stage_data JSONB column on cases to store enrichment when available.
    await client.query(
      `UPDATE tenant_app.cases SET stage_data = $1::jsonb WHERE id = $2 AND tenant_id = $3`,
      [JSON.stringify(enrichment), caseId, tenantId]
    );
  }
}

/**
 * Step 5: Write supplementary data (clues, assets, claimItems, attachments)
 */
async function step5_writeSupplementary(client, ctx) {
  const { tenantId, userId, caseId, payload } = ctx;

  // Clues
  const clues = Array.isArray(payload.clues) ? payload.clues : [];
  for (const clue of clues) {
    if (!clue.summary?.trim()) continue;
    await client.query(
      `INSERT INTO tenant_app.asset_clues
        (id, tenant_id, case_id, clue_type, title, source_type, detail_json, verification_status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'PENDING', $8)`,
      [
        genId("CLUE"), tenantId, caseId,
        clue.clueType || "OTHER",
        clue.summary.trim().substring(0, 256),
        clue.sourceType || "PARTY_REPORT",
        JSON.stringify({ summary: clue.summary, notes: clue.notes || null }),
        userId
      ]
    );
  }
  ctx.clueCount = clues.filter(c => c.summary?.trim()).length;

  // Claim items (amounts)
  const claims = Array.isArray(payload.claimItems) ? payload.claimItems : [];
  for (let i = 0; i < claims.length; i++) {
    const ci = claims[i];
    if (!ci.itemCode?.trim()) continue;
    // Check if case_claim_items table exists, write if so
    try {
      await client.query(
        `INSERT INTO tenant_app.case_claim_items
          (id, tenant_id, case_id, category, label, amount, currency, amount_mode, sort_order, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,'CNY','FIXED',$7,$8)`,
        [genId("CI"), tenantId, caseId, ci.itemCode, ci.itemCode, ci.amount || 0, i, userId]
      );
    } catch (e) {
      // Table may not exist yet in some environments, skip gracefully
      if (!e.message.includes("does not exist")) throw e;
    }
  }

  // Assets
  const assets = Array.isArray(payload.assets) ? payload.assets : [];
  for (const asset of assets) {
    if (!asset.level1Type?.trim()) continue;
    await client.query(
      `INSERT INTO tenant_app.asset_clues
        (id, tenant_id, case_id, clue_type, title, source_type, detail_json, verification_status, created_by)
       VALUES ($1, $2, $3, 'ASSET', $4, $5, $6::jsonb, 'PENDING', $7)`,
      [
        genId("ASSET"), tenantId, caseId,
        `${asset.level1Type}${asset.level2Type ? "/" + asset.level2Type : ""}`,
        asset.sourceType || "MANUAL",
        JSON.stringify({ level1Type: asset.level1Type, level2Type: asset.level2Type, valuation: asset.valuation }),
        userId
      ]
    );
  }

  // Attachments - skip for now (file upload is separate concern)
}

/**
 * Step 6: Init stage (full process) or items (single matter)
 */
async function step6_initStageOrItems(client, ctx) {
  const { tenantId, userId, caseId, payload } = ctx;

  if (payload.caseType === "SINGLE_MATTER" && payload.singleMatterProfile) {
    const { mainItemCode, subItemCodes = [] } = sanitizeSingleMatterSelection(payload.singleMatterProfile);

    // Main item
    await client.query(
      `INSERT INTO tenant_app.case_single_items
        (id, tenant_id, case_id, item_code, item_type, item_name, item_status, responsible_id)
       VALUES ($1, $2, $3, $4, 'MAIN', $5, 'OPEN', $6)`,
      [genId("CSI"), tenantId, caseId, mainItemCode, mainItemCode, payload.roleAssignments?.principalId || userId]
    );

    // Sub items
    for (const subCode of subItemCodes) {
      await client.query(
        `INSERT INTO tenant_app.case_single_items
          (id, tenant_id, case_id, item_code, item_type, item_name, item_status)
         VALUES ($1, $2, $3, $4, 'SUB', $5, 'OPEN')`,
        [genId("CSI"), tenantId, caseId, subCode, subCode]
      );
    }
    ctx.itemCount = 1 + subItemCodes.length;
  }
}

/**
 * Step 7: Init tasks from stage templates
 */
async function step7_initTasks(client, ctx) {
  const { tenantId, userId, caseId, payload } = ctx;
  let taskCount = 0;
  let stageTaskCount = 0;

  // Try to load task templates from dictionary-driven stage task template table
  let templateJson = null;

  if (payload.caseType === "FULL_PROCESS" && payload.fullProcessProfile?.entryStage) {
    try {
      await client.query("SAVEPOINT sp_stage_task_template");
      const res = await client.query(
        `SELECT task_code, task_name, task_type, task_category, required_flag, sort_no, owner_role_code, default_due_days
         FROM tenant_app.case_stage_task_template
         WHERE tenant_id = $1 AND main_status_code = $2 AND enabled = TRUE
         ORDER BY sort_no, task_code`,
        [tenantId, payload.fullProcessProfile.entryStage]
      );
      if (res.rows.length > 0) {
        templateJson = res.rows.map((row) => ({
          code: row.task_code,
          title: row.task_name,
          taskType: row.task_type,
          taskCategory: row.task_category,
          requiredFlag: !!row.required_flag,
          sortNo: row.sort_no,
          ownerRoleCode: row.owner_role_code,
          defaultDueDays: row.default_due_days
        }));
      }
      await client.query("RELEASE SAVEPOINT sp_stage_task_template");
    } catch (e) {
      await client.query("ROLLBACK TO SAVEPOINT sp_stage_task_template");
      console.warn("[pipeline] case_stage_task_template query failed:", e.message);
    }
  }

  // SINGLE_MATTER no longer reads legacy stage_required_field_rule.default_task_templates.
  // Keep default fallback tasks below until single-matter task templates are fully dictionary-driven.

  // Parse templates and insert tasks
  let templates = [];
  if (templateJson) {
    if (typeof templateJson === "string") {
      try { templates = JSON.parse(templateJson); } catch { templates = []; }
    } else if (Array.isArray(templateJson)) {
      templates = templateJson;
    }
  }

  // Check if case_tasks table exists
  try {
    await client.query("SAVEPOINT sp_case_tasks");
    for (const tpl of templates) {
      const title = typeof tpl === "string" ? tpl : (tpl.title || tpl.name || "待办任务");
      const taskId = genId("TASK");
      await client.query(
        `INSERT INTO tenant_app.case_tasks
          (id, tenant_id, case_id, title, status, priority, assignee_user_id, created_by, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'TODO', 'NORMAL', $5, $6, NOW(), NOW())`,
        [taskId, tenantId, caseId, title, userId, userId]
      );
      taskCount++;

      if (payload.caseType === "FULL_PROCESS" && payload.fullProcessProfile?.entryStage && typeof tpl !== "string") {
        await client.query(
          `INSERT INTO tenant_app.case_stage_task (
            tenant_id, case_id, main_status_code, task_code, task_name, task_type,
            task_category, task_status, owner_role_code, owner_user_id, created_by, updated_by
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,'NOT_STARTED',$8,$9,$10,$10)
          ON CONFLICT (tenant_id, case_id, main_status_code, task_code) DO NOTHING`,
          [
            tenantId,
            caseId,
            payload.fullProcessProfile.entryStage,
            tpl.code || title,
            title,
            tpl.taskType || "REVIEW",
            tpl.taskCategory || "GENERAL",
            tpl.ownerRoleCode || payload.roleAssignments?.principalId || null,
            payload.roleAssignments?.principalId || userId,
            userId,
          ]
        );
        stageTaskCount++;
      }
    }
    await client.query("RELEASE SAVEPOINT sp_case_tasks");
  } catch (e) {
    await client.query("ROLLBACK TO SAVEPOINT sp_case_tasks");
    if (!e.message.includes("does not exist")) throw e;
    console.warn("[pipeline] case_tasks table not found, skipping task init:", e.message);
  }

  ctx.taskCount = taskCount;
  ctx.stageTaskCount = stageTaskCount;
}

async function step7b_initCurrentStatus(client, ctx) {
  const { caseId, userId, payload } = ctx;
  if (payload.caseType !== "FULL_PROCESS" || !payload.fullProcessProfile?.entryStage) {
    return;
  }
  const hasCurrentStatusTable = await hasTable(client, "tenant_app.case_current_status");
  const hasStatusHistoryTable = await hasTable(client, "tenant_app.case_status_history");
  if (!hasCurrentStatusTable || !hasStatusHistoryTable) {
    console.warn("[pipeline] case_current_status/case_status_history missing, skipping current status init");
    return;
  }
  const mainStatusCode = String(payload.fullProcessProfile.entryStage || "").trim().toUpperCase();
  await client.query(
    `INSERT INTO tenant_app.case_current_status (
      case_id, main_status_code, pre_procedure_type_code, execution_progress_status_code,
      execution_close_type_code, termination_reason_code, lawyer_entry_stage_code,
      is_recoverable, updated_at, updated_by
    ) VALUES ($1,$2,NULL,NULL,NULL,NULL,$3,$4,NOW(),$5)
    ON CONFLICT (case_id) DO UPDATE SET
      main_status_code = EXCLUDED.main_status_code,
      lawyer_entry_stage_code = EXCLUDED.lawyer_entry_stage_code,
      is_recoverable = EXCLUDED.is_recoverable,
      updated_at = NOW(),
      updated_by = EXCLUDED.updated_by`,
    [caseId, mainStatusCode, mapMainStatusToLawyerEntryStage(mainStatusCode), mainStatusCode === "POST_TERMINATION_THIS_TIME_MANAGING", userId]
  );

  await client.query(
    `INSERT INTO tenant_app.case_status_history (
      case_id, main_status_code, pre_procedure_type_code, execution_progress_status_code,
      execution_close_type_code, termination_reason_code, lawyer_entry_stage_code,
      is_recoverable, changed_at, changed_by, remark
    ) VALUES ($1,$2,NULL,NULL,NULL,NULL,$3,$4,NOW(),$5,'INIT_FROM_CREATE_PIPELINE')`,
    [caseId, mainStatusCode, mapMainStatusToLawyerEntryStage(mainStatusCode), mainStatusCode === "POST_TERMINATION_THIS_TIME_MANAGING", userId]
  );
}

/**
 * Step 8: Init battle center (mark case as initialized)
 */
async function step8_initBattleCenter(client, ctx) {
  const { tenantId, caseId } = ctx;
  await client.query(
    `UPDATE tenant_app.cases
     SET intake_initialized = TRUE, battle_center_initialized = TRUE, updated_at = NOW()
     WHERE id = $1 AND tenant_id = $2`,
    [caseId, tenantId]
  );
}

/**
 * Step 9: Dispose draft (if draftId present)
 */
async function step9_disposeDraft(client, ctx) {
  const { tenantId, payload } = ctx;
  if (payload.draftId) {
    try {
      if (!await hasTable(client, "tenant_app.case_intake_draft")) {
        return;
      }
      await client.query("SAVEPOINT sp_dispose_draft");
      const hasDraftNo = await hasTableColumn(client, "tenant_app", "case_intake_draft", "draft_no");
      const hasDeleted = await hasTableColumn(client, "tenant_app", "case_intake_draft", "deleted");
      const hasUpdatedAt = await hasTableColumn(client, "tenant_app", "case_intake_draft", "updated_at");
      const targetPredicate = hasDraftNo ? "(id = $1 OR draft_no = $1)" : "id = $1";
      if (hasDeleted) {
        const setClauses = ["deleted = TRUE"];
        if (hasUpdatedAt) setClauses.push("updated_at = NOW()");
        await client.query(
          `UPDATE tenant_app.case_intake_draft
           SET ${setClauses.join(", ")}
           WHERE ${targetPredicate} AND tenant_id = $2`,
          [payload.draftId, tenantId]
        );
      } else {
        await client.query(
          `DELETE FROM tenant_app.case_intake_draft
           WHERE ${targetPredicate} AND tenant_id = $2`,
          [payload.draftId, tenantId]
        );
      }
      await client.query("RELEASE SAVEPOINT sp_dispose_draft");
    } catch (e) {
      await client.query("ROLLBACK TO SAVEPOINT sp_dispose_draft");
      console.warn("[pipeline] case_intake_draft update failed:", e.message);
    }
  }
}

/**
 * Step 10: Write audit log
 */
async function step10_writeAuditLog(client, ctx) {
  const { tenantId, userId, caseId, caseNo, requestIp, payload } = ctx;
  const eventId = genId("AE");
  const stageOrItem = payload.caseType === "FULL_PROCESS"
    ? payload.fullProcessProfile?.entryStage
    : payload.singleMatterProfile?.mainItemCode;

  await client.query(
    `INSERT INTO tenant_app.audit_events
      (id, tenant_id, actor_user_id, action_code, target_type, target_id,
       result_code, reason, extra_json, created_at)
     VALUES ($1,$2,$3,'CASE_CREATED','CASE',$4,'SUCCESS',$5,$6::jsonb,NOW())`,
    [
      eventId, tenantId, userId, caseId,
      `案件创建: ${payload.baseInfo?.caseName || caseNo}`,
      JSON.stringify({
        caseType: payload.caseType,
        intakeMode: payload.intakeMode,
        entryStage: stageOrItem,
        submitIntent: payload.submitIntent,
        ip: requestIp,
      })
    ]
  );
}

/**
 * Step 11: Build result
 */
function step11_buildResult(ctx) {
  return {
    caseId: ctx.caseId,
    caseNo: ctx.caseNo,
    caseType: ctx.payload.caseType,
    intakeMode: ctx.payload.intakeMode,
    currentStage: ctx.payload.caseType === "FULL_PROCESS"
      ? ctx.payload.fullProcessProfile?.entryStage : null,
    mainItemCode: ctx.payload.caseType === "SINGLE_MATTER"
      ? ctx.payload.singleMatterProfile?.mainItemCode : null,
    caseName: ctx.payload.baseInfo?.caseName?.trim(),
    caseStatus: "ACTIVE",
    taskCount: ctx.taskCount || 0,
    partyCount: ctx.partyCount || 0,
    battleCenterReady: true,
    intakeInitialized: true,
  };
}


// ── Main Pipeline Executor ──

export async function runCreateCasePipeline(pool, req, extractTenantId, extractUserId) {
  const body = typeof req === "object" && req.on ? await parseBody(req) : req;
  const client = await pool.connect();

  try {
    // Build context — security-critical: tenantId/userId from server, NOT from payload
    const tenantId = typeof extractTenantId === "function" ? await extractTenantId(client, req) : extractTenantId;
    const userId = typeof extractUserId === "function" ? extractUserId(req) : extractUserId;

    if (!userId) {
      const err = new Error("Unauthorized");
      err.statusCode = 401;
      throw err;
    }

    const manualCaseNo = String(body.caseNo || body.baseInfo?.caseNo || body.basicInfo?.caseNo || "").trim();

    // Generate case_no BEFORE starting the main transaction
    let caseNo = manualCaseNo;
    if (!caseNo) {
      try {
        const seqRes = await client.query("SELECT tenant_app.next_case_no($1) AS case_no", [tenantId]);
        caseNo = seqRes.rows[0].case_no;
      } catch (seqErr) {
        if (seqErr.message.includes("next_case_no") || seqErr.message.includes("case_number_seq")) {
          // Fallback: generate a simple case_no
          caseNo = `LC-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}`;
        } else {
          throw seqErr;
        }
      }
    }

    // Begin transaction first so that set_config(..., true) inside extractTenantId works correctly as LOCAL to the txn
    await client.query("BEGIN");

    if (manualCaseNo) {
      const duplicateCaseNo = await client.query(
        `SELECT 1 FROM tenant_app.cases WHERE tenant_id=$1 AND case_no=$2 LIMIT 1`,
        [tenantId, manualCaseNo]
      );
      if (duplicateCaseNo.rows.length > 0) {
        const err = new Error("案件编号已存在，请更换");
        err.statusCode = 409;
        throw err;
      }
    }

    const ctx = {
      tenantId,
      userId,
      requestIp: req?.socket?.remoteAddress || req?.headers?.["x-forwarded-for"] || "unknown",
      userAgent: req?.headers?.["user-agent"] || "unknown",
      payload: body,
      // Populated by steps:
      caseId: null,
      caseNo: caseNo,
      taskCount: 0,
      partyCount: 0,
      itemCount: 0,
      clueCount: 0,
    };

    // Step 1: Validate (no DB)
    step1_validateAndSanitize(ctx);

    // Steps 2-10 (in-transaction)
    await step2_createCaseRecord(client, ctx);
    await step3_linkParties(client, ctx);
    await step4_createBusinessProfile(client, ctx);
    await step5_writeSupplementary(client, ctx);
    await step6_initStageOrItems(client, ctx);
    await step7_initTasks(client, ctx);
    await step7b_initCurrentStatus(client, ctx);
    await step8_initBattleCenter(client, ctx);
    await step9_disposeDraft(client, ctx);
    await step10_writeAuditLog(client, ctx);

    // Commit
    await client.query("COMMIT");

    // Step 11: Build result (no DB)
    const result = step11_buildResult(ctx);

    console.log(`[pipeline] case created: ${result.caseId} (${result.caseNo}) tasks=${result.taskCount}`);
    return result;

  } catch (err) {
    console.error(`[pipeline] Transaction aborted at step. Inner SQL error:`, err.message, err.detail, err.hint);
    try { await client.query("ROLLBACK"); } catch {}
    throw err;
  } finally {
    client.release();
  }
}
