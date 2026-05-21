package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.tasks.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.PermissionService;
import com.legalcoop.tenant.service.TaskCenterService;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;

import java.util.List;

@RestController
@RequestMapping("/api/tasks")
public class TaskCenterController {

    private final TaskCenterService taskCenterService;
    private final PermissionService permissionService;

    public TaskCenterController(TaskCenterService taskCenterService, PermissionService permissionService) {
        this.taskCenterService = taskCenterService;
        this.permissionService = permissionService;
    }

    @GetMapping("/my")
    public ApiResponse<List<TaskCenterItemDTO>> listMyTasks(
        @RequestParam(name = "status", required = false) String status,
        @RequestParam(name = "taskType", required = false) String taskType,
        @RequestParam(name = "bucket", required = false) String bucket,
        @RequestParam(name = "pageNo", defaultValue = "1") int pageNo,
        @RequestParam(name = "pageSize", defaultValue = "50") int pageSize
    ) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.view");
        return ApiResponse.ok(taskCenterService.listMyTasks(status, taskType, bucket, pageNo, pageSize), TenantContextHolder.getRequestId());
    }

    @GetMapping("/my/summary")
    public ApiResponse<TaskMySummaryDTO> mySummary() {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.view");
        return ApiResponse.ok(taskCenterService.getMySummary(), TenantContextHolder.getRequestId());
    }

    @PostMapping
    public ApiResponse<TaskCenterItemDTO> createTask(@RequestBody TaskCenterCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.create");
        return ApiResponse.ok(
            taskCenterService.createTask(
                request.caseId(),
                request.title(),
                request.taskType(),
                request.assigneeId(),
                request.priority(),
                request.dueAt(),
                request.note()
            ),
            TenantContextHolder.getRequestId()
        );
    }

    @PatchMapping("/{taskId}/status")
    public ApiResponse<TaskCenterItemDTO> updateStatus(
        @PathVariable String taskId,
        @RequestBody TaskStatusPatchRequest request
    ) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.update");
        return ApiResponse.ok(taskCenterService.updateStatus(taskId, request.status(), request.comment()), TenantContextHolder.getRequestId());
    }

    @PostMapping("/{taskId}/comment")
    public ApiResponse<TaskCommentItemDTO> createComment(
        @PathVariable String taskId,
        @RequestBody TaskCommentCreateRequest request
    ) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.update");
        return ApiResponse.ok(taskCenterService.addComment(taskId, request.content()), TenantContextHolder.getRequestId());
    }

    public record TaskCenterCreateRequest(
        String caseId,
        String title,
        String taskType,
        String assigneeId,
        String priority,
        OffsetDateTime dueAt,
        String note
    ) {}
}
