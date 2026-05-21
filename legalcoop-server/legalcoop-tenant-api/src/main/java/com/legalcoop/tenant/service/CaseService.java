package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.dto.PageDTO;
import com.legalcoop.common.dto.cases.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.*;
import com.legalcoop.persistence.mapper.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Case service: list, detail, overview, clues.
 * Per docs/14-api-freeze-sheet.md §5.2–5.3 and user requirements.
 */
@Service
public class CaseService {

    private static final Map<String, Boolean> CASE_COLUMN_EXISTS_CACHE = new ConcurrentHashMap<>();

    private final CaseMapper caseMapper;
    private final SubjectMapper subjectMapper;
    private final SubjectRelationMapper subjectRelationMapper;
    private final AssetClueMapper assetClueMapper;
    private final CaseEventMapper caseEventMapper;
    private final org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    public CaseService(CaseMapper caseMapper, SubjectMapper subjectMapper,
                       SubjectRelationMapper subjectRelationMapper,
                       AssetClueMapper assetClueMapper, CaseEventMapper caseEventMapper,
                       org.springframework.jdbc.core.JdbcTemplate jdbcTemplate) {
        this.caseMapper = caseMapper;
        this.subjectMapper = subjectMapper;
        this.subjectRelationMapper = subjectRelationMapper;
        this.assetClueMapper = assetClueMapper;
        this.caseEventMapper = caseEventMapper;
        this.jdbcTemplate = jdbcTemplate;
    }

    // ========== POST /api/tenant/cases ==========

