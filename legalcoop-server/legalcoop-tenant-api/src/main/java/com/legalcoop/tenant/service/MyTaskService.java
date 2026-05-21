package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.CaseEntity;
import com.legalcoop.persistence.entity.CaseTaskEntity;
import com.legalcoop.persistence.mapper.CaseMapper;
import com.legalcoop.persistence.mapper.CaseTaskMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Service for cross-case task aggregation (my-tasks, tasks-monitor, team-tasks).
 */
@Service
public class MyTaskService {

    private final CaseTaskMapper taskMapper;
    private final CaseMapper caseMapper;

    public MyTaskService(CaseTaskMapper taskMapper, CaseMapper caseMapper) {
        this.taskMapper = taskMapper;
        this.caseMapper = caseMapper;
    }

    /**
     * List tasks assigned to the given user across all cases.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> listMyTasks(String userId) {
        String tenantId = TenantContextHolder.getTenantId();

        List<CaseTaskEntity> tasks = taskMapper.selectList(
            new LambdaQueryWrapper<CaseTaskEntity>()
                .eq(CaseTaskEntity::getTenantId, tenantId)
                .eq(CaseTaskEntity::getAssigneeId, userId)
                .notIn(CaseTaskEntity::getStatus, List.of("DONE", "CANCELLED"))
                .orderByAsc(CaseTaskEntity::getDueAt)
        );

        // Batch fetch case info
        Map<String, CaseEntity> caseMap = getCaseMap(tenantId, tasks);

        return tasks.stream().map(t -> toMyTaskItem(t, caseMap.get(t.getCaseId()))).toList();
    }

    /**
     * Monitor tasks created by the given user (published tasks).
     */
    @Transactional(readOnly = true)
    public Map<String, Object> monitorTasks(String userId) {
        String tenantId = TenantContextHolder.getTenantId();

        List<CaseTaskEntity> tasks = taskMapper.selectList(
            new LambdaQueryWrapper<CaseTaskEntity>()
                .eq(CaseTaskEntity::getTenantId, tenantId)
                .eq(CaseTaskEntity::getCreatedBy, userId)
                .orderByDesc(CaseTaskEntity::getCreatedAt)
        );

        Map<String, CaseEntity> caseMap = getCaseMap(tenantId, tasks);

        long total = tasks.size();
        long done = tasks.stream().filter(t -> "DONE".equals(t.getStatus())).count();
        long cancelled = tasks.stream().filter(t -> "CANCELLED".equals(t.getStatus())).count();
        long active = total - done - cancelled;
        long overdue = tasks.stream().filter(t -> isOverdue(t)).count();
        double rate = total > 0 ? Math.round(done * 100.0 / total) : 0;

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("total", total);
        stats.put("done", done);
        stats.put("active", active);
        stats.put("overdue", overdue);
        stats.put("completionRate", rate);

        // Group by case
        Map<String, List<CaseTaskEntity>> grouped = tasks.stream()
            .collect(Collectors.groupingBy(CaseTaskEntity::getCaseId, LinkedHashMap::new, Collectors.toList()));

        List<Map<String, Object>> cases = new ArrayList<>();
        for (var entry : grouped.entrySet()) {
            CaseEntity c = caseMap.get(entry.getKey());
            Map<String, Object> cg = new LinkedHashMap<>();
            cg.put("caseId", entry.getKey());
            cg.put("caseTitle", c != null ? c.getCaseTitle() : "");
            cg.put("caseNumber", c != null ? c.getCaseNo() : "");
            cg.put("tasks", entry.getValue().stream().map(t -> toMonitorTaskItem(t)).toList());
            cases.add(cg);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("stats", stats);
        result.put("cases", cases);
        return result;
    }

    /**
     * Team-wide task summary per user.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> teamTasks() {
        String tenantId = TenantContextHolder.getTenantId();

        List<CaseTaskEntity> allTasks = taskMapper.selectList(
            new LambdaQueryWrapper<CaseTaskEntity>()
                .eq(CaseTaskEntity::getTenantId, tenantId)
        );

        // Group by assignee
        Map<String, List<CaseTaskEntity>> byUser = allTasks.stream()
            .filter(t -> t.getAssigneeId() != null)
            .collect(Collectors.groupingBy(CaseTaskEntity::getAssigneeId));

        List<Map<String, Object>> result = new ArrayList<>();
        for (var entry : byUser.entrySet()) {
            List<CaseTaskEntity> tasks = entry.getValue();
            long total = tasks.size();
            long done = tasks.stream().filter(t -> "DONE".equals(t.getStatus())).count();
            long active = tasks.stream().filter(t -> !Set.of("DONE", "CANCELLED").contains(t.getStatus())).count();
            long overdue = tasks.stream().filter(t -> isOverdue(t)).count();

            Map<String, Object> member = new LinkedHashMap<>();
            member.put("userId", entry.getKey());
            member.put("name", tasks.get(0).getAssigneeName() != null ? tasks.get(0).getAssigneeName() : entry.getKey());
            member.put("total", total);
            member.put("done", done);
            member.put("active", active);
            member.put("overdue", overdue);
            result.add(member);
        }
        // Sort by active desc
        result.sort((a, b) -> Long.compare((long)b.get("active"), (long)a.get("active")));
        return result;
    }

    // --- helpers ---

    private boolean isOverdue(CaseTaskEntity t) {
        return t.getDueAt() != null
            && t.getDueAt().isBefore(OffsetDateTime.now())
            && !Set.of("DONE", "CANCELLED").contains(t.getStatus());
    }

    private Map<String, CaseEntity> getCaseMap(String tenantId, List<CaseTaskEntity> tasks) {
        Set<String> caseIds = tasks.stream().map(CaseTaskEntity::getCaseId).collect(Collectors.toSet());
        if (caseIds.isEmpty()) return Map.of();
        List<CaseEntity> cases = caseMapper.selectList(
            new LambdaQueryWrapper<CaseEntity>()
                .eq(CaseEntity::getTenantId, tenantId)
                .in(CaseEntity::getId, caseIds)
        );
        return cases.stream().collect(Collectors.toMap(CaseEntity::getId, c -> c, (a, b) -> a));
    }

    private Map<String, Object> toMyTaskItem(CaseTaskEntity t, CaseEntity c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("taskId", t.getId());
        m.put("caseId", t.getCaseId());
        m.put("caseTitle", c != null ? c.getCaseTitle() : "");
        m.put("caseNumber", c != null ? c.getCaseNo() : "");
        m.put("title", t.getTitle());
        m.put("taskType", t.getTaskType());
        m.put("status", t.getStatus());
        m.put("priority", t.getPriority());
        m.put("assigneeId", t.getAssigneeId());
        m.put("assigneeName", t.getAssigneeName());
        m.put("dueAt", t.getDueAt());
        m.put("startedAt", null);
        m.put("completedAt", null);
        m.put("needsReview", false);
        m.put("note", t.getNote());
        m.put("createdBy", t.getCreatedBy());
        m.put("createdByName", null);
        m.put("createdAt", t.getCreatedAt());
        m.put("reviewNote", null);
        return m;
    }

    private Map<String, Object> toMonitorTaskItem(CaseTaskEntity t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("taskId", t.getId());
        m.put("title", t.getTitle());
        m.put("taskType", t.getTaskType());
        m.put("status", t.getStatus());
        m.put("priority", t.getPriority());
        m.put("assigneeId", t.getAssigneeId());
        m.put("assigneeName", t.getAssigneeName());
        m.put("dueAt", t.getDueAt());
        m.put("startedAt", null);
        m.put("completedAt", null);
        m.put("createdAt", t.getCreatedAt());
        m.put("needsReview", false);
        m.put("reviewNote", null);
        m.put("note", t.getNote());
        m.put("resultSummary", null);
        return m;
    }
}
