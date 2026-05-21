package com.legalcoop.tenant.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.exception.ValidationException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.casecreate.dto.request.CaseCreateReq;
import com.legalcoop.tenant.casecreate.dto.request.AppendSingleItemsReq;
import com.legalcoop.tenant.casecreate.dto.request.ConvertToFullProcessReq;
import com.legalcoop.tenant.casecreate.dto.response.CaseCreateResp;
import com.legalcoop.tenant.casecreate.dto.response.ConversionResp;
import com.legalcoop.tenant.casecreate.dto.response.DraftDetailResp;
import com.legalcoop.tenant.casecreate.validator.AppendItemsValidator;
import com.legalcoop.tenant.casecreate.validator.CaseCreateValidator;
import com.legalcoop.tenant.casecreate.validator.ConvertToFullProcessValidator;
import com.legalcoop.tenant.casecreate.validator.SingleMatterCaseValidator;
import com.legalcoop.tenant.domain.enums.CaseType;
import com.legalcoop.tenant.domain.enums.ConversionApprovalStatus;
import com.legalcoop.tenant.domain.enums.FullProcessStage;
import com.legalcoop.tenant.domain.enums.IntakeMode;
import com.legalcoop.tenant.domain.enums.ItemRole;
import com.legalcoop.tenant.domain.enums.ItemStatus;
import com.legalcoop.tenant.domain.enums.SingleMatterCaseStatus;
import com.legalcoop.tenant.domain.enums.SourceAction;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;

@Service
public class CaseCreateService {

    private final JdbcTemplate jdbcTemplate;
    private final CaseIntakeConfigService caseIntakeConfigService;
    private final CaseDraftService caseDraftService;
    private final AuditLogService auditLogService;
    private final CaseCreateValidator caseCreateValidator;
    private final SingleMatterCaseValidator singleMatterCaseValidator;
    private final AppendItemsValidator appendItemsValidator;
    private final ConvertToFullProcessValidator convertToFullProcessValidator;
    private final SingleMatterAppendService singleMatterAppendService;
    private final FullProcessInitService fullProcessInitService;
    private final SingleMatterInitService singleMatterInitService;
    private final CaseBattleCenterService caseBattleCenterService;
    private final PartySharingService partySharingService;
    private final ObjectMapper objectMapper;

