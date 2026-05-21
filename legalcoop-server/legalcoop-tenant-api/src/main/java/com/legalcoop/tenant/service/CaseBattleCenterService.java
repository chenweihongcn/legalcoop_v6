package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class CaseBattleCenterService {

    private final PermissionService permissionService;
    private final JdbcTemplate jdbcTemplate;

    public CaseBattleCenterService(PermissionService permissionService,
                                   JdbcTemplate jdbcTemplate) {
        this.permissionService = permissionService;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getBattleCenter(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        Map<String, Object> row = requireCaseRow(caseId, tenantId);
        Set<String> userPerms = permissionService.getUserPermissions(userId);

        String stageCodeFallback = trimToNull(row.get("stage_code"));
        String currentStageCode = resolveCurrentStage(caseId, tenantId, stageCodeFallback);
        String currentStageLabel = resolveStageLabel(currentStageCode);

        int respondentsCount = safeCount(
            "SELECT COUNT(*) FROM tenant_app.case_subjects WHERE tenant_id = ? AND case_id = ?",
            tenantId, caseId
        );
        int assetClueCount = safeCount(
            "SELECT COUNT(*) FROM tenant_app.asset_clues WHERE tenant_id = ? AND case_id = ?",
            tenantId, caseId
        );
        int evidenceCount = safeCount(
            "SELECT COUNT(*) FROM tenant_app.evidences WHERE tenant_id = ? AND case_id = ?",
            tenantId, caseId
        );

        Map<String, Object> caseInfo = new LinkedHashMap<>();
        caseInfo.put("caseId", String.valueOf(row.get("id")));
        caseInfo.put("caseNo", row.get("case_no"));
        caseInfo.put("caseName", row.get("case_title"));
        caseInfo.put("clientName", row.get("client_name"));
        caseInfo.put("caseType", row.get("case_type"));
        caseInfo.put("status", row.get("status"));
        caseInfo.put("riskLevel", row.get("risk_level"));
        caseInfo.put("principalAmount", row.get("principal_amount") != null ? String.valueOf(row.get("principal_amount")) : "0.00");
        caseInfo.put("managerLawyer", row.get("manager_lawyer_id"));
        caseInfo.put("filingCourt", row.get("filing_court"));
        caseInfo.put("updatedAt", row.get("updated_at") != null ? String.valueOf(row.get("updated_at")) : null);

        Map<String, Object> currentStage = new LinkedHashMap<>();
        currentStage.put("code", currentStageCode);
        currentStage.put("label", currentStageLabel);

        Map<String, Object> kpi = new LinkedHashMap<>();
        kpi.put("respondentsCount", respondentsCount);
        kpi.put("assetClueCount", assetClueCount);
        kpi.put("evidenceCount", evidenceCount);
        kpi.put("todayEvents", safeCount(
            "SELECT COUNT(*) FROM tenant_app.case_events WHERE tenant_id = ? AND case_id = ? AND created_at::date = CURRENT_DATE",
            tenantId, caseId
        ));
        kpi.put("openTasks", safeCount(
            "SELECT COUNT(*) FROM tenant_app.task_main WHERE tenant_id = ? AND case_id = ? AND status NOT IN ('DONE','CANCELLED')",
            tenantId, caseId
        ));
        kpi.put("overdueTasks", safeCount(
            "SELECT COUNT(*) FROM tenant_app.task_main WHERE tenant_id = ? AND case_id = ? AND status NOT IN ('DONE','CANCELLED') AND due_at IS NOT NULL AND due_at < NOW()",
            tenantId, caseId
        ));

        List<Map<String, Object>> visibleModules = buildVisibleModules(userPerms);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("caseInfo", caseInfo);
        data.put("currentStage", currentStage);
        data.put("kpi", kpi);
        data.put("visibleModules", visibleModules);
        data.put("moduleLayout", Map.of(
            "left", List.of("overview", "timeline", "tasks"),
            "center", List.of("clues", "evidence", "documents"),
            "right", List.of("funds", "graph", "collaboration", "audit", "archive")
        ));
        return data;
    }

    private Map<String, Object> requireCaseRow(String caseId, String tenantId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, case_no, case_title, stage_code, status, risk_level, case_type, principal_amount, " +
                "client_name, manager_lawyer_id, filing_court, updated_at " +
                "FROM tenant_app.cases WHERE id = ? AND tenant_id = ? LIMIT 1",
            caseId, tenantId
        );
        if (rows.isEmpty()) {
            throw new IllegalArgumentException("Case not found: " + caseId);
        }
        return rows.get(0);
    }

    private String resolveCurrentStage(String caseId, String tenantId, String stageCodeFallback) {
        boolean hasCurrentStage = columnExists("tenant_app", "cases", "current_stage");
        boolean hasProcessStage = columnExists("tenant_app", "cases", "process_stage");
        if (!hasCurrentStage && !hasProcessStage) {
            return stageCodeFallback;
        }

        String sql;
        if (hasCurrentStage && hasProcessStage) {
            sql = "SELECT current_stage, process_stage FROM tenant_app.cases WHERE id = ? AND tenant_id = ? LIMIT 1";
        } else if (hasCurrentStage) {
            sql = "SELECT current_stage, NULL::text AS process_stage FROM tenant_app.cases WHERE id = ? AND tenant_id = ? LIMIT 1";
        } else {
            sql = "SELECT NULL::text AS current_stage, process_stage FROM tenant_app.cases WHERE id = ? AND tenant_id = ? LIMIT 1";
        }

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            sql,
            caseId, tenantId
        );
        if (rows.isEmpty()) return stageCodeFallback;
        Map<String, Object> row = rows.get(0);
        String current = trimToNull(row.get("current_stage"));
        if (current != null) return current;
        String process = trimToNull(row.get("process_stage"));
        if (process != null) return process;
        return stageCodeFallback;
    }

    private boolean columnExists(String schema, String table, String column) {
        Integer n = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ?",
            Integer.class,
            schema, table, column
        );
        return n != null && n > 0;
    }

    private String resolveStageLabel(String stageCode) {
        if (stageCode == null) return "未知阶段";
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT stage_name FROM tenant_app.stage_template WHERE stage_code = ? LIMIT 1",
            stageCode
        );
        if (!rows.isEmpty()) {
            Object v = rows.get(0).get("stage_name");
            if (v != null) return String.valueOf(v);
        }

        return switch (stageCode) {
            case "CONSULTATION_ASSESSMENT" -> "咨询研判";
            case "PRE_LITIGATION" -> "诉前";
            case "IN_LITIGATION_ARBITRATION" -> "诉讼/仲裁中";
            case "EFFECTIVE_INSTRUMENT" -> "生效文书";
            case "BEFORE_ENFORCEMENT_FILING" -> "执行立案前";
            case "IN_ENFORCEMENT" -> "执行中";
            case "POST_TERMINATION" -> "终本后";
            case "RESUME_ENFORCEMENT" -> "恢复执行";
            default -> stageCode;
        };
    }

    private List<Map<String, Object>> buildVisibleModules(Set<String> perms) {
        List<Map<String, Object>> all = List.of(
            module("overview", "作战总览", "case.detail.view"),
            module("timeline", "作战时间线", "timeline.view"),
            module("tasks", "任务与预警", "task.view"),
            module("clues", "线索与调查", "clue.view"),
            module("evidence", "证据中心", "evidence.view"),
            module("documents", "文书卷宗", "document.view"),
            module("funds", "案款与回款", "fund.view"),
            module("graph", "关系图谱", "case.graph.view"),
            module("collaboration", "协作对接", "collaboration.view"),
            module("audit", "审计复盘", "audit.view"),
            module("archive", "归档沉淀", "archive.view")
        );

        // Bootstrap compatibility: if permission set is empty, keep baseline modules visible.
        if (perms == null || perms.isEmpty()) {
            return List.of(
                moduleVisible("overview", "作战总览"),
                moduleVisible("timeline", "作战时间线"),
                moduleVisible("tasks", "任务与预警")
            );
        }

        List<Map<String, Object>> visible = new ArrayList<>();
        for (Map<String, Object> m : all) {
            String requiredPerm = String.valueOf(m.get("requiredPerm"));
            if (perms.contains(requiredPerm) || perms.contains("case.detail.view")) {
                visible.add(moduleVisible(String.valueOf(m.get("code")), String.valueOf(m.get("label"))));
            }
        }
        return visible;
    }

    private Map<String, Object> module(String code, String label, String requiredPerm) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", code);
        m.put("label", label);
        m.put("requiredPerm", requiredPerm);
        return m;
    }

    private Map<String, Object> moduleVisible(String code, String label) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", code);
        m.put("label", label);
        return m;
    }

    private int safeCount(String sql, Object... args) {
        try {
            Integer n = jdbcTemplate.queryForObject(sql, Integer.class, args);
            return n == null ? 0 : n;
        } catch (Exception ignored) {
            return 0;
        }
    }

    private String trimToNull(Object v) {
        if (v == null) return null;
        String s = String.valueOf(v).trim();
        return s.isEmpty() ? null : s;
    }
}
