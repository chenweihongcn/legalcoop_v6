package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.files.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.EvidenceService;
import com.legalcoop.tenant.service.PermissionService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Evidence API: list, create, detail.
 * Permission: evidence.view, evidence.create.
 */
@RestController
@RequestMapping("/api/tenant/cases/{caseId}/evidences")
public class EvidenceController {

    private final EvidenceService evidenceService;
    private final PermissionService permissionService;

    public EvidenceController(EvidenceService evidenceService, PermissionService permissionService) {
        this.evidenceService = evidenceService;
        this.permissionService = permissionService;
    }

    @GetMapping
    public ApiResponse<List<EvidenceListItemDTO>> listEvidences(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "evidence.view");
        List<EvidenceListItemDTO> list = evidenceService.listEvidences(caseId);
        return ApiResponse.ok(list, TenantContextHolder.getRequestId());
    }

    @PostMapping
    public ApiResponse<EvidenceListItemDTO> createEvidence(
            @PathVariable String caseId,
            @Valid @RequestBody EvidenceCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "evidence.create");
        EvidenceListItemDTO created = evidenceService.createEvidence(caseId, request);
        return ApiResponse.ok(created, TenantContextHolder.getRequestId());
    }

    @GetMapping("/{evidenceId}")
    public ApiResponse<EvidenceDetailDTO> getEvidenceDetail(
            @PathVariable String caseId,
            @PathVariable String evidenceId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "evidence.view");
        EvidenceDetailDTO detail = evidenceService.getEvidenceDetail(caseId, evidenceId);
        return ApiResponse.ok(detail, TenantContextHolder.getRequestId());
    }
}
