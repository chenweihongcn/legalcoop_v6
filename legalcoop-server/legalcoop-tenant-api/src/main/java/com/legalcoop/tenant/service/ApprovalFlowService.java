package com.legalcoop.tenant.service;

import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;

@Service
public class ApprovalFlowService {

    private static final Set<String> SUPPORTED_ACTION_TYPES = Set.of(
        "FILE_EXECUTION_CASE",
        "RESUME_EXECUTION",
        "TRANSFER_TO_LITIGATION",
        "START_AUCTION",
        "CHANGE_SUBJECT"
    );

    private final JdbcTemplate jdbcTemplate;
    private final AuditService auditService;

    public ApprovalFlowService(JdbcTemplate jdbcTemplate, AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.auditService = auditService;
    }

    @Transactional
    public Map<String, Object> createApproval(String caseId, String taskId, String actionType, String title, String reason, String approverId, String approverName) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        if (caseId == null || caseId.isBlank()) throw new IllegalArgumentException("caseId is required");
        if (taskId == null || taskId.isBlank()) throw new IllegalArgumentException("taskId is required");
        if (actionType == null || actionType.isBlank()) throw new IllegalArgumentException("actionType is required");

        String normalizedAction = actionType.trim().toUpperCase(Locale.ROOT);
        if (!SUPPORTED_ACTION_TYPES.contains(normalizedAction)) {
            throw new IllegalArgumentException("unsupported actionType: " + normalizedAction);
        }

        ensureCaseExists(tenantId, caseId);
        ensureTaskExists(tenantId, taskId, caseId);

        String approvalId = "APV-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String finalTitle = (title == null || title.isBlank()) ? actionLabel(normalizedAction) + "审批" : title.trim();

        jdbcTemplate.update(
            "INSERT INTO tenant_app.approval_instance (id, tenant_id, case_id, task_id, action_type, title, status, submitter_id, approver_id, approver_name, submit_reason, created_at, updated_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, NOW(), NOW())",
            approvalId, tenantId, caseId, taskId, normalizedAction, finalTitle, userId, blankToNull(approverId), blankToNull(approverName), blankToNull(reason)
        );

