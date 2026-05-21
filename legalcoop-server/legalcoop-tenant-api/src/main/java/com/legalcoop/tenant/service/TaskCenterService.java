package com.legalcoop.tenant.service;

import com.legalcoop.common.dto.tasks.TaskCenterItemDTO;
import com.legalcoop.common.dto.tasks.TaskCommentItemDTO;
import com.legalcoop.common.dto.tasks.TaskMySummaryDTO;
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
public class TaskCenterService {

    private static final Set<String> DONE_STATUSES = Set.of("DONE", "CANCELLED");
    private static final Set<String> VALID_STATUSES = Set.of("ASSIGNED", "WORKING", "SUBMITTED", "REVIEW", "DONE", "REJECTED", "CANCELLED");

    private static final Map<String, Set<String>> ALLOWED_TRANSITIONS = Map.of(
        "ASSIGNED", Set.of("WORKING", "CANCELLED"),
        "WORKING", Set.of("SUBMITTED", "DONE", "REJECTED", "CANCELLED"),
        "SUBMITTED", Set.of("REVIEW", "DONE", "REJECTED", "CANCELLED"),
        "REVIEW", Set.of("DONE", "REJECTED", "CANCELLED"),
        "REJECTED", Set.of("WORKING", "CANCELLED"),
        "DONE", Set.of(),
        "CANCELLED", Set.of()
    );

    private final JdbcTemplate jdbcTemplate;
    private final AuditService auditService;

    public TaskCenterService(JdbcTemplate jdbcTemplate, AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.auditService = auditService;
    }

