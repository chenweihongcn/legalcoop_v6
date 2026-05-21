package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.dto.tasks.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.CaseEntity;
import com.legalcoop.persistence.entity.CaseTaskEntity;
import com.legalcoop.persistence.mapper.CaseMapper;
import com.legalcoop.persistence.mapper.CaseTaskMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class TaskService {

    private static final Set<String> VALID_STATUSES = Set.of(
        "PENDING", "ASSIGNED", "WORKING", "IN_PROGRESS", "SUBMITTED", "REVIEW", "DONE", "REJECTED", "CANCELLED"
    );

    private final CaseTaskMapper taskMapper;
    private final CaseMapper caseMapper;
    private final AuditService auditService;

    public TaskService(CaseTaskMapper taskMapper, CaseMapper caseMapper, AuditService auditService) {
        this.taskMapper = taskMapper;
        this.caseMapper = caseMapper;
        this.auditService = auditService;
    }

    private CaseEntity requireCase(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null || !c.getTenantId().equals(tenantId)) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
        return c;
    }

    @Transactional(readOnly = true)
    public List<TaskListItemDTO> listTasks(String caseId, String status, String assigneeId, OffsetDateTime dueBefore) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        LambdaQueryWrapper<CaseTaskEntity> w = new LambdaQueryWrapper<CaseTaskEntity>()
            .eq(CaseTaskEntity::getTenantId, tenantId)
            .eq(CaseTaskEntity::getCaseId, caseId)
            .orderByAsc(CaseTaskEntity::getDueAt);

        if (status != null && !status.isBlank()) w.eq(CaseTaskEntity::getStatus, status);
        if (assigneeId != null && !assigneeId.isBlank()) w.eq(CaseTaskEntity::getAssigneeId, assigneeId);
        if (dueBefore != null) w.le(CaseTaskEntity::getDueAt, dueBefore);

        return taskMapper.selectList(w).stream().map(this::toDTO).toList();
    }

    @Transactional
    public TaskListItemDTO createTask(String caseId, TaskCreateRequest req) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        String taskId = "TASK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        CaseTaskEntity e = new CaseTaskEntity();
        e.setId(taskId);
        e.setTenantId(tenantId);
        e.setCaseId(caseId);
        e.setTitle(req.title());
        e.setTaskType(req.taskType());
        e.setStatus("PENDING");
        e.setPriority(req.priority() != null ? req.priority() : "NORMAL");
        e.setAssigneeId(req.assigneeId());
        e.setAssigneeName(req.assigneeId()); // simplified
        e.setDueAt(req.dueAt());
        e.setRelatedType(req.relatedType());
        e.setRelatedId(req.relatedId());
        e.setNote(req.note());
        e.setCreatedBy(userId);
        e.setCreatedAt(OffsetDateTime.now());
        e.setUpdatedAt(OffsetDateTime.now());
        taskMapper.insert(e);

        auditService.log("TASK_CREATE", "TASK", taskId, "SUCCESS",
            String.format("{\"title\":\"%s\",\"type\":\"%s\",\"caseId\":\"%s\"}", req.title(), req.taskType(), caseId));

        return toDTO(e);
    }

    @Transactional
    public TaskListItemDTO updateTask(String caseId, String taskId, TaskUpdateRequest req) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        CaseTaskEntity e = taskMapper.selectById(taskId);
        if (e == null || !e.getTenantId().equals(tenantId) || !e.getCaseId().equals(caseId)) {
            throw new ResourceNotFoundException("Task not found: " + taskId);
        }

        if (req.status() != null) {
            if (!VALID_STATUSES.contains(req.status())) {
                throw new IllegalStateException("Invalid status: " + req.status());
            }
            e.setStatus(req.status());
        }
        if (req.assigneeId() != null) { e.setAssigneeId(req.assigneeId()); e.setAssigneeName(req.assigneeId()); }
        if (req.dueAt() != null) e.setDueAt(req.dueAt());
        if (req.note() != null) e.setNote(req.note());
        e.setUpdatedAt(OffsetDateTime.now());
        taskMapper.updateById(e);

        auditService.log("TASK_UPDATE", "TASK", taskId, "SUCCESS",
            String.format("{\"status\":\"%s\",\"caseId\":\"%s\"}", e.getStatus(), caseId));

        return toDTO(e);
    }

    private TaskListItemDTO toDTO(CaseTaskEntity e) {
        return new TaskListItemDTO(e.getId(), e.getCaseId(), e.getTitle(), e.getTaskType(),
            e.getStatus(), e.getPriority(), e.getAssigneeId(), e.getAssigneeName(),
            e.getDueAt(), e.getRelatedType(), e.getRelatedId(),
            e.getCreatedBy(), e.getCreatedAt(), e.getUpdatedAt());
    }
}