        String relationId = "TAR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.task_approval_relation (id, tenant_id, task_id, approval_id, relation_type, created_at) VALUES (?, ?, ?, ?, 'PRIMARY', NOW())",
            relationId, tenantId, taskId, approvalId
        );

        String oldStatus = fetchTaskStatus(tenantId, taskId);
        if (oldStatus != null && !"REVIEW".equalsIgnoreCase(oldStatus)) {
            jdbcTemplate.update(
                "UPDATE tenant_app.task_main SET status = 'REVIEW', updated_at = NOW() WHERE tenant_id = ? AND id = ?",
                tenantId, taskId
            );
            insertTaskStatusLog(tenantId, taskId, oldStatus, "REVIEW", userId, "APPROVAL_CREATED");
        }

        appendApprovalLog(tenantId, approvalId, "CREATE", userId, reason, "{\"actionType\":\"" + normalizedAction + "\"}");
        auditService.log("APPROVAL_CREATE", "APPROVAL", approvalId, "SUCCESS",
            String.format("{\"taskId\":\"%s\",\"actionType\":\"%s\"}", taskId, normalizedAction));

        return getApprovalDetail(tenantId, approvalId);
    }

    @Transactional
    public Map<String, Object> approve(String approvalId, String comment) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        Map<String, Object> approval = requireApprovalPending(tenantId, approvalId);
        String taskId = String.valueOf(approval.get("task_id"));
        String caseId = String.valueOf(approval.get("case_id"));
        String actionType = String.valueOf(approval.get("action_type"));

        jdbcTemplate.update(
            "UPDATE tenant_app.approval_instance SET status = 'APPROVED', approver_id = ?, approve_comment = ?, approved_at = NOW(), updated_at = NOW() WHERE tenant_id = ? AND id = ?",
            userId, blankToNull(comment), tenantId, approvalId
        );
        appendApprovalLog(tenantId, approvalId, "APPROVE", userId, comment, null);

        String oldStatus = fetchTaskStatus(tenantId, taskId);
        if (oldStatus != null && !"DONE".equalsIgnoreCase(oldStatus)) {
            jdbcTemplate.update("UPDATE tenant_app.task_main SET status = 'DONE', updated_at = NOW() WHERE tenant_id = ? AND id = ?", tenantId, taskId);
            insertTaskStatusLog(tenantId, taskId, oldStatus, "DONE", userId, "APPROVAL_APPROVED");
        }

        createNextStepTask(tenantId, caseId, actionType, userId, approvalId);

        auditService.log("APPROVAL_APPROVE", "APPROVAL", approvalId, "SUCCESS", "{}");
        return getApprovalDetail(tenantId, approvalId);
    }

    @Transactional
    public Map<String, Object> reject(String approvalId, String reason) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        if (reason == null || reason.isBlank()) {
            throw new IllegalArgumentException("reason is required");
        }

        Map<String, Object> approval = requireApprovalPending(tenantId, approvalId);
        String taskId = String.valueOf(approval.get("task_id"));

        jdbcTemplate.update(
            "UPDATE tenant_app.approval_instance SET status = 'REJECTED', approver_id = ?, reject_reason = ?, rejected_at = NOW(), updated_at = NOW() WHERE tenant_id = ? AND id = ?",
            userId, reason.trim(), tenantId, approvalId
        );
        appendApprovalLog(tenantId, approvalId, "REJECT", userId, reason, null);

        String oldStatus = fetchTaskStatus(tenantId, taskId);
        if (oldStatus != null && !"REJECTED".equalsIgnoreCase(oldStatus)) {
            jdbcTemplate.update("UPDATE tenant_app.task_main SET status = 'REJECTED', note = COALESCE(note, '') || '\n[审批退回] ' || ?, updated_at = NOW() WHERE tenant_id = ? AND id = ?",
                reason.trim(), tenantId, taskId);
            insertTaskStatusLog(tenantId, taskId, oldStatus, "REJECTED", userId, reason.trim());
        }

        auditService.log("APPROVAL_REJECT", "APPROVAL", approvalId, "SUCCESS", "{}");
        return getApprovalDetail(tenantId, approvalId);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listCaseApprovals(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        ensureCaseExists(tenantId, caseId);

        return jdbcTemplate.query(
            "SELECT ai.id, ai.case_id, ai.task_id, tm.title AS task_title, tm.status AS task_status, ai.action_type, ai.title, ai.status, " +
                "ai.submitter_id, ai.approver_id, ai.approver_name, ai.submit_reason, ai.approve_comment, ai.reject_reason, ai.approved_at, ai.rejected_at, ai.created_at, ai.updated_at " +
                "FROM tenant_app.approval_instance ai " +
                "LEFT JOIN tenant_app.task_main tm ON tm.tenant_id = ai.tenant_id AND tm.id = ai.task_id " +
                "WHERE ai.tenant_id = ? AND ai.case_id = ? " +
                "ORDER BY CASE WHEN ai.status = 'PENDING' THEN 0 ELSE 1 END, ai.updated_at DESC",
            (rs, i) -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("approvalId", rs.getString("id"));
                m.put("caseId", rs.getString("case_id"));
                m.put("taskId", rs.getString("task_id"));
                m.put("taskTitle", rs.getString("task_title"));
                m.put("taskStatus", rs.getString("task_status"));
                m.put("actionType", rs.getString("action_type"));
                m.put("actionLabel", actionLabel(rs.getString("action_type")));
                m.put("title", rs.getString("title"));
                m.put("status", rs.getString("status"));
                m.put("submitterId", rs.getString("submitter_id"));
                m.put("approverId", rs.getString("approver_id"));
                m.put("approverName", rs.getString("approver_name"));
                m.put("submitReason", rs.getString("submit_reason"));
                m.put("approveComment", rs.getString("approve_comment"));
                m.put("rejectReason", rs.getString("reject_reason"));
                m.put("approvedAt", toOffsetDateTime(rs.getTimestamp("approved_at")));
                m.put("rejectedAt", toOffsetDateTime(rs.getTimestamp("rejected_at")));
                m.put("createdAt", toOffsetDateTime(rs.getTimestamp("created_at")));
                m.put("updatedAt", toOffsetDateTime(rs.getTimestamp("updated_at")));
                return m;
            },
            tenantId, caseId
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getApprovalDetail(String tenantId, String approvalId) {
        List<Map<String, Object>> list = jdbcTemplate.queryForList(
            "SELECT id, case_id, task_id, action_type, title, status, submitter_id, approver_id, approver_name, submit_reason, approve_comment, reject_reason, approved_at, rejected_at, created_at, updated_at " +
                "FROM tenant_app.approval_instance WHERE tenant_id = ? AND id = ?",
            tenantId, approvalId
        );
        if (list.isEmpty()) {
            throw new ResourceNotFoundException("Approval not found: " + approvalId);
        }
        Map<String, Object> r = list.get(0);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("approvalId", r.get("id"));
        m.put("caseId", r.get("case_id"));
        m.put("taskId", r.get("task_id"));
        m.put("actionType", r.get("action_type"));
        m.put("actionLabel", actionLabel((String) r.get("action_type")));
        m.put("title", r.get("title"));
        m.put("status", r.get("status"));
        m.put("submitterId", r.get("submitter_id"));
        m.put("approverId", r.get("approver_id"));
        m.put("approverName", r.get("approver_name"));
        m.put("submitReason", r.get("submit_reason"));
        m.put("approveComment", r.get("approve_comment"));
        m.put("rejectReason", r.get("reject_reason"));
        m.put("approvedAt", toOffsetDateTime((Timestamp) r.get("approved_at")));
        m.put("rejectedAt", toOffsetDateTime((Timestamp) r.get("rejected_at")));
        m.put("createdAt", toOffsetDateTime((Timestamp) r.get("created_at")));
        m.put("updatedAt", toOffsetDateTime((Timestamp) r.get("updated_at")));
        return m;
    }

    private void ensureCaseExists(String tenantId, String caseId) {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE tenant_id = ? AND id = ?",
            Integer.class,
            tenantId, caseId
        );
        if (count == null || count == 0) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
    }

    private void ensureTaskExists(String tenantId, String taskId, String caseId) {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.task_main WHERE tenant_id = ? AND id = ? AND case_id = ?",
            Integer.class,
            tenantId, taskId, caseId
        );
        if (count == null || count == 0) {
            throw new ResourceNotFoundException("Task not found: " + taskId);
        }
    }

    private Map<String, Object> requireApprovalPending(String tenantId, String approvalId) {
        List<Map<String, Object>> list = jdbcTemplate.queryForList(
            "SELECT id, case_id, task_id, action_type, status FROM tenant_app.approval_instance WHERE tenant_id = ? AND id = ?",
            tenantId, approvalId
        );
        if (list.isEmpty()) {
            throw new ResourceNotFoundException("Approval not found: " + approvalId);
        }
        Map<String, Object> approval = list.get(0);
        String status = String.valueOf(approval.get("status"));
        if (!"PENDING".equalsIgnoreCase(status)) {
            throw new IllegalStateException("approval already handled: " + approvalId);
        }
        return approval;
    }

    private String fetchTaskStatus(String tenantId, String taskId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT status FROM tenant_app.task_main WHERE tenant_id = ? AND id = ?",
            tenantId, taskId
        );
        if (rows.isEmpty()) return null;
        Object value = rows.get(0).get("status");
        return value == null ? null : String.valueOf(value);
    }

    private void insertTaskStatusLog(String tenantId, String taskId, String fromStatus, String toStatus, String userId, String comment) {
        String logId = "TSL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.task_status_log (id, tenant_id, task_id, from_status, to_status, operator_id, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())",
            logId, tenantId, taskId, fromStatus, toStatus, userId, blankToNull(comment)
        );
    }

    private void appendApprovalLog(String tenantId, String approvalId, String action, String operatorId, String comment, String snapshotJson) {
        String id = "AAL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.approval_action_log (id, tenant_id, approval_id, action, operator_id, comment, snapshot_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())",
            id, tenantId, approvalId, action, operatorId, blankToNull(comment), snapshotJson == null ? "{}" : snapshotJson
        );
    }

    private void createNextStepTask(String tenantId, String caseId, String actionType, String assigneeId, String approvalId) {
        String taskId = "TM-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String title = nextTaskTitle(actionType);
        String taskType = "FOLLOWUP_" + actionType;

        jdbcTemplate.update(
            "INSERT INTO tenant_app.task_main (id, tenant_id, case_id, title, task_type, status, priority, due_at, note, created_by, created_at, updated_at) " +
                "VALUES (?, ?, ?, ?, ?, 'ASSIGNED', 'NORMAL', NOW() + INTERVAL '3 day', ?, ?, NOW(), NOW())",
            taskId, tenantId, caseId, title, taskType, "审批通过后自动生成", assigneeId
        );

        String assigneePk = "TA-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.task_assignee (id, tenant_id, task_id, user_id, role_in_task, assigned_at) VALUES (?, ?, ?, ?, 'ASSIGNEE', NOW())",
            assigneePk, tenantId, taskId, assigneeId
        );

        insertTaskStatusLog(tenantId, taskId, null, "ASSIGNED", assigneeId, "AUTO_NEXT_TASK_FROM_APPROVAL");

        String relationId = "TAR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.task_approval_relation (id, tenant_id, task_id, approval_id, relation_type, created_at) VALUES (?, ?, ?, ?, 'NEXT_STEP', NOW())",
            relationId, tenantId, taskId, approvalId
         );
     }
 
    private String nextTaskTitle(String actionType) {
        return switch (actionType) {
            case "FILE_EXECUTION_CASE" -> "补齐立案材料并提交法院";
            case "RESUME_EXECUTION" -> "恢复执行后续跟进与反馈";
            case "TRANSFER_TO_LITIGATION" -> "转诉讼路径准备与立案推进";
            case "START_AUCTION" -> "拍卖流程启动与节点跟踪";
            case "CHANGE_SUBJECT" -> "主体变更材料提交与确认";
            default -> "审批通过后的下一步任务";
        };
    }

    private String actionLabel(String actionType) {
        if (actionType == null) return "审批动作";
        return switch (actionType.toUpperCase(Locale.ROOT)) {
            case "FILE_EXECUTION_CASE" -> "申请执行立案";
            case "RESUME_EXECUTION" -> "恢复执行";
            case "TRANSFER_TO_LITIGATION" -> "转诉讼路径";
            case "START_AUCTION" -> "启动拍卖";
            case "CHANGE_SUBJECT" -> "追加/变更主体";
            default -> actionType;
        };
    }

    private OffsetDateTime toOffsetDateTime(Timestamp ts) {
        if (ts == null) return null;
        return ts.toInstant().atOffset(ZoneOffset.UTC);
    }

    private String blankToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
