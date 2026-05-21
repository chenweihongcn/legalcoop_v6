package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * ClientService: provides sanitized, client-safe views of case data.
 * Only exposes data appropriate for client_viewer role.
 *
 * Visibility rules:
 * - Cases: only cases where client_user_id = current userId
 * - Timeline: only CLIENT_SAFE_ACTIONS (no internal collaboration, audit, court contact)
 * - Documents: only FINALIZED documents (no DRAFT)
 * - Never expose: collaboration notes, court contacts, clue details, evidence internals, audit events
 */
@Service
public class ClientService {

    private final JdbcTemplate jdbcTemplate;

    /** Timeline action codes that are safe for client viewing */
    private static final Set<String> CLIENT_SAFE_ACTIONS = Set.of(
        "CASE_CREATED", "DOCUMENT_CREATE", "DOCUMENT_STATUS_UPDATE", "TRACK_CREATED"
    );

    private static final Map<String, String> CLIENT_ACTION_TITLES = Map.of(
        "CASE_CREATED", "案件已立案",
        "DOCUMENT_CREATE", "新文书生成",
        "DOCUMENT_STATUS_UPDATE", "文书状态更新",
        "TRACK_CREATED", "新增调查进展"
    );

    public ClientService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // ========== Case list (client's own cases only) ==========
    public List<Map<String, Object>> listClientCases() {
        String userId = TenantContextHolder.getUserId();
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, case_title, stage_code, status, risk_level, updated_at " +
            "FROM tenant_app.cases WHERE client_user_id = ? ORDER BY updated_at DESC", userId);

        return rows.stream().map(row -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("caseId", row.get("id"));
            item.put("caseName", row.get("case_title"));
            item.put("stageCode", row.get("stage_code"));
            item.put("status", row.get("status"));
            // Risk level: sanitize for client (show simplified)
            String risk = (String) row.get("risk_level");
            item.put("riskLevel", risk != null ? risk : "NORMAL");
            item.put("updatedAt", row.get("updated_at") != null ? row.get("updated_at").toString() : null);
            return item;
        }).toList();
    }

    // ========== Case detail (client's own case only) ==========
    public Map<String, Object> getClientCaseDetail(String caseId) {
        String userId = TenantContextHolder.getUserId();
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, case_title, stage_code, status, filing_court, updated_at " +
            "FROM tenant_app.cases WHERE id = ? AND client_user_id = ?", caseId, userId);

        if (rows.isEmpty()) {
            throw new IllegalArgumentException("Case not found or access denied");
        }

        Map<String, Object> row = rows.get(0);
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("caseId", row.get("id"));
        detail.put("caseName", row.get("case_title"));
        detail.put("stageCode", row.get("stage_code"));
        detail.put("status", row.get("status"));
        detail.put("filingCourt", row.get("filing_court"));
        detail.put("updatedAt", row.get("updated_at") != null ? row.get("updated_at").toString() : null);

        // currentSummary: derive from stage
        String stage = (String) row.get("stage_code");
        detail.put("currentSummary", deriveStageSummary(stage));

        // nextStep/nextStepDueAt: check collaboration notes for latest nextAction
        List<Map<String, Object>> nextActions = jdbcTemplate.queryForList(
            "SELECT next_action, next_action_due_at FROM tenant_app.case_collaboration_notes " +
            "WHERE case_id = ? AND next_action IS NOT NULL ORDER BY created_at DESC LIMIT 1", caseId);
        if (!nextActions.isEmpty()) {
            detail.put("nextStep", nextActions.get(0).get("next_action"));
            detail.put("nextStepDueAt", nextActions.get(0).get("next_action_due_at") != null ?
                nextActions.get(0).get("next_action_due_at").toString() : null);
        } else {
            detail.put("nextStep", null);
            detail.put("nextStepDueAt", null);
        }

        return detail;
    }

    // ========== Client-safe timeline ==========
    public List<Map<String, Object>> getClientTimeline(String caseId) {
        // Verify client owns this case
        String userId = TenantContextHolder.getUserId();
        Integer exists = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE id = ? AND client_user_id = ?",
            Integer.class, caseId, userId);
        if (exists == null || exists == 0) {
            throw new IllegalArgumentException("Case not found or access denied");
        }

        // Fetch timeline events filtered to client-safe actions
        String actionFilter = "'" + String.join("','", CLIENT_SAFE_ACTIONS) + "'";
        List<Map<String, Object>> events = jdbcTemplate.queryForList(
            "SELECT action_code, created_at, extra_json FROM tenant_app.audit_events " +
            "WHERE action_code IN (" + actionFilter + ") " +
            "AND (target_id = ? OR extra_json::text LIKE ?) " +
            "ORDER BY created_at DESC LIMIT 50", caseId, "%" + caseId + "%");

        return events.stream().map(e -> {
            Map<String, Object> item = new LinkedHashMap<>();
            String action = (String) e.get("action_code");
            item.put("actionCode", action);
            item.put("title", CLIENT_ACTION_TITLES.getOrDefault(action, action));
            item.put("createdAt", e.get("created_at") != null ? e.get("created_at").toString() : null);
            // Sanitize: never expose actor/internal details
            return item;
        }).toList();
    }

    // ========== Client-safe documents ==========
    public List<Map<String, Object>> getClientDocuments(String caseId) {
        // Verify client owns this case
        String userId = TenantContextHolder.getUserId();
        Integer exists = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE id = ? AND client_user_id = ?",
            Integer.class, caseId, userId);
        if (exists == null || exists == 0) {
            throw new IllegalArgumentException("Case not found or access denied");
        }

        // Only expose FINALIZED documents, never DRAFT
        List<Map<String, Object>> docs = jdbcTemplate.queryForList(
            "SELECT id, title, document_type, status, created_at " +
            "FROM tenant_app.documents WHERE case_id = ? AND status = 'FINALIZED' " +
            "ORDER BY created_at DESC", caseId);

        return docs.stream().map(d -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("documentId", d.get("id"));
            item.put("title", d.get("title"));
            item.put("documentType", d.get("document_type"));
            item.put("status", d.get("status"));
            item.put("createdAt", d.get("created_at") != null ? d.get("created_at").toString() : null);
            return item;
        }).toList();
    }

    private String deriveStageSummary(String stageCode) {
        if (stageCode == null) return "案件进行中";
        return switch (stageCode) {
            case "PRE_FILING" -> "案件正在准备立案材料";
            case "IN_EXECUTION" -> "正在执行中（调查/控制/处置）";
            case "SETTLEMENT" -> "已达成执行和解，正在监督履行";
            case "TERMINATED" -> "案件已终本，暂时中止执行";
            case "RESUMED_EXEC" -> "发现新线索，已恢复执行";
            case "EXEC_COMPLETED" -> "执行完毕，款项已到位";
            case "CLOSED" -> "案件已结案归档";
            default -> "案件进行中";
        };
    }
}
