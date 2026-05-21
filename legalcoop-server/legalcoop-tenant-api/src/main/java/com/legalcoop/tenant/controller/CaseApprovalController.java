package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.ApprovalFlowService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/cases")
public class CaseApprovalController {

    private final ApprovalFlowService approvalFlowService;
    private final PermissionService permissionService;

    public CaseApprovalController(ApprovalFlowService approvalFlowService, PermissionService permissionService) {
        this.approvalFlowService = approvalFlowService;
        this.permissionService = permissionService;
    }

    @GetMapping("/{caseId}/approvals")
    public ApiResponse<List<Map<String, Object>>> listApprovals(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.view");
        return ApiResponse.ok(approvalFlowService.listCaseApprovals(caseId), TenantContextHolder.getRequestId());
    }
}