    public CaseCreateService(JdbcTemplate jdbcTemplate,
                             CaseIntakeConfigService caseIntakeConfigService,
                             CaseDraftService caseDraftService,
                             AuditLogService auditLogService,
                             CaseCreateValidator caseCreateValidator,
                             SingleMatterCaseValidator singleMatterCaseValidator,
                             AppendItemsValidator appendItemsValidator,
                             ConvertToFullProcessValidator convertToFullProcessValidator,
                             SingleMatterAppendService singleMatterAppendService,
                             FullProcessInitService fullProcessInitService,
                             SingleMatterInitService singleMatterInitService,
                             CaseBattleCenterService caseBattleCenterService,
                             PartySharingService partySharingService,
                             ObjectMapper objectMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.caseIntakeConfigService = caseIntakeConfigService;
        this.caseDraftService = caseDraftService;
        this.auditLogService = auditLogService;
        this.caseCreateValidator = caseCreateValidator;
        this.singleMatterCaseValidator = singleMatterCaseValidator;
        this.appendItemsValidator = appendItemsValidator;
        this.convertToFullProcessValidator = convertToFullProcessValidator;
        this.singleMatterAppendService = singleMatterAppendService;
        this.fullProcessInitService = fullProcessInitService;
        this.singleMatterInitService = singleMatterInitService;
        this.caseBattleCenterService = caseBattleCenterService;
        this.partySharingService = partySharingService;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getCreateConfig() {
        return caseIntakeConfigService.getIntakeConfig();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> stageOptions() {
        return caseIntakeConfigService.getStageOptions();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSingleItemOptions() {
        return caseIntakeConfigService.getSingleItemOptions();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSingleItemComboRules(String mainItemCode) {
        return caseIntakeConfigService.getSingleItemComboRules(mainItemCode);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getDynamicFormConfig(String caseTypeRaw,
                                                     String stageRaw,
                                                     String mainItemCode,
                                                     String intakeModeRaw) {
        return caseIntakeConfigService.getIntakeFormConfig(caseTypeRaw, stageRaw, mainItemCode, intakeModeRaw);
    }

    @Transactional
    public DraftDetailResp createDraft(Map<String, Object> payload) {
        return caseDraftService.createDraft(payload);
    }

    @Transactional(readOnly = true)
    public DraftDetailResp getDraftDetail(String draftId) {
        return caseDraftService.getDraftDetail(draftId);
    }

    @Transactional
    public DraftDetailResp updateDraft(String draftId, Map<String, Object> payload) {
        return caseDraftService.updateDraft(draftId, payload);
    }

    @Transactional
    public void deleteDraft(String draftId, Long version) {
        caseDraftService.deleteDraft(draftId, version);
    }

    @Transactional
    public CaseCreateResp createCase(CaseCreateReq req) {
        if (req == null) {
            throw new ValidationException("请求体不能为空");
        }

        CaseType caseType = req.caseType();
        IntakeMode intakeMode = req.intakeMode();
        if (caseType == null || intakeMode == null) {
            throw new ValidationException("caseType 和 intakeMode 不能为空");
        }

        caseCreateValidator.validate(req);

        Map<String, Object> baseInfo = req.baseInfo() == null ? Map.of() : req.baseInfo();
        Map<String, Object> clientInfo = req.clientInfo() == null ? Map.of() : req.clientInfo();
        Map<String, Object> roleAssignments = req.roleAssignments() == null ? Map.of() : req.roleAssignments();

        String caseName = requireText(readString(baseInfo, "caseName", null), "baseInfo.caseName");
        String clientName = requireText(readString(clientInfo, "clientName", null), "clientInfo.clientName");
        String principalId = requireText(readString(roleAssignments, "principalId", null), "roleAssignments.principalId");
        BigDecimal principalAmount = readDecimal(baseInfo, "amount", BigDecimal.ZERO);

        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        String caseId = "CASE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        String caseNo = nextCaseNumber(tenantId);
        String processEntryStage = null;
        String currentStage = null;
        String mainItemCode = null;
        String caseCloseRule = "ITEM_COMPLETION";
        boolean battleCenterInitialized = false;
        boolean initialTasksCreated = false;

        FullProcessStage requestedProcessEntryStage = null;
        if (caseType == CaseType.FULL_PROCESS) {
            requestedProcessEntryStage = req.fullProcessProfile() == null || req.fullProcessProfile().processEntryStage() == null
                ? FullProcessStage.CONSULTATION_ASSESSMENT
                : req.fullProcessProfile().processEntryStage();
            processEntryStage = requestedProcessEntryStage.name();
            currentStage = requestedProcessEntryStage.name();
            caseCloseRule = "PROCESS_COMPLETION";
        } else {
            mainItemCode = requireText(req.singleMatterProfile().mainItemCode(), "singleMatterProfile.mainItemCode").toUpperCase(Locale.ROOT);
            caseCloseRule = "ITEM_COMPLETION";
        }

        jdbcTemplate.update(
            "INSERT INTO tenant_app.cases " +
                "(id, tenant_id, case_no, case_title, stage_code, case_type, intake_mode, process_entry_stage, current_stage, main_item_code, " +
                "case_close_rule, source_action, from_case_id, principal_id, principal_amount, owner_user_id, " +
                "case_status, intake_initialized, battle_center_initialized, client_visible, created_at, updated_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'IN_PROGRESS', FALSE, FALSE, FALSE, NOW(), NOW())",
            caseId,
            tenantId,
            caseNo,
            caseName,
            "INTAKE",
            caseType.name(),
            intakeMode.name(),
            processEntryStage,
            currentStage,
            mainItemCode,
            caseCloseRule,
            SourceAction.CREATE_CASE.name(),
            null,
            principalId,
            principalAmount,
            userId
        );

        initializeParticipants(caseId, roleAssignments);
        linkParties(caseId, req.parties(), clientName);

        if (caseType == CaseType.FULL_PROCESS) {
            FullProcessStage stage = requestedProcessEntryStage == null ? FullProcessStage.CONSULTATION_ASSESSMENT : requestedProcessEntryStage;
            FullProcessInitService.InitResult initResult = fullProcessInitService.init(caseId, stage, principalId);
            currentStage = initResult.currentStage() == null ? null : initResult.currentStage().name();
            processEntryStage = stage.name();
            battleCenterInitialized = initResult.battleCenterInitialized();
            initialTasksCreated = initResult.taskIds() != null && !initResult.taskIds().isEmpty();
        } else {
            String requestedMainItemCode = mainItemCode;
            List<String> subItemCodes = req.singleMatterProfile().subItemCodes() == null ? List.of() : req.singleMatterProfile().subItemCodes();
            SingleMatterInitService.InitResult initResult = singleMatterInitService.init(caseId, requestedMainItemCode, subItemCodes, principalId);
            mainItemCode = initResult.mainItemCode();
            battleCenterInitialized = initResult.battleCenterInitialized();
            initialTasksCreated = initResult.taskIds() != null && !initResult.taskIds().isEmpty();
        }

        jdbcTemplate.update(
            "UPDATE tenant_app.cases SET process_entry_stage = ?, current_stage = ?, main_item_code = ?, intake_initialized = ?, battle_center_initialized = ?, updated_at = NOW() " +
                "WHERE tenant_id = ? AND id = ?",
            processEntryStage,
            currentStage,
            mainItemCode,
            initialTasksCreated,
            battleCenterInitialized,
            tenantId,
            caseId
        );

        insertClaimItems(caseId, req.claimItems());
        insertAssetClues(caseId, req.clues(), "CLUE");
        insertAssetClues(caseId, req.assets(), "ASSET");
        insertAttachments(caseId, req.attachments());
        insertProfileSnapshot(caseId, req);

        if (req.draftId() != null && !req.draftId().isBlank()) {
            jdbcTemplate.update(
                "UPDATE tenant_app.case_intake_draft SET updated_at = NOW(), version = version + 1, last_edited_by = ?, last_edited_at = NOW(), deleted = TRUE " +
                    "WHERE (id = ? OR draft_no = ?) AND tenant_id = ? AND last_edited_by = ? AND deleted = FALSE",
                userId, req.draftId(), req.draftId(), tenantId, userId
            );
        }

        auditLogService.logCaseWorkflowEvent(
            caseId,
            "CASE_CREATED",
            mapOf(
                "caseNo", caseNo,
                "caseType", caseType.name(),
                "intakeMode", intakeMode.name()
            )
        );

        return new CaseCreateResp(
            caseId,
            caseNo,
            caseType,
            caseType == CaseType.SINGLE_MATTER ? SingleMatterCaseStatus.IN_PROGRESS.name() : "IN_PROGRESS",
            currentStage,
            mainItemCode,
            battleCenterInitialized,
            initialTasksCreated,
            "/cases/" + caseId
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> findSharedPartyHit(String idNumberOrUscc) {
        String identity = requireText(idNumberOrUscc, "idNumberOrUscc");
        List<Map<String, Object>> rows = partySharingService.search(null, identity, identity, 1, 5);
        if (rows.isEmpty()) {
            return mapOf("hit", false, "candidates", List.of());
        }
        return mapOf("hit", true, "candidates", rows);
    }

    private String nextCaseNumber(String tenantId) {
        try {
            return jdbcTemplate.queryForObject("SELECT tenant_app.next_case_no(?)", String.class, tenantId);
        } catch (org.springframework.jdbc.BadSqlGrammarException e) {
            String msg = e.getMessage();
            if (msg != null && (msg.contains("function tenant_app.next_case_no") || msg.contains("relation \"tenant_app.case_number_seq\" does not exist"))) {
                throw new IllegalStateException("CONFIG_ERROR: missing case number sequence migration");
            }
            throw e;
        }
    }

    private void linkParties(String caseId, List<Map<String, Object>> parties, String clientName) {
        List<Map<String, Object>> subjects = new ArrayList<>();
        if (clientName != null && !clientName.isBlank()) {
            subjects.add(mapOf("type", "client", "name", clientName));
        }
        if (parties != null) {
            for (Map<String, Object> party : parties) {
                if (party == null) {
                    continue;
                }
                String name = readString(party, "name", null);
                if (name == null || name.isBlank()) {
                    continue;
                }
                subjects.add(party);
            }
        }
        partySharingService.linkSubjectsForCase(caseId, subjects);
    }

    private void insertProfileSnapshot(String caseId, CaseCreateReq req) {
        Map<String, Object> singleExtra = req.singleMatterProfile() == null
            ? Map.of()
            : new LinkedHashMap<>(req.singleMatterProfile().extra() == null ? Map.of() : req.singleMatterProfile().extra());
        if (req.singleMatterProfile() != null) {
            singleExtra.putIfAbsent("collectionGoal", singleMatterCaseValidator.defaultCollectionGoal(singleExtra));
            singleExtra.putIfAbsent("closeByItemCompletion", singleMatterCaseValidator.defaultCloseByItemCompletion(singleExtra));
        }

        String payload = toJson(mapOf(
            "caseType", req.caseType().name(),
            "intakeMode", req.intakeMode().name(),
            "fullProcessProfile", req.fullProcessProfile(),
            "singleMatterProfile", req.singleMatterProfile() == null ? null : mapOf(
                "mainItemCode", req.singleMatterProfile().mainItemCode(),
                "subItemCodes", req.singleMatterProfile().subItemCodes(),
                "extra", singleExtra
            ),
            "extra", req.extra()
        ));
        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_events (id, tenant_id, case_id, event_code, title, status, happened_at, payload_json, created_by, created_at) " +
                "VALUES (?, ?, ?, 'CASE_PROFILE_INIT', '创建案件画像', 'DONE', NOW(), ?::jsonb, ?, NOW())",
            "CEV-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT),
            TenantContextHolder.getTenantId(),
            caseId,
            payload,
            TenantContextHolder.getUserId()
        );
    }

    private void insertClaimItems(String caseId, List<Map<String, Object>> claimItems) {
        if (claimItems == null || claimItems.isEmpty()) {
            return;
        }
        String tenantId = TenantContextHolder.getTenantId();
        for (Map<String, Object> item : claimItems) {
            if (item == null) {
                continue;
            }
            String itemType = readString(item, "itemType", readString(item, "category", "OTHER"));
            BigDecimal amount = readDecimal(item, "amount", BigDecimal.ZERO);
            jdbcTemplate.update(
                "INSERT INTO tenant_app.case_amount_items (id, tenant_id, case_id, item_type, amount, calculation_formula, remark, created_at, updated_at) " +
                    "VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())",
                "CAI-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT),
                tenantId,
                caseId,
                itemType,
                amount,
                readString(item, "formula", null),
                readString(item, "remark", null)
            );
        }
    }

    private void insertAssetClues(String caseId, List<Map<String, Object>> items, String defaultType) {
        if (items == null || items.isEmpty()) {
            return;
        }
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        for (Map<String, Object> item : items) {
            if (item == null) {
                continue;
            }
            String title = readString(item, "title", readString(item, "name", defaultType));
            if ("ASSET".equalsIgnoreCase(defaultType)) {
                jdbcTemplate.update(
                    "INSERT INTO tenant_app.case_asset (id, tenant_id, case_id, asset_code, asset_name, " +
                        "asset_type_level1_code, asset_type_level2_code, ownership_status_code, control_status_code, disposal_status_code, " +
                        "dynamic_fields_json, created_by, updated_by, created_at, updated_at) " +
                        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, NOW(), NOW())",
                    "AST-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT),
                    tenantId,
                    caseId,
                    "AST-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT),
                    title,
                    readString(item, "assetTypeLevel1Code", "OTHER_ASSET"),
                    readString(item, "assetTypeLevel2Code", "OTHER_MISC"),
                    readString(item, "ownershipStatusCode", "UNKNOWN"),
                    readString(item, "controlStatusCode", "A1"),
                    readString(item, "disposalStatusCode", "D1"),
                    toJson(item),
                    userId,
                    userId
                );
            } else {
                jdbcTemplate.update(
                    "INSERT INTO tenant_app.case_clue (id, tenant_id, case_id, clue_code, clue_title, clue_type_level1_code, clue_type_level2_code, " +
                        "confidence_code, verify_status_code, dynamic_fields_json, created_by, updated_by, created_at, updated_at) " +
                        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, NOW(), NOW())",
                    "CLUE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT),
                    tenantId,
                    caseId,
                    "CLUE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT),
                    title,
                    readString(item, "clueTypeLevel1Code", "PROPERTY_REG"),
                    readString(item, "clueTypeLevel2Code", "PROPERTY_REG_HOUSE"),
                    readString(item, "confidenceCode", "MEDIUM"),
                    readString(item, "verifyStatusCode", "PENDING"),
                    toJson(item),
                    userId,
                    userId
                );
            }
        }
    }

    private void insertAttachments(String caseId, List<Map<String, Object>> attachments) {
        if (attachments == null || attachments.isEmpty()) {
            return;
        }
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        for (Map<String, Object> attachment : attachments) {
            if (attachment == null) {
                continue;
            }
            String fileId = readString(attachment, "fileId", null);
            if (fileId != null && !fileId.isBlank()) {
                jdbcTemplate.update(
                    "UPDATE tenant_app.files SET case_id = ?, linked_entity_type = 'CASE', linked_entity_id = ? WHERE tenant_id = ? AND id = ?",
                    caseId, caseId, tenantId, fileId
                );
                continue;
            }

            String objectKey = readString(attachment, "objectKey", null);
            if (objectKey == null || objectKey.isBlank()) {
                objectKey = "cases/" + caseId + "/" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
            }

            String originalName = readString(attachment, "originalName", readString(attachment, "name", "attachment"));
            long fileSize = readLong(attachment, "fileSize", 0L);

            jdbcTemplate.update(
                "INSERT INTO tenant_app.files (id, tenant_id, case_id, object_key, original_name, content_type, file_size, linked_entity_type, linked_entity_id, uploaded_by, uploaded_at) " +
                    "VALUES (?, ?, ?, ?, ?, ?, ?, 'CASE', ?, ?, NOW())",
                "FIL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT),
                tenantId,
                caseId,
                objectKey,
                originalName,
                readString(attachment, "contentType", null),
                fileSize,
                caseId,
                userId
            );
        }
    }

    @Transactional
    public Map<String, Object> appendSingleMatterItems(String caseId, Map<String, Object> body) {
        return singleMatterAppendService.appendItems(caseId, body);
    }

    @Transactional
    public Map<String, Object> applyConvertToFullProcess(String caseId, Map<String, Object> body) {
        ConvertToFullProcessReq req = convertToFullProcessValidator.validateAndNormalize(caseId, body);
        FullProcessStage stage = req.selectedStage();
        String reasonRemark = req.reasonRemark();
        String reasonCode = nullable(req.reasonCode()) == null ? "UNSPECIFIED" : nullable(req.reasonCode());

        String approvalId = "SMC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_conversion_record " +
                "(id, tenant_id, source_case_id, source_case_type, target_case_type, selected_stage, approval_status, reason_code, reason_remark, " +
                "inherit_options_json, full_process_patch_json, approval_instance_id, submitter_id, created_by, created_at, updated_at) " +
                "VALUES (?, ?, ?, 'SINGLE_MATTER', 'FULL_PROCESS', ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?, ?, ?, NOW(), NOW())",
            approvalId,
            TenantContextHolder.getTenantId(),
            caseId,
            stage.name(),
            ConversionApprovalStatus.PENDING.name(),
            reasonCode,
            nullable(reasonRemark),
            toJson(req.inheritOptions() == null ? Map.of() : req.inheritOptions()),
            toJson(req.fullProcessPatch() == null ? Map.of() : req.fullProcessPatch()),
            "APR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
            TenantContextHolder.getUserId(),
            TenantContextHolder.getUserId()
        );

        return mapOf("approvalId", approvalId, "status", ConversionApprovalStatus.PENDING.name(), "sourceCaseId", caseId, "targetEntryStage", stage.name());
    }

    @Transactional
    public Map<String, Object> approveConvertToFullProcess(String approvalId) {
        String tenantId = TenantContextHolder.getTenantId();

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT source_case_id, selected_stage, approval_status FROM tenant_app.case_conversion_record WHERE tenant_id = ? AND id = ?",
            tenantId, approvalId
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("convert approval not found: " + approvalId);
        }
        Map<String, Object> row = rows.get(0);
        String status = String.valueOf(row.get("approval_status"));
        if (!ConversionApprovalStatus.PENDING.name().equals(status)) {
            throw new IllegalStateException("approval already handled");
        }

        String sourceCaseId = String.valueOf(row.get("source_case_id"));
        String targetEntryStage = String.valueOf(row.get("selected_stage"));

        Map<String, Object> source = jdbcTemplate.queryForMap(
            "SELECT case_title, client_name, filing_court, principal_amount, manager_lawyer_id FROM tenant_app.cases WHERE tenant_id = ? AND id = ?",
            tenantId, sourceCaseId
        );

        CaseCreateReq createReq = new CaseCreateReq(
            CaseType.FULL_PROCESS,
            IntakeMode.STANDARD,
            null,
            mapOf("caseName", source.get("case_title"), "filingCourt", source.get("filing_court"), "amount", source.get("principal_amount")),
            mapOf("clientName", source.get("client_name")),
            mapOf("principalId", source.get("manager_lawyer_id"), "assistantIds", List.of()),
            List.of(),
            new CaseCreateReq.FullProcessProfile(FullProcessStage.valueOf(targetEntryStage), Map.of()),
            null,
            List.of(),
            List.of(),
            List.of(),
            List.of(),
            Map.of(),
            "RETURN_LIST"
        );

        CaseCreateResp created = createCase(createReq);
        String targetCaseId = created.caseId();

        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_source_relation (id, tenant_id, source_case_id, target_case_id, relation_type, created_by, created_at) VALUES (?, ?, ?, ?, 'SINGLE_TO_FULL', ?, NOW())",
            "CSR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(), tenantId, sourceCaseId, targetCaseId, TenantContextHolder.getUserId()
        );

        jdbcTemplate.update(
            "UPDATE tenant_app.cases SET case_status = 'CONVERTED_TO_FULL_PROCESS', updated_at = NOW() WHERE tenant_id = ? AND id = ?",
            tenantId,
            sourceCaseId
        );
        jdbcTemplate.update(
            "UPDATE tenant_app.cases SET from_case_id = ?, source_action = ?, updated_at = NOW() WHERE tenant_id = ? AND id = ?",
            sourceCaseId,
            SourceAction.CONVERT_TO_FULL_PROCESS.name(),
            tenantId,
            targetCaseId
        );
        jdbcTemplate.update(
            "UPDATE tenant_app.case_conversion_record SET approval_status = ?, approver_id = ?, approved_by = ?, target_case_id = ?, approved_at = NOW(), updated_at = NOW() WHERE tenant_id = ? AND id = ?",
            ConversionApprovalStatus.APPROVED.name(),
            TenantContextHolder.getUserId(),
            TenantContextHolder.getUserId(),
            targetCaseId,
            tenantId,
            approvalId
        );

        return mapOf("approvalId", approvalId, "status", ConversionApprovalStatus.APPROVED.name(), "sourceCaseId", sourceCaseId, "targetCaseId", targetCaseId);
    }

    @Transactional
    public Map<String, Object> approveConvertToFullProcessByCaseId(String caseId) {
        String approvalId = findPendingApprovalIdByCaseId(caseId);
        return approveConvertToFullProcess(approvalId);
    }

    @Transactional
    public Map<String, Object> rejectConvertToFullProcess(String approvalId, String reason) {
        String tenantId = TenantContextHolder.getTenantId();
        String rejectReason = requireText(reason, "reason");

        int updated = jdbcTemplate.update(
            "UPDATE tenant_app.case_conversion_record SET approval_status = ?, reason_remark = ?, approver_id = ?, approved_by = ?, rejected_at = NOW(), updated_at = NOW() " +
                "WHERE tenant_id = ? AND id = ? AND approval_status = ?",
            ConversionApprovalStatus.REJECTED.name(),
            rejectReason,
            TenantContextHolder.getUserId(),
            TenantContextHolder.getUserId(),
            tenantId,
            approvalId,
            ConversionApprovalStatus.PENDING.name()
        );
        if (updated == 0) {
            throw new ResourceNotFoundException("pending convert approval not found: " + approvalId);
        }
        return mapOf("approvalId", approvalId, "status", ConversionApprovalStatus.REJECTED.name());
    }

    @Transactional
    public Map<String, Object> rejectConvertToFullProcessByCaseId(String caseId, String reason) {
        String approvalId = findPendingApprovalIdByCaseId(caseId);
        return rejectConvertToFullProcess(approvalId, reason);
    }

    @Transactional(readOnly = true)
    public ConversionResp getSingleMatterConversion(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        ensureCaseType(caseId, CaseType.SINGLE_MATTER);

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, source_case_id, target_case_id, selected_stage, approval_status, reason_remark, submitter_id, approver_id, " +
                "reason_code, reason_remark, inherit_options_json, full_process_patch_json, approval_instance_id, created_at, updated_at " +
                "FROM tenant_app.case_conversion_record WHERE tenant_id = ? AND source_case_id = ? ORDER BY created_at DESC LIMIT 1",
            tenantId, caseId
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("single matter conversion not found: " + caseId);
        }

        Map<String, Object> row = rows.get(0);
        ConversionApprovalStatus status = ConversionApprovalStatus.valueOf(String.valueOf(row.get("approval_status")));
        OffsetDateTime createdAt = toOffsetDateTime((Timestamp) row.get("created_at"));
        OffsetDateTime approvedAt = status == ConversionApprovalStatus.APPROVED
            ? toOffsetDateTime((Timestamp) row.get("updated_at"))
            : null;
        return new ConversionResp(
            String.valueOf(row.get("source_case_id")),
            row.get("target_case_id") == null ? null : String.valueOf(row.get("target_case_id")),
            status,
            row.get("selected_stage") == null ? null : FullProcessStage.valueOf(String.valueOf(row.get("selected_stage"))),
            createdAt,
            approvedAt
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getBattleCenter(String caseId) {
        return caseBattleCenterService.getBattleCenter(caseId);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listCaseParties(String caseId) {
        return partySharingService.listCaseParties(caseId);
    }

    private String findPendingApprovalIdByCaseId(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        ensureCaseType(caseId, CaseType.SINGLE_MATTER);

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id FROM tenant_app.case_conversion_record WHERE tenant_id = ? AND source_case_id = ? AND approval_status = ? ORDER BY created_at DESC LIMIT 1",
            tenantId, caseId, ConversionApprovalStatus.PENDING.name()
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("pending convert approval not found: " + caseId);
        }
        return String.valueOf(rows.get(0).get("id"));
    }

    private void initializeParticipants(String caseId, Map<String, Object> roleAssignments) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        String principalId = requireText(readString(roleAssignments, "principalId", null), "roleAssignments.principalId");

        insertParticipant(caseId, principalId, "manager", userId, tenantId);

        String managerId = readString(roleAssignments, "caseManagerId", null);
        if (managerId != null && !managerId.isBlank() && !managerId.equals(principalId)) {
            insertParticipant(caseId, managerId, "execution_lawyer", userId, tenantId);
        }
        for (String aid : readStringList(roleAssignments.get("assistantIds"))) {
            if (!aid.equals(principalId)) {
                insertParticipant(caseId, aid, "co_organizer", userId, tenantId);
            }
        }
    }

    private void insertParticipant(String caseId, String uid, String roleCode, String creator, String tenantId) {
        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_participant_roles (id, tenant_id, case_id, user_id, role_code, created_by, created_at, updated_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())",
            "CPR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(), tenantId, caseId, uid, roleCode, creator
        );
    }

