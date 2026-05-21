package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.ApprovalFlowService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/approvals")
public class ApprovalController {

    private final ApprovalFlowService approvalFlowService;
    private final PermissionService permissionService;

    public ApprovalController(ApprovalFlowService approvalFlowService, PermissionService permissionService) {
        this.approvalFlowService = approvalFlowService;
        this.permissionService = permissionService;
    }

    @PostMapping
    public ApiResponse<Map<String, Object>> createApproval(@RequestBody ApprovalCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.update");
        return ApiResponse.ok(
            approvalFlowService.createApproval(
                request.caseId(),
                request.taskId(),
                request.actionType(),
                request.title(),
                request.reason(),
                request.approverId(),
                request.approverName()
            ),
            TenantContextHolder.getRequestId()
        );
    }

    @PostMapping("/{approvalId}/approve")
    public ApiResponse<Map<String, Object>> approve(
        @PathVariable String approvalId,
        @RequestBody(required = false) ApprovalApproveRequest request
    ) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.update");
        String comment = request == null ? null : request.comment();
        return ApiResponse.ok(approvalFlowService.approve(approvalId, comment), TenantContextHolder.getRequestId());
    }

    @PostMapping("/{approvalId}/reject")
    public ApiResponse<Map<String, Object>> reject(
        @PathVariable String approvalId,
        @RequestBody ApprovalRejectRequest request
    ) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.update");
        return ApiResponse.ok(approvalFlowService.reject(approvalId, request.reason()), TenantContextHolder.getRequestId());
    }

    public record ApprovalCreateRequest(
        String caseId,
        String taskId,
        String actionType,
        String title,
        String reason,
        String approverId,
        String approverName
    ) {}

    public record ApprovalApproveRequest(String comment) {}

    public record ApprovalRejectRequest(String reason) {}
}
