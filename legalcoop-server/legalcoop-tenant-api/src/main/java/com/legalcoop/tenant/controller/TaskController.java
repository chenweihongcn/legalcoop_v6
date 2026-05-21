package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.tasks.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.PermissionService;
import com.legalcoop.tenant.service.TaskService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/tenant/cases/{caseId}/tasks")
public class TaskController {

    private final TaskService taskService;
    private final PermissionService permissionService;

    public TaskController(TaskService taskService, PermissionService permissionService) {
        this.taskService = taskService;
        this.permissionService = permissionService;
    }

    @GetMapping
    public ApiResponse<List<TaskListItemDTO>> listTasks(
            @PathVariable String caseId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String assigneeId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime dueBefore) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.view");
        return ApiResponse.ok(taskService.listTasks(caseId, status, assigneeId, dueBefore), TenantContextHolder.getRequestId());
    }

    @PostMapping
    public ApiResponse<TaskListItemDTO> createTask(
            @PathVariable String caseId,
            @Valid @RequestBody TaskCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.create");
        return ApiResponse.ok(taskService.createTask(caseId, request), TenantContextHolder.getRequestId());
    }

    @PatchMapping("/{taskId}")
    public ApiResponse<TaskListItemDTO> updateTask(
            @PathVariable String caseId,
            @PathVariable String taskId,
            @Valid @RequestBody TaskUpdateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.update");
        return ApiResponse.ok(taskService.updateTask(caseId, taskId, request), TenantContextHolder.getRequestId());
    }
}