    @Transactional
    public CaseDetailDTO createCase(String caseName, String clientName, String stageCode,
                                     String riskLevel, String filingCourt, String managerLawyerId,
                                     String caseType, java.math.BigDecimal principalAmount,
                                     Map<String, Object> body) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        // Validate managerLawyerId exists in tenant_users (if provided)
        if (managerLawyerId != null && !managerLawyerId.isBlank()) {
            Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM tenant_app.tenant_users WHERE user_id = ? AND tenant_id = ?",
                Integer.class, managerLawyerId, tenantId);
            if (count == null || count == 0) {
                throw new IllegalArgumentException("Manager lawyer not found: " + managerLawyerId);
            }
        }

        // Generate IDs
        String caseId = "CASE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String caseNo = nextCaseNumber(tenantId);
        
        Map<String, Object> basicInfo = null;
        if (body != null && body.get("basicInfo") instanceof Map) {
            basicInfo = (Map<String, Object>) body.get("basicInfo");
        }

        CaseEntity entity = new CaseEntity();
        entity.setId(caseId);
        entity.setTenantId(tenantId);
        entity.setCaseNo(caseNo);
        entity.setCaseTitle(caseName);
        entity.setStageCode(stageCode != null ? stageCode : "PRE_FILING");
        entity.setCaseType(caseType != null ? caseType : "EXECUTION");
        entity.setRiskLevel(riskLevel != null ? riskLevel : "NORMAL");
        entity.setClientName(clientName);
        entity.setManagerLawyerId(managerLawyerId);
        entity.setFilingCourt(filingCourt);
        entity.setPrincipalAmount(principalAmount != null ? principalAmount : java.math.BigDecimal.ZERO);
        entity.setOwnerUserId(userId);
        entity.setClientVisible(false);
        entity.setStatus("ACTIVE");
        
        String processStage = "PRE_LIT_PREP";
        if (body != null && body.containsKey("processStage")) processStage = String.valueOf(body.get("processStage"));
        if (hasCaseColumn("process_stage")) {
            entity.setProcessStage(processStage);
        }
        if (hasCaseColumn("current_stage")) {
            entity.setCurrentStage(processStage);
        }

        String lifecycleStatus = "ACTIVE".equals(entity.getStatus()) ? "IN_PROGRESS" : "INTAKE_REVIEW";
        if (hasCaseColumn("lifecycle_status")) {
            entity.setLifecycleStatus(lifecycleStatus);
        }

        if (body != null && body.containsKey("intakeSnapshot") && hasCaseColumn("stage_data")) {
            entity.setStageData(String.valueOf(body.get("intakeSnapshot")));
        }

        if (basicInfo != null) {
            if (basicInfo.get("causeOfAction") != null && hasCaseColumn("cause_of_action")) {
                entity.setCauseOfAction(String.valueOf(basicInfo.get("causeOfAction")));
            }
            if (basicInfo.get("intakeDate") != null && !String.valueOf(basicInfo.get("intakeDate")).isBlank() && hasCaseColumn("intake_date")) {
                try { entity.setIntakeDate(java.time.LocalDate.parse(String.valueOf(basicInfo.get("intakeDate")))); } catch (Exception e) {}
            }
            if (basicInfo.get("caseDeveloper") != null && hasCaseColumn("case_developer")) {
                entity.setCaseDeveloper(String.valueOf(basicInfo.get("caseDeveloper")));
            }
            if (basicInfo.get("specialGoal") != null && hasCaseColumn("special_goals")) {
                entity.setSpecialGoals(String.valueOf(basicInfo.get("specialGoal")));
            }
            if (basicInfo.get("relatedCaseNo") != null && hasCaseColumn("related_case_no")) {
                entity.setRelatedCaseNo(String.valueOf(basicInfo.get("relatedCaseNo")));
            }
        }

        caseMapper.insert(entity);
        
        // 1. Insert Members
        if (body != null && body.get("members") instanceof List) {
            List<Map<String, Object>> members = (List<Map<String, Object>>) body.get("members");
            for (Map<String, Object> m : members) {
                String mUserId = String.valueOf(m.get("userId"));
                String role = String.valueOf(m.get("role")).toUpperCase();
                jdbcTemplate.update("INSERT INTO tenant_app.case_members (tenant_id, case_id, user_id, member_role) " +
                                    "VALUES (?, ?, ?, ?) ON CONFLICT (case_id, user_id) DO UPDATE SET member_role = ?",
                                    tenantId, caseId, mUserId, role, role);
            }
        }

        // 2. Insert Subjects & Subject Relations
        if (body != null && body.get("subjects") instanceof List) {
            List<Map<String, Object>> subjects = (List<Map<String, Object>>) body.get("subjects");
            for (Map<String, Object> sub : subjects) {
                String subId = "SUB-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
                String type = "client".equals(sub.get("type")) ? "ORGANIZATION" : "INDIVIDUAL";
                jdbcTemplate.update("INSERT INTO tenant_app.subjects (id, tenant_id, name, type, id_number, address, service_address, phone, email) " +
                                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                                    subId, tenantId, sub.get("name"), type, sub.get("idNumber"),
                                    sub.get("address"), sub.get("serviceAddress"), sub.get("phone"), sub.get("email"));
                                    
                String subRole = sub.get("type") != null ? String.valueOf(sub.get("type")).toUpperCase() : "RELATED";
                if ("CLIENT".equals(subRole)) subRole = "APPLICANT";
                
                jdbcTemplate.update("INSERT INTO tenant_app.case_subjects (id, tenant_id, case_id, subject_id, role_in_case) " +
                                    "VALUES (?, ?, ?, ?, ?)",
                                    "CSUB-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                                    tenantId, caseId, subId, subRole);
            }
        }
        
        // 3. Insert Legal Basis
        if (body != null && body.get("legalBasis") instanceof Map) {
            Map<String, Object> lb = (Map<String, Object>) body.get("legalBasis");
            if (lb.get("docName") != null && !String.valueOf(lb.get("docName")).isBlank()) {
                java.time.LocalDate md = null, ed = null, pd = null;
                try { if (lb.get("makingDate") != null && !String.valueOf(lb.get("makingDate")).isBlank()) md = java.time.LocalDate.parse(String.valueOf(lb.get("makingDate"))); } catch(Exception e){}
                try { if (lb.get("effectiveDate") != null && !String.valueOf(lb.get("effectiveDate")).isBlank()) ed = java.time.LocalDate.parse(String.valueOf(lb.get("effectiveDate"))); } catch(Exception e){}
                try { if (lb.get("performanceDueDate") != null && !String.valueOf(lb.get("performanceDueDate")).isBlank()) pd = java.time.LocalDate.parse(String.valueOf(lb.get("performanceDueDate"))); } catch(Exception e){}

                jdbcTemplate.update("INSERT INTO tenant_app.case_legal_basis (id, tenant_id, case_id, doc_name, doc_no, making_court, making_date, effective_date, performance_due_date, judgment_content) " +
                                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                                    "CLB-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                                    tenantId, caseId, lb.get("docName"), lb.get("docNo"), lb.get("makingCourt"),
                                    md, ed, pd, lb.get("judgmentContent"));
            }
        }
        
        // 4. Insert Amount Items
        if (body != null && body.get("amountItems") instanceof List) {
            List<Map<String, Object>> amounts = (List<Map<String, Object>>) body.get("amountItems");
            for (Map<String, Object> amt : amounts) {
                java.math.BigDecimal val = java.math.BigDecimal.ZERO;
                if (amt.get("amount") != null) {
                    try { val = new java.math.BigDecimal(String.valueOf(amt.get("amount"))); } catch(Exception e){}
                }
                String formula = "floating".equals(amt.get("method")) ? "Base: " + amt.get("rate") + ", Start: " + amt.get("startDate") + ", Target: " + amt.get("endDate") : null;
                String cat = amt.get("category") != null ? String.valueOf(amt.get("category")) : "OTHER";
                jdbcTemplate.update("INSERT INTO tenant_app.case_amount_items (id, tenant_id, case_id, item_type, amount, calculation_formula, remark) " +
                                    "VALUES (?, ?, ?, ?, ?, ?, ?)",
                                    "CAI-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                                    tenantId, caseId, cat, val, formula, amt.get("remark"));
            }
        }
        
        // 5. Insert Fee Agreement
        if (body != null && body.get("feeAgreement") instanceof Map) {
            Map<String, Object> fa = (Map<String, Object>) body.get("feeAgreement");
            if (fa.get("feeType") != null && !String.valueOf(fa.get("feeType")).isBlank()) {
                String faType = String.valueOf(fa.get("feeType"));
                String exp = "Travel: " + fa.get("travelExpense") + ", Court: " + fa.get("courtFee");
                jdbcTemplate.update("INSERT INTO tenant_app.case_fee_agreements (id, tenant_id, case_id, fee_type, expenses_assumption, remark) " +
                                    "VALUES (?, ?, ?, ?, ?, ?)",
                                    "CFA-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                                    tenantId, caseId, faType, exp, fa.get("otherExpenseNote"));
            }
        }
        
        // 6. Insert Asset Clues
        if (body != null && body.get("clues") instanceof List) {
            List<Map<String, Object>> clues = (List<Map<String, Object>>) body.get("clues");
            Map<String, String> catMap = Map.of(
                "银行存款", "BANK_ACCOUNT", "房产/不动产", "PROPERTY", "车辆", "VEHICLE", 
                "网络资金", "DIGITAL", "到期债权", "RECEIVABLE", "股权/股份", "EQUITY", 
                "股权/投资", "EQUITY", "有价证券", "SECURITIES", "知识产权", "INTELLECTUAL_PROPERTY", 
                "设备/存货", "EQUIPMENT_INVENTORY"
            );
            for (Map<String, Object> clue : clues) {
                String cat = String.valueOf(clue.get("category"));
                String detail = String.valueOf(clue.get("detail"));
                if ("null".equals(detail) || detail.isBlank()) detail = String.valueOf(clue.get("fileName"));
                if ("null".equals(detail) || detail.isBlank()) detail = "未命名线索";
                
                String dbType = catMap.getOrDefault(cat, "OTHER");
                String jsonDetail = String.format("{\"originalCategory\":\"%s\", \"summary\":\"%s\", \"originalSource\":\"%s\", \"fileId\":\"%s\", \"fileName\":\"%s\"}",
                    cat, detail.replace("\"", "\\\""), String.valueOf(clue.get("source")).replace("\"", "\\\""),
                    String.valueOf(clue.get("fileId")), String.valueOf(clue.get("fileName")));
                    
                jdbcTemplate.update("INSERT INTO tenant_app.asset_clues (id, tenant_id, case_id, clue_type, title, source, detail_json, status, created_by) " +
                                    "VALUES (?, ?, ?, ?, ?, ?, ?::jsonb, 'UNVERIFIED', ?)",
                                    "CLUE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                                    tenantId, caseId, dbType, detail, "PARTY_REPORT", jsonDetail, userId);
            }
        }

        // Write CASE_CREATED timeline event
        String eventId = "AE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.audit_events " +
            "(id, tenant_id, actor_user_id, actor_role_code, action_code, target_type, target_id, " +
            "result_code, reason, request_id, extra_json, created_at) " +
            "VALUES (?, ?, ?, ?, 'CASE_CREATED', 'CASE', ?, 'SUCCESS', ?, ?, ?::jsonb, NOW())",
            eventId, tenantId, userId,
            TenantContextHolder.get() != null ? TenantContextHolder.get().roleCode() : null,
            caseId, ("ACTIVE".equals(entity.getStatus()) ? "新建案件: " : "提交收案审核: ") + caseName,
            TenantContextHolder.getRequestId(),
            body != null && body.containsKey("intakeSnapshot") ? String.valueOf(body.get("intakeSnapshot")) : "{}");

        // Re-read to get timestamps
        CaseEntity created = caseMapper.selectById(caseId);
        return new CaseDetailDTO(
            created.getId(), created.getCaseNo(), created.getCaseTitle(), created.getStageCode(),
            created.getStatus(), created.getRiskLevel(), created.getCaseType(),
            created.getPrincipalAmount() != null ? created.getPrincipalAmount().toPlainString() : "0.00",
            created.getClientName(), created.getManagerLawyerId(), created.getFilingCourt(),
            0, 0, 0,
            created.getClientVisible() != null && created.getClientVisible(),
            formatTime(created.getCreatedAt()), formatTime(created.getUpdatedAt())
        );
    }

    // ========== Case Number Generator ==========

    /**
     * Generate next case number in format A{YYYYMM}-{NNNN}.
     * Thread-safe via PostgreSQL robust DB function.
     */
    private String nextCaseNumber(String tenantId) {
        try {
            return jdbcTemplate.queryForObject(
                "SELECT tenant_app.next_case_no(?)",
                String.class, tenantId);
        } catch (org.springframework.jdbc.BadSqlGrammarException e) {
            String msg = e.getMessage();
            if (msg != null && (msg.contains("function tenant_app.next_case_no") || msg.contains("relation \"tenant_app.case_number_seq\" does not exist"))) {
                throw new IllegalStateException("CONFIG_ERROR: 数据库缺少案件号生成架构 (缺少 V012 / V20260324_8600 迁移)，请联系系统管理员执行迁移脚本。");
            }
            throw e;
        }
    }

    // ========== PATCH /api/tenant/cases/{caseId} ==========

    @Transactional
    public CaseDetailDTO updateCase(String caseId, java.util.Map<String, String> fields) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        CaseEntity existing = caseMapper.selectById(caseId);
        if (existing == null || !tenantId.equals(existing.getTenantId())) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }

        // Track changed fields for timeline
        StringBuilder changes = new StringBuilder();

        if (fields.containsKey("caseName")) {
            String v = fields.get("caseName");
            if (v != null && !v.isBlank()) { existing.setCaseTitle(v.trim()); changes.append("caseName,"); }
        }
        if (fields.containsKey("clientName")) {
            String v = fields.get("clientName");
            if (v != null && !v.isBlank()) { existing.setClientName(v.trim()); changes.append("clientName,"); }
        }
        if (fields.containsKey("stageCode")) {
            String v = fields.get("stageCode");
            if (v != null && !v.isBlank()) { existing.setStageCode(v.trim()); changes.append("stageCode,"); }
        }
        if (fields.containsKey("riskLevel")) {
            String v = fields.get("riskLevel");
            if (v != null && !v.isBlank()) { existing.setRiskLevel(v.trim()); changes.append("riskLevel,"); }
        }
        if (fields.containsKey("filingCourt")) {
            existing.setFilingCourt(fields.get("filingCourt")); changes.append("filingCourt,");
        }
        if (fields.containsKey("managerLawyerId")) {
            String mid = fields.get("managerLawyerId");
            if (mid != null && !mid.isBlank()) {
                Integer count = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM tenant_app.tenant_users WHERE user_id = ? AND tenant_id = ?",
                    Integer.class, mid, tenantId);
                if (count == null || count == 0) {
                    throw new IllegalArgumentException("Manager lawyer not found: " + mid);
                }
            }
            existing.setManagerLawyerId(mid);
            changes.append("managerLawyerId,");
        }

        if (changes.length() == 0) {
            // Nothing to update — return existing
            return getCaseDetail(caseId);
        }

        // Build dynamic UPDATE using JdbcTemplate (avoids MyBatis-Plus RLS issues)
        StringBuilder sql = new StringBuilder("UPDATE tenant_app.cases SET updated_at = NOW()");
        List<Object> params = new java.util.ArrayList<>();

        if (fields.containsKey("caseName") && existing.getCaseTitle() != null) {
            sql.append(", case_title = ?"); params.add(existing.getCaseTitle());
        }
        if (fields.containsKey("clientName") && existing.getClientName() != null) {
            sql.append(", client_name = ?"); params.add(existing.getClientName());
        }
        if (fields.containsKey("stageCode")) {
            sql.append(", stage_code = ?"); params.add(existing.getStageCode());
        }
        if (fields.containsKey("riskLevel")) {
            sql.append(", risk_level = ?"); params.add(existing.getRiskLevel());
        }
        if (fields.containsKey("filingCourt")) {
            sql.append(", filing_court = ?"); params.add(existing.getFilingCourt());
        }
        if (fields.containsKey("managerLawyerId")) {
            sql.append(", manager_lawyer_id = ?"); params.add(existing.getManagerLawyerId());
        }
        sql.append(" WHERE id = ? AND tenant_id = ?");
        params.add(caseId);
        params.add(tenantId);
        jdbcTemplate.update(sql.toString(), params.toArray());

        // Write CASE_UPDATED audit event to tenant_app.audit_events
        // (also surfaced in timeline view — audit_events is the single source for both)
        String eventId = "AE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String changesStr = changes.toString();
        if (changesStr.endsWith(",")) changesStr = changesStr.substring(0, changesStr.length() - 1);
        jdbcTemplate.update(
            "INSERT INTO tenant_app.audit_events " +
            "(id, tenant_id, actor_user_id, actor_role_code, action_code, target_type, target_id, " +
            "result_code, reason, request_id, created_at) " +
            "VALUES (?, ?, ?, ?, 'CASE_UPDATED', 'CASE', ?, 'SUCCESS', ?, ?, NOW())",
            eventId, tenantId, userId,
            TenantContextHolder.get() != null ? TenantContextHolder.get().roleCode() : null,
            caseId, "编辑案件: " + changesStr,
            TenantContextHolder.getRequestId());

        // Re-read to get updated timestamps
        return getCaseDetail(caseId);
    }

    // ========== GET /api/tenant/cases ==========

    @Transactional(readOnly = true)
    public PageDTO<CaseListItemDTO> listCases(int pageNo, int pageSize,
                                               String keyword, String stageCode, String riskLevel) {
        String tenantId = TenantContextHolder.getTenantId();

        LambdaQueryWrapper<CaseEntity> qw = new LambdaQueryWrapper<>();
        qw.eq(CaseEntity::getTenantId, tenantId);

        if (keyword != null && !keyword.isBlank()) {
            qw.and(w -> w.like(CaseEntity::getCaseTitle, keyword)
                         .or().like(CaseEntity::getCaseNo, keyword)
                         .or().like(CaseEntity::getClientName, keyword));
        }
        if (stageCode != null && !stageCode.isBlank()) {
            if (stageCode.contains(",")) {
                qw.in(CaseEntity::getStageCode, Arrays.asList(stageCode.split(",")));
            } else {
                qw.eq(CaseEntity::getStageCode, stageCode);
            }
        }
        if (riskLevel != null && !riskLevel.isBlank()) {
            qw.eq(CaseEntity::getRiskLevel, riskLevel);
        }

        // Manual pagination: count first, then limit/offset
        long total = caseMapper.selectCount(qw);

        qw.orderByDesc(CaseEntity::getUpdatedAt);
        int offset = (pageNo - 1) * pageSize;
        qw.last("LIMIT " + pageSize + " OFFSET " + offset);

        List<CaseEntity> records = caseMapper.selectList(qw);
        List<CaseListItemDTO> items = records.stream()
            .map(this::toCaseListItem)
            .toList();

        return new PageDTO<>(pageNo, pageSize, total, items);
    }

    // ========== GET /api/tenant/cases/my ==========

    @Transactional(readOnly = true)
    public PageDTO<CaseListItemDTO> listMyCases(int pageNo, int pageSize,
                                                String keyword, String stageCode,
                                                String caseType, String myRole, String status,
                                                String sortBy, String sortDir) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        // Use standard JDBC to query due to complex JOINS
        StringBuilder sql = new StringBuilder(
            "SELECT DISTINCT c.* FROM tenant_app.cases c " +
            "LEFT JOIN tenant_app.case_participant_roles r ON c.id = r.case_id AND r.tenant_id = c.tenant_id " +
            "WHERE c.tenant_id = ? AND (c.owner_user_id = ? OR c.manager_lawyer_id = ? OR (r.user_id = ?"
        );

        List<Object> countParams = new ArrayList<>();
        countParams.add(tenantId);
        countParams.add(userId);
        countParams.add(userId);
        countParams.add(userId);

        if (myRole != null && !myRole.isBlank()) {
            sql.append(" AND r.role_code = ?");
            countParams.add(myRole);
        }
        sql.append("))");

        if (keyword != null && !keyword.isBlank()) {
            sql.append(" AND (c.case_title LIKE ? OR c.case_no LIKE ? OR c.client_name LIKE ? ")
               .append("OR EXISTS (")
               .append("SELECT 1 FROM tenant_app.case_subjects cs ")
               .append("JOIN tenant_app.subjects s ON s.id = cs.subject_id AND s.tenant_id = cs.tenant_id ")
               .append("WHERE cs.case_id = c.id AND cs.tenant_id = c.tenant_id AND s.name LIKE ?" )
               .append(")")
               .append(")");
            String kw = "%" + keyword + "%";
            countParams.add(kw); countParams.add(kw); countParams.add(kw); countParams.add(kw);
        }
        if (stageCode != null && !stageCode.isBlank()) {
            String[] stages = stageCode.split(",");
            sql.append(" AND c.stage_code IN (");
            for (int i=0; i<stages.length; i++) {
                sql.append("?");
                if (i < stages.length - 1) sql.append(",");
                countParams.add(stages[i]);
            }
            sql.append(")");
        }
        if (caseType != null && !caseType.isBlank()) {
            sql.append(" AND c.case_type = ?");
            countParams.add(caseType);
        }
        if (status != null && !status.isBlank()) {
            sql.append(" AND c.status = ?");
            countParams.add(status);
        }

        String countSql = "SELECT COUNT(*) FROM (" + sql.toString() + ") AS tmp";
        Long total = jdbcTemplate.queryForObject(countSql, Long.class, countParams.toArray());
        if (total == null) total = 0L;

        String normalizedSortBy = sortBy == null ? "updatedAt" : sortBy.trim();
        String normalizedSortDir = sortDir == null ? "desc" : sortDir.trim().toLowerCase();
        boolean asc = "asc".equals(normalizedSortDir);

        String orderExpr;
        if ("caseNo".equalsIgnoreCase(normalizedSortBy)) {
            orderExpr = "c.case_no";
        } else if ("principalAmount".equalsIgnoreCase(normalizedSortBy)) {
            orderExpr = "c.principal_amount";
        } else if ("updatedAt".equalsIgnoreCase(normalizedSortBy)) {
            orderExpr = "c.updated_at";
        } else {
            orderExpr = "c.updated_at";
        }

        sql.append(" ORDER BY ").append(orderExpr).append(asc ? " ASC" : " DESC")
           .append(" LIMIT ? OFFSET ?");
        List<Object> listParams = new ArrayList<>(countParams);
        listParams.add(pageSize);
        listParams.add((pageNo - 1) * pageSize);

        List<CaseListItemDTO> items = jdbcTemplate.query(sql.toString(), (rs, rowNum) -> {
            return new CaseListItemDTO(
                rs.getString("id"), rs.getString("case_no"), rs.getString("case_title"), rs.getString("case_type"), rs.getString("stage_code"),
                rs.getString("status"), rs.getString("risk_level"),
                rs.getBigDecimal("principal_amount") != null ? rs.getBigDecimal("principal_amount").toPlainString() : "0.00",
                new CaseListItemDTO.OwnerDTO(rs.getString("owner_user_id"), rs.getString("manager_lawyer_id")),
                rs.getString("client_name"),
                rs.getBoolean("client_visible"),
                rs.getTimestamp("updated_at") != null ? formatTime(java.time.OffsetDateTime.ofInstant(rs.getTimestamp("updated_at").toInstant(), java.time.ZoneId.systemDefault())) : null
            );
        }, listParams.toArray());

        return new PageDTO<>(pageNo, pageSize, total, items);
    }


    // ========== GET /api/tenant/cases/{caseId} ==========

    @Transactional(readOnly = true)
    public CaseDetailDTO getCaseDetail(String caseId) {
        CaseEntity c = requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        // Count respondents (subjects linked to this case via relations)
        long respondentsCount = subjectRelationMapper.selectCount(
            new LambdaQueryWrapper<SubjectRelationEntity>()
                .eq(SubjectRelationEntity::getTenantId, tenantId)
                .eq(SubjectRelationEntity::getCaseId, caseId)
        );

        // Count asset clues
        long clueCount = assetClueMapper.selectCount(
            new LambdaQueryWrapper<AssetClueEntity>()
                .eq(AssetClueEntity::getTenantId, tenantId)
                .eq(AssetClueEntity::getCaseId, caseId)
        );

        // Evidence count = 0 for now (evidences table not yet implemented)
        int evidenceCount = 0;

        return new CaseDetailDTO(
            c.getId(), c.getCaseNo(), c.getCaseTitle(), c.getStageCode(),
            c.getStatus(), c.getRiskLevel(), c.getCaseType(),
            c.getPrincipalAmount() != null ? c.getPrincipalAmount().toPlainString() : "0.00",
            c.getClientName(), c.getManagerLawyerId(), c.getFilingCourt(),
            (int) respondentsCount, (int) clueCount, evidenceCount,
            c.getClientVisible() != null && c.getClientVisible(),
            formatTime(c.getCreatedAt()), formatTime(c.getUpdatedAt())
        );
    }

    // ========== GET /api/tenant/cases/{caseId}/summary ==========

    @Transactional(readOnly = true)
    public java.util.Map<String, Object> getCaseSummary(String caseId) {
        CaseEntity c = requireCase(caseId);
        
        List<java.util.Map<String, Object>> roles = jdbcTemplate.queryForList(
            "SELECT user_id as \"userId\", role_code as \"roleCode\" FROM tenant_app.case_participant_roles WHERE case_id = ? AND tenant_id = ?",
            caseId, c.getTenantId()
        );

        java.util.Map<String, Object> res = new java.util.HashMap<>();
        res.put("id", c.getId());
        res.put("caseNo", c.getCaseNo());
        res.put("caseTitle", c.getCaseTitle());
        res.put("stageCode", c.getStageCode());
        res.put("status", c.getStatus());
        res.put("caseType", c.getCaseType());
        res.put("managerLawyerId", c.getManagerLawyerId());
        res.put("participantRoles", roles);
        return res;
    }

    // ========== GET /api/tenant/cases/filter-options ==========

    public java.util.Map<String, Object> getFilterOptions() {
        java.util.Map<String, Object> options = new java.util.HashMap<>();
        options.put("roles", Arrays.asList(
            java.util.Map.of("code", "manager", "label", "负责人"),
            java.util.Map.of("code", "execution_lawyer", "label", "执行律师"),
            java.util.Map.of("code", "co_organizer", "label", "协办"),
            java.util.Map.of("code", "litigation_lawyer", "label", "诉讼律师")
        ));
        return options;
    }

    // ========== GET /api/tenant/cases/{caseId}/overview ==========

    @Transactional(readOnly = true)
    public CaseOverviewDTO getCaseOverview(String caseId) {
        CaseEntity c = requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        long respondentsCount = subjectRelationMapper.selectCount(
            new LambdaQueryWrapper<SubjectRelationEntity>()
                .eq(SubjectRelationEntity::getTenantId, tenantId)
                .eq(SubjectRelationEntity::getCaseId, caseId)
        );

        long clueCount = assetClueMapper.selectCount(
            new LambdaQueryWrapper<AssetClueEntity>()
                .eq(AssetClueEntity::getTenantId, tenantId)
                .eq(AssetClueEntity::getCaseId, caseId)
        );

        long eventCount = caseEventMapper.selectCount(
            new LambdaQueryWrapper<CaseEventEntity>()
                .eq(CaseEventEntity::getTenantId, tenantId)
                .eq(CaseEventEntity::getCaseId, caseId)
        );

        return new CaseOverviewDTO(
            c.getId(), c.getCaseNo(), c.getCaseTitle(), c.getStageCode(),
            c.getStatus(), c.getRiskLevel(),
            c.getPrincipalAmount() != null ? c.getPrincipalAmount().toPlainString() : "0.00",
            c.getClientName(), c.getManagerLawyerId(), c.getFilingCourt(),
            (int) respondentsCount, (int) clueCount, (int) eventCount,
            formatTime(c.getCreatedAt()), formatTime(c.getUpdatedAt())
        );
    }

    // ========== GET /api/tenant/cases/{caseId}/clues ==========

    @Transactional(readOnly = true)
    public List<ClueListItemDTO> listClues(String caseId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        LambdaQueryWrapper<AssetClueEntity> qw = new LambdaQueryWrapper<>();
        qw.eq(AssetClueEntity::getTenantId, tenantId)
          .eq(AssetClueEntity::getCaseId, caseId)
          .orderByDesc(AssetClueEntity::getCreatedAt);

        List<AssetClueEntity> clues = assetClueMapper.selectList(qw);

        // Collect subject IDs for name resolution
        Set<String> subjectIds = new HashSet<>();
        for (AssetClueEntity cl : clues) {
            if (cl.getLinkedSubjectId() != null) {
                subjectIds.add(cl.getLinkedSubjectId());
            }
        }
        Map<String, String> subjectNames = new HashMap<>();
        if (!subjectIds.isEmpty()) {
            List<SubjectEntity> subjects = subjectMapper.selectBatchIds(subjectIds);
            for (SubjectEntity s : subjects) {
                subjectNames.put(s.getId(), s.getName());
            }
        }

        return clues.stream()
            .map(cl -> new ClueListItemDTO(
                cl.getId(), cl.getClueType(), cl.getTitle(),
                cl.getLinkedSubjectId(),
                subjectNames.getOrDefault(cl.getLinkedSubjectId(), null),
                cl.getVerificationStatus(),
                cl.getAmount() != null ? cl.getAmount().toPlainString() : null,
                cl.getSourceType(), cl.getEvidenceLevel(), cl.getScoreCode(),
                cl.getDiscoveredAt() != null ? formatTime(cl.getDiscoveredAt()) : null
            ))
            .toList();
    }

    // ========== POST /api/tenant/cases/{caseId}/close ==========

    @Transactional
    public CaseDetailDTO closeCase(String caseId, String reason, String resultNote) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        CaseEntity existing = requireCase(caseId);

        // Cannot close an already-closed case
        if ("CLOSED".equals(existing.getStatus())) {
            throw new IllegalStateException("Case is already closed: " + caseId);
        }

        // Update status → CLOSED, stageCode → CLOSED
        jdbcTemplate.update(
            "UPDATE tenant_app.cases SET status = 'CLOSED', stage_code = 'CLOSED', updated_at = NOW() " +
            "WHERE id = ? AND tenant_id = ?",
            caseId, tenantId);

        // Write CASE_CLOSED audit event (also serves as timeline entry)
        String eventId = "AE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String extraJson = "{\"reason\":\"" + reason.replace("\"", "'") +
            "\",\"resultNote\":\"" + (resultNote != null ? resultNote.replace("\"", "'") : "") + "\"}";
        jdbcTemplate.update(
            "INSERT INTO tenant_app.audit_events " +
            "(id, tenant_id, actor_user_id, actor_role_code, action_code, target_type, target_id, " +
            "result_code, reason, request_id, extra_json, created_at) " +
            "VALUES (?, ?, ?, ?, 'CASE_CLOSED', 'CASE', ?, 'SUCCESS', ?, ?, ?::jsonb, NOW())",
            eventId, tenantId, userId,
            TenantContextHolder.get() != null ? TenantContextHolder.get().roleCode() : null,
            caseId, "结案: " + reason,
            TenantContextHolder.getRequestId(), extraJson);

        // Return updated detail — use JDBC re-read to bypass MyBatis cache
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, case_no, case_title, stage_code, status, risk_level, case_type, " +
            "principal_amount, client_name, manager_lawyer_id, filing_court, client_visible, " +
            "created_at, updated_at FROM tenant_app.cases WHERE id = ? AND tenant_id = ?",
            caseId, tenantId);
        if (rows.isEmpty()) return getCaseDetail(caseId);
        Map<String, Object> r = rows.get(0);
        return new CaseDetailDTO(
            (String) r.get("id"), (String) r.get("case_no"), (String) r.get("case_title"),
            (String) r.get("stage_code"), (String) r.get("status"), (String) r.get("risk_level"),
            (String) r.get("case_type"),
            r.get("principal_amount") != null ? r.get("principal_amount").toString() : "0.00",
            (String) r.get("client_name"), (String) r.get("manager_lawyer_id"), (String) r.get("filing_court"),
            0, 0, 0,
            r.get("client_visible") != null && Boolean.TRUE.equals(r.get("client_visible")),
            r.get("created_at") != null ? r.get("created_at").toString() : null,
            r.get("updated_at") != null ? r.get("updated_at").toString() : null
        );
    }

    // ========== Private helpers ==========

    private CaseEntity requireCase(String caseId) {
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
        // Application-level tenant check (defense-in-depth)
        String currentTenant = TenantContextHolder.getTenantId();
        if (currentTenant != null && !currentTenant.equals(c.getTenantId())) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
        return c;
    }

    private CaseListItemDTO toCaseListItem(CaseEntity c) {
        return new CaseListItemDTO(
            c.getId(), c.getCaseNo(), c.getCaseTitle(), c.getCaseType(), c.getStageCode(),
            c.getStatus(), c.getRiskLevel(),
            c.getPrincipalAmount() != null ? c.getPrincipalAmount().toPlainString() : "0.00",
            new CaseListItemDTO.OwnerDTO(c.getOwnerUserId(), c.getManagerLawyerId()),
            c.getClientName(),
            c.getClientVisible() != null && c.getClientVisible(),
            formatTime(c.getUpdatedAt())
        );
    }

    private String formatTime(java.time.OffsetDateTime t) {
        return t != null ? t.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null;
    }

    private boolean hasCaseColumn(String columnName) {
        return CASE_COLUMN_EXISTS_CACHE.computeIfAbsent(columnName, key -> {
            Integer n = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = ?",
                Integer.class,
                key
            );
            return n != null && n > 0;
        });
    }
}