    private void initFullProcess(String caseId, FullProcessStage entryStage) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        jdbcTemplate.update(
            "UPDATE tenant_app.cases SET process_entry_stage = ?, current_stage = ?, case_status = 'IN_PROGRESS', updated_at = NOW() WHERE id = ? AND tenant_id = ?",
            entryStage.name(),
            entryStage.name(),
            caseId,
            tenantId
        );
        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_stage_records (id, tenant_id, case_id, old_stage, new_stage, changed_by, changed_at, remarks) VALUES (?, ?, ?, NULL, ?, ?, NOW(), 'INIT_FULL_PROCESS')",
            "CSR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(), tenantId, caseId, entryStage.name(), userId
        );
    }

    private void initSingleMatter(String caseId, String mainItemCode, List<String> subItemCodes) {
        String tenantId = TenantContextHolder.getTenantId();

        insertSingleItem(caseId, mainItemCode, ItemRole.MAIN, null, SourceAction.CREATE_CASE.name());
        for (String sub : subItemCodes) {
            insertSingleItem(caseId, mainItemCode, ItemRole.SUB, sub.toUpperCase(Locale.ROOT), SourceAction.CREATE_CASE.name());
        }

        jdbcTemplate.update(
            "UPDATE tenant_app.cases SET main_item_code = ?, case_close_rule = 'ITEM_COMPLETION', case_status = 'IN_PROGRESS', updated_at = NOW() WHERE id = ? AND tenant_id = ?",
            mainItemCode,
            caseId,
            tenantId
        );
    }

    private void insertSingleItem(String caseId, String mainItemCode, ItemRole itemRole, String subItemCode, String sourceAction) {
        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_single_items (id, tenant_id, case_id, main_item_code, sub_item_code, item_role, item_status, source_action, deleted, created_at, updated_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, FALSE, NOW(), NOW())",
            "SMI-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
            TenantContextHolder.getTenantId(),
            caseId,
            mainItemCode,
            itemRole == ItemRole.SUB ? subItemCode : null,
            itemRole.name(),
            ItemStatus.NOT_STARTED.name(),
            sourceAction
        );
    }

    private void initBattleCenter(String caseId) {
        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_events (id, tenant_id, case_id, event_code, title, status, happened_at, payload_json, created_by, created_at) " +
                "VALUES (?, ?, ?, 'BATTLE_CENTER_INIT', '作战中心已初始化', 'DONE', NOW(), ?::jsonb, ?, NOW())",
            "CEV-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
            TenantContextHolder.getTenantId(),
            caseId,
            "{\"source\":\"CASE_CREATE_V2\"}",
            TenantContextHolder.getUserId()
        );
    }

    private void ensureCaseType(String caseId, CaseType expectedType) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT case_type FROM tenant_app.cases WHERE tenant_id = ? AND id = ?",
            TenantContextHolder.getTenantId(),
            caseId
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
        String actual = String.valueOf(rows.get(0).get("case_type"));
        if (!expectedType.name().equals(actual)) {
            throw new ValidationException("caseType 不匹配: 期望 " + expectedType.name() + "，实际 " + actual);
        }
    }

    private List<Map<String, Object>> buildSubjects(Map<String, Object> payload, String clientName) {
        List<Map<String, Object>> out = new ArrayList<>();
        out.add(mapOf("type", "client", "name", clientName));

        Object partiesObj = payload.get("parties");
        if (partiesObj instanceof List<?> parties) {
            for (Object item : parties) {
                if (!(item instanceof Map<?, ?> raw)) continue;
                Map<String, Object> p = castMap(raw);
                String role = readString(p, "role", "OTHER");
                String name = readString(p, "name", "");
                if (name.isBlank()) continue;
                out.add(mapOf(
                    "type", normalizePartyType(role),
                    "name", name,
                    "idNumber", readString(p, "idNumberOrUscc", null),
                    "phone", readString(p, "phone", null),
                    "address", readString(p, "address", null)
                ));
            }
        }
        return out;
    }

    private List<Map<String, Object>> buildMembers(Map<String, Object> roleAssignments) {
        String principalId = requireText(readString(roleAssignments, "principalId", null), "roleAssignments.principalId");
        List<Map<String, Object>> members = new ArrayList<>();
        members.add(mapOf("userId", principalId, "role", "manager"));

        String manager = readString(roleAssignments, "caseManagerId", null);
        if (manager != null && !manager.isBlank() && !manager.equals(principalId)) {
            members.add(mapOf("userId", manager, "role", "execution_lawyer"));
        }

        for (String aid : readStringList(roleAssignments.get("assistantIds"))) {
            if (!aid.equals(principalId)) {
                members.add(mapOf("userId", aid, "role", "co_organizer"));
            }
        }
        return members;
    }

    private String normalizePartyType(String role) {
        String r = role == null ? "OTHER" : role.toUpperCase(Locale.ROOT);
        if (r.contains("RIGHT") || r.contains("CLIENT") || r.contains("APPLICANT")) {
            return "client";
        }
        if (r.contains("RESPONDENT") || r.contains("DEFENDANT")) {
            return "respondent";
        }
        return "other";
    }

    private CaseType normalizeCaseType(String value) {
        String c = requireText(value, "caseType").toUpperCase(Locale.ROOT);
        try {
            return CaseType.valueOf(c);
        } catch (IllegalArgumentException e) {
            throw new ValidationException("caseType 不合法: " + c);
        }
    }

    private IntakeMode normalizeIntakeMode(String value) {
        String c = requireText(value, "intakeMode").toUpperCase(Locale.ROOT);
        try {
            return IntakeMode.valueOf(c);
        } catch (IllegalArgumentException e) {
            throw new ValidationException("intakeMode 不合法: " + c);
        }
    }

    private FullProcessStage normalizeStage(String value) {
        String c = requireText(value, "processEntryStage").toUpperCase(Locale.ROOT);
        try {
            return FullProcessStage.valueOf(c);
        } catch (IllegalArgumentException e) {
            throw new ValidationException("processEntryStage 不合法: " + c);
        }
    }

    private String requireText(String value, String field) {
        if (value == null || value.trim().isBlank()) {
            throw new ValidationException(field + " 不能为空");
        }
        return value.trim();
    }

    private String nullable(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private String readString(Map<String, Object> map, String key, String defaultValue) {
        if (map == null) {
            return defaultValue;
        }
        Object value = map.get(key);
        if (value == null) {
            return defaultValue;
        }
        return String.valueOf(value);
    }

    private long readLong(Map<String, Object> map, String key, long defaultValue) {
        String raw = readString(map, key, null);
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException e) {
            return defaultValue;
        }
    }

    private BigDecimal readDecimal(Map<String, Object> map, String key, BigDecimal defaultValue) {
        String raw = readString(map, key, null);
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        try {
            return new BigDecimal(raw);
        } catch (NumberFormatException e) {
            return defaultValue;
        }
    }

    private Map<String, Object> readMap(Map<String, Object> map, String key) {
        if (map == null) {
            return null;
        }
        Object value = map.get(key);
        if (!(value instanceof Map<?, ?> raw)) {
            return null;
        }
        return castMap(raw);
    }

    private Map<String, Object> castMap(Map<?, ?> raw) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<?, ?> entry : raw.entrySet()) {
            out.put(String.valueOf(entry.getKey()), entry.getValue());
        }
        return out;
    }

    private List<String> readStringList(Object value) {
        if (!(value instanceof List<?> list)) {
            return new ArrayList<>();
        }
        List<String> out = new ArrayList<>();
        for (Object item : list) {
            if (item != null) {
                String v = String.valueOf(item).trim();
                if (!v.isBlank()) {
                    out.add(v);
                }
            }
        }
        return out;
    }

    private List<String> jsonArrayToList(String json) {
        try {
            List<?> rows = objectMapper.readValue(json, List.class);
            List<String> out = new ArrayList<>();
            for (Object item : rows) {
                if (item != null) {
                    out.add(String.valueOf(item));
                }
            }
            return out;
        } catch (Exception e) {
            return List.of();
        }
    }

    private List<Map<String, Object>> jsonArrayToObjectList(String json) {
        try {
            List<?> rows = objectMapper.readValue(json, List.class);
            List<Map<String, Object>> out = new ArrayList<>();
            for (Object row : rows) {
                if (row instanceof Map<?, ?> map) {
                    out.add(castMap(map));
                }
            }
            return out;
        } catch (Exception e) {
            return List.of();
        }
    }

    private Map<String, Object> parseJsonObject(String json) {
        try {
            Object value = objectMapper.readValue(json, Object.class);
            if (value instanceof Map<?, ?> map) {
                return castMap(map);
            }
            return Map.of();
        } catch (Exception e) {
            return Map.of();
        }
    }

    private OffsetDateTime toOffsetDateTime(Timestamp ts) {
        return ts == null ? null : ts.toInstant().atOffset(ZoneOffset.UTC);
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new ValidationException("JSON 序列化失败");
        }
    }

    @SafeVarargs
    private final Map<String, Object> mapOf(Object... kv) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            out.put(String.valueOf(kv[i]), kv[i + 1]);
        }
        return out;
    }
}
