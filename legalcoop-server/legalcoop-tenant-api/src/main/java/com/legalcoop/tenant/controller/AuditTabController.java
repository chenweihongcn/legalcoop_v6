package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.audit.AuditDetailDTO;
import com.legalcoop.common.dto.audit.AuditListItemDTO;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.AuditTabService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/tenant/cases/{caseId}/audit-events")
public class AuditTabController {

    private final AuditTabService auditTabService;
    private final PermissionService permissionService;

    public AuditTabController(AuditTabService auditTabService, PermissionService permissionService) {
        this.auditTabService = auditTabService;
        this.permissionService = permissionService;
    }

    @GetMapping
    public ApiResponse<List<AuditListItemDTO>> listAuditEvents(
            @PathVariable String caseId,
            @RequestParam(required = false) String actionCode,
            @RequestParam(required = false) String operatorId,
            @RequestParam(required = false) String resultCode,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime to,
            @RequestParam(defaultValue = "1") Integer page,
            @RequestParam(defaultValue = "20") Integer size) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "audit.view");
        return ApiResponse.ok(auditTabService.listAuditEvents(caseId, actionCode, operatorId, resultCode, from, to, page, size),
            TenantContextHolder.getRequestId());
    }

    @GetMapping("/{auditId}")
    public ApiResponse<AuditDetailDTO> getAuditDetail(
            @PathVariable String caseId,
            @PathVariable String auditId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "audit.view");
        return ApiResponse.ok(auditTabService.getAuditDetail(caseId, auditId), TenantContextHolder.getRequestId());
    }
}
