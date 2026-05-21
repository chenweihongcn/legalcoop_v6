package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.tasks.AlertDTO;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.AlertService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tenant/cases/{caseId}/alerts")
public class AlertController {

    private final AlertService alertService;
    private final PermissionService permissionService;

    public AlertController(AlertService alertService, PermissionService permissionService) {
        this.alertService = alertService;
        this.permissionService = permissionService;
    }

    @GetMapping
    public ApiResponse<List<AlertDTO>> listAlerts(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "alert.view");
        return ApiResponse.ok(alertService.computeAlerts(caseId), TenantContextHolder.getRequestId());
    }
}