    @Transactional
    public TaskCenterItemDTO createTask(String caseId, String title, String taskType, String assigneeId, String priority, OffsetDateTime dueAt, String note) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        if (caseId == null || caseId.isBlank()) {
            throw new IllegalArgumentException("caseId is required");
        }
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("title is required");
        }
        if (taskType == null || taskType.isBlank()) {
            throw new IllegalArgumentException("taskType is required");
        }

        Integer caseExists = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE tenant_id = ? AND id = ?",
            Integer.class,
            tenantId, caseId
        );
        if (caseExists == null || caseExists == 0) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }

        String taskId = "TM-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String assignee = (assigneeId == null || assigneeId.isBlank()) ? userId : assigneeId.trim();
        String normalizedPriority = (priority == null || priority.isBlank()) ? "NORMAL" : priority.trim().toUpperCase();

        jdbcTemplate.update(
            "INSERT INTO tenant_app.task_main (id, tenant_id, case_id, title, task_type, status, priority, due_at, note, created_by, created_at, updated_at) " +
                "VALUES (?, ?, ?, ?, ?, 'ASSIGNED', ?, ?, ?, ?, NOW(), NOW())",
            taskId, tenantId, caseId, title.trim(), taskType.trim(), normalizedPriority, dueAt, note, userId
        );

        String assigneeIdPk = "TA-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.task_assignee (id, tenant_id, task_id, user_id, role_in_task, assigned_at) VALUES (?, ?, ?, ?, 'ASSIGNEE', NOW())",
            assigneeIdPk, tenantId, taskId, assignee
        );

        String statusLogId = "TSL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.task_status_log (id, tenant_id, task_id, from_status, to_status, operator_id, comment, created_at) " +
                "VALUES (?, ?, ?, NULL, 'ASSIGNED', ?, 'TASK_CREATED', NOW())",
            statusLogId, tenantId, taskId, userId
        );

        auditService.log("TASK_CREATE", "TASK", taskId, "SUCCESS",
            String.format("{\"caseId\":\"%s\",\"taskType\":\"%s\"}", caseId, taskType.trim()));

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT tm.id, tm.case_id, c.case_title, c.case_no, tm.title, tm.task_type, tm.status, tm.priority, " +
                "ta.role_in_task, tm.related_type, tm.related_id, tm.note, tm.due_at, tm.updated_at " +
                "FROM tenant_app.task_main tm " +
                "JOIN tenant_app.task_assignee ta ON ta.task_id = tm.id AND ta.tenant_id = tm.tenant_id " +
                "LEFT JOIN tenant_app.cases c ON c.id = tm.case_id AND c.tenant_id = tm.tenant_id " +
                "WHERE tm.id = ? AND tm.tenant_id = ? AND ta.user_id = ?",
            taskId, tenantId, assignee
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Task not found after create: " + taskId);
        }

        Map<String, Object> r = rows.get(0);
        return new TaskCenterItemDTO(
            String.valueOf(r.get("id")),
            (String) r.get("case_id"),
            (String) r.get("case_title"),
            (String) r.get("case_no"),
            (String) r.get("title"),
            (String) r.get("task_type"),
            (String) r.get("status"),
            (String) r.get("priority"),
            (String) r.get("role_in_task"),
            (String) r.get("related_type"),
            (String) r.get("related_id"),
            (String) r.get("note"),
            toOffsetDateTime((Timestamp) r.get("due_at")),
            toOffsetDateTime((Timestamp) r.get("updated_at"))
        );
    }

    @Transactional(readOnly = true)
    public List<TaskCenterItemDTO> listMyTasks(String status, String taskType, String bucket, int pageNo, int pageSize) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        StringBuilder sql = new StringBuilder(
            "SELECT tm.id, tm.case_id, c.case_title, c.case_no, tm.title, tm.task_type, tm.status, tm.priority, " +
                "ta.role_in_task, tm.related_type, tm.related_id, tm.note, tm.due_at, tm.updated_at " +
                "FROM tenant_app.task_main tm " +
                "JOIN tenant_app.task_assignee ta ON ta.task_id = tm.id AND ta.tenant_id = tm.tenant_id " +
                "LEFT JOIN tenant_app.cases c ON c.id = tm.case_id AND c.tenant_id = tm.tenant_id " +
                "WHERE tm.tenant_id = ? AND ta.user_id = ?"
        );
        List<Object> params = new ArrayList<>();
        params.add(tenantId);
        params.add(userId);

        if (status != null && !status.isBlank()) {
            sql.append(" AND tm.status = ?");
            params.add(status.trim());
        }
        if (taskType != null && !taskType.isBlank()) {
            sql.append(" AND tm.task_type = ?");
            params.add(taskType.trim());
        }
        if (bucket != null && !bucket.isBlank()) {
            appendBucketClause(sql, params, bucket.trim());
        }

        sql.append(" ORDER BY tm.due_at NULLS LAST, tm.updated_at DESC LIMIT ? OFFSET ?");
        params.add(pageSize);
        params.add((pageNo - 1) * pageSize);

        return jdbcTemplate.query(sql.toString(), (rs, rowNum) -> new TaskCenterItemDTO(
            rs.getString("id"),
            rs.getString("case_id"),
            rs.getString("case_title"),
            rs.getString("case_no"),
            rs.getString("title"),
            rs.getString("task_type"),
            rs.getString("status"),
            rs.getString("priority"),
            rs.getString("role_in_task"),
            rs.getString("related_type"),
            rs.getString("related_id"),
            rs.getString("note"),
            toOffsetDateTime(rs.getTimestamp("due_at")),
            toOffsetDateTime(rs.getTimestamp("updated_at"))
        ), params.toArray());
    }

    @Transactional(readOnly = true)
    public TaskMySummaryDTO getMySummary() {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        String base =
            " FROM tenant_app.task_main tm " +
                "JOIN tenant_app.task_assignee ta ON ta.task_id = tm.id AND ta.tenant_id = tm.tenant_id " +
                "WHERE tm.tenant_id = ? AND ta.user_id = ?";

        int todayTodo = queryCount(
            "SELECT COUNT(*)" + base +
                " AND tm.status NOT IN ('DONE','CANCELLED') AND tm.due_at IS NOT NULL AND tm.due_at::date = CURRENT_DATE",
            tenantId, userId
        );
        int weekDue = queryCount(
            "SELECT COUNT(*)" + base +
                " AND tm.status NOT IN ('DONE','CANCELLED') AND tm.due_at IS NOT NULL AND tm.due_at::date > CURRENT_DATE AND tm.due_at::date <= CURRENT_DATE + INTERVAL '7 day'",
            tenantId, userId
        );
        int overdue = queryCount(
            "SELECT COUNT(*)" + base +
                " AND tm.status NOT IN ('DONE','CANCELLED') AND tm.due_at IS NOT NULL AND tm.due_at::date < CURRENT_DATE",
            tenantId, userId
        );
        int pendingApproval = queryCount(
            "SELECT COUNT(*)" + base + " AND tm.status IN ('SUBMITTED','REVIEW')",
            tenantId, userId
        );
        int returnedForFix = queryCount(
            "SELECT COUNT(*)" + base + " AND tm.status = 'REJECTED'",
            tenantId, userId
        );

        int totalReminder = todayTodo + weekDue + overdue + pendingApproval + returnedForFix;
        return new TaskMySummaryDTO(todayTodo, weekDue, overdue, pendingApproval, returnedForFix, totalReminder);
    }

    @Transactional
    public TaskCenterItemDTO updateStatus(String taskId, String newStatus, String comment) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        if (newStatus == null || newStatus.isBlank()) {
            throw new IllegalArgumentException("status is required");
        }
        String target = newStatus.trim().toUpperCase();
        if (!VALID_STATUSES.contains(target)) {
            throw new IllegalArgumentException("invalid status: " + target);
        }

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT tm.id, tm.case_id, tm.status, tm.title, c.case_title, c.case_no, tm.task_type, tm.priority, " +
                "ta.role_in_task, tm.related_type, tm.related_id, tm.note, tm.due_at, tm.updated_at " +
                "FROM tenant_app.task_main tm " +
                "LEFT JOIN tenant_app.cases c ON c.id = tm.case_id AND c.tenant_id = tm.tenant_id " +
                "LEFT JOIN tenant_app.task_assignee ta ON ta.task_id = tm.id AND ta.tenant_id = tm.tenant_id AND ta.user_id = ? " +
                "WHERE tm.id = ? AND tm.tenant_id = ?",
            userId, taskId, tenantId
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Task not found: " + taskId);
        }

        Map<String, Object> task = rows.get(0);
        String fromStatus = String.valueOf(task.get("status"));
        Set<String> allowed = ALLOWED_TRANSITIONS.getOrDefault(fromStatus, Set.of());
        if (!allowed.contains(target) && !fromStatus.equals(target)) {
            throw new IllegalStateException("status transition denied: " + fromStatus + " -> " + target);
        }

        jdbcTemplate.update(
            "UPDATE tenant_app.task_main SET status = ?, updated_at = NOW() WHERE id = ? AND tenant_id = ?",
            target, taskId, tenantId
        );

        String logId = "TSL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.task_status_log (id, tenant_id, task_id, from_status, to_status, operator_id, comment, created_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, NOW())",
            logId, tenantId, taskId, fromStatus, target, userId, comment
        );

        if (comment != null && !comment.isBlank()) {
            addComment(taskId, comment.trim());
        }

        auditService.log("TASK_STATUS_UPDATE", "TASK", taskId, "SUCCESS",
            String.format("{\"from\":\"%s\",\"to\":\"%s\"}", fromStatus, target));

        List<Map<String, Object>> updated = jdbcTemplate.queryForList(
            "SELECT tm.id, tm.case_id, c.case_title, c.case_no, tm.title, tm.task_type, tm.status, tm.priority, " +
                "ta.role_in_task, tm.related_type, tm.related_id, tm.note, tm.due_at, tm.updated_at " +
                "FROM tenant_app.task_main tm " +
                "JOIN tenant_app.task_assignee ta ON ta.task_id = tm.id AND ta.tenant_id = tm.tenant_id " +
                "LEFT JOIN tenant_app.cases c ON c.id = tm.case_id AND c.tenant_id = tm.tenant_id " +
                "WHERE tm.id = ? AND tm.tenant_id = ? AND ta.user_id = ?",
            taskId, tenantId, userId
        );
        if (updated.isEmpty()) {
            throw new ResourceNotFoundException("Task not found after update: " + taskId);
        }
        Map<String, Object> r = updated.get(0);
        return new TaskCenterItemDTO(
            String.valueOf(r.get("id")),
            (String) r.get("case_id"),
            (String) r.get("case_title"),
            (String) r.get("case_no"),
            (String) r.get("title"),
            (String) r.get("task_type"),
            (String) r.get("status"),
            (String) r.get("priority"),
            (String) r.get("role_in_task"),
            (String) r.get("related_type"),
            (String) r.get("related_id"),
            (String) r.get("note"),
            toOffsetDateTime((Timestamp) r.get("due_at")),
            toOffsetDateTime((Timestamp) r.get("updated_at"))
        );
    }

    @Transactional
    public TaskCommentItemDTO addComment(String taskId, String content) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        if (content == null || content.isBlank()) {
            throw new IllegalArgumentException("content is required");
        }

        Integer exists = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.task_main WHERE id = ? AND tenant_id = ?",
            Integer.class,
            taskId, tenantId
        );
        if (exists == null || exists == 0) {
            throw new ResourceNotFoundException("Task not found: " + taskId);
        }

        String commentId = "TC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.task_comment (id, tenant_id, task_id, user_id, content, created_at) VALUES (?, ?, ?, ?, ?, NOW())",
            commentId, tenantId, taskId, userId, content
        );

        auditService.log("TASK_COMMENT_CREATE", "TASK", taskId, "SUCCESS", "{\"commentId\":\"" + commentId + "\"}");

        return new TaskCommentItemDTO(commentId, taskId, userId, content, OffsetDateTime.now());
    }

    private int queryCount(String sql, String tenantId, String userId) {
        Integer n = jdbcTemplate.queryForObject(sql, Integer.class, tenantId, userId);
        return n == null ? 0 : n;
    }

    private void appendBucketClause(StringBuilder sql, List<Object> params, String bucket) {
        String normalized = bucket.toLowerCase();
        if ("today".equals(normalized)) {
            sql.append(" AND tm.status NOT IN ('DONE','CANCELLED') AND tm.due_at IS NOT NULL AND tm.due_at::date = CURRENT_DATE");
        } else if ("week".equals(normalized)) {
            sql.append(" AND tm.status NOT IN ('DONE','CANCELLED') AND tm.due_at IS NOT NULL AND tm.due_at::date > CURRENT_DATE AND tm.due_at::date <= CURRENT_DATE + INTERVAL '7 day'");
        } else if ("overdue".equals(normalized)) {
            sql.append(" AND tm.status NOT IN ('DONE','CANCELLED') AND tm.due_at IS NOT NULL AND tm.due_at::date < CURRENT_DATE");
        } else if ("approval".equals(normalized)) {
            sql.append(" AND tm.status IN ('SUBMITTED','REVIEW')");
        } else if ("rework".equals(normalized)) {
            sql.append(" AND tm.status = 'REJECTED'");
        }
    }

    private OffsetDateTime toOffsetDateTime(Timestamp ts) {
        if (ts == null) return null;
        return ts.toInstant().atOffset(ZoneOffset.UTC);
    }
}
