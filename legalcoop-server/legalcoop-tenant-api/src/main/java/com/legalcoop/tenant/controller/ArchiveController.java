package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.archive.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.ArchiveService;
import com.legalcoop.tenant.service.ArchiveSnapshotService;
import com.legalcoop.tenant.service.PermissionService;
import com.legalcoop.tenant.service.RetrospectiveService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/tenant/cases/{caseId}")
public class ArchiveController {

    private final ArchiveService archiveService;
    private final ArchiveSnapshotService snapshotService;
    private final RetrospectiveService retroService;
    private final PermissionService permissionService;

    public ArchiveController(ArchiveService archiveService, ArchiveSnapshotService snapshotService,
                             RetrospectiveService retroService, PermissionService permissionService) {
        this.archiveService = archiveService;
        this.snapshotService = snapshotService;
        this.retroService = retroService;
        this.permissionService = permissionService;
    }

    @GetMapping("/archive-readiness")
    public ApiResponse<ArchiveReadinessDTO> getReadiness(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "archive.view");
        return ApiResponse.ok(archiveService.getReadiness(caseId), TenantContextHolder.getRequestId());
    }

    @PostMapping("/archive/finalize")
    public ApiResponse<ArchiveReadinessDTO> finalize(@PathVariable String caseId,
            @Valid @RequestBody ArchiveFinalizeRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "archive.finalize");
        return ApiResponse.ok(archiveService.finalize(caseId, request), TenantContextHolder.getRequestId());
    }

    @GetMapping("/retrospective")
    public ApiResponse<RetrospectiveDTO> getRetrospective(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "retrospective.view");
        return ApiResponse.ok(retroService.getRetrospective(caseId), TenantContextHolder.getRequestId());
    }

    @PostMapping("/retrospective")
    public ApiResponse<RetrospectiveDTO> saveRetrospective(@PathVariable String caseId,
            @Valid @RequestBody RetrospectiveRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "retrospective.edit");
        return ApiResponse.ok(retroService.saveRetrospective(caseId, request), TenantContextHolder.getRequestId());
    }

    // ═══ Archive Snapshots (文档归档) ═══

    @GetMapping("/archive-snapshots")
    public ApiResponse<ArchiveSnapshotListDTO> listSnapshots(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "archive.view");
        return ApiResponse.ok(snapshotService.listSnapshots(caseId), TenantContextHolder.getRequestId());
    }

    @PostMapping("/archive-snapshots")
    public ApiResponse<ArchiveSnapshotDTO> createSnapshot(@PathVariable String caseId,
            @Valid @RequestBody CreateArchiveSnapshotRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "archive.finalize");
        return ApiResponse.ok(snapshotService.createSnapshot(caseId, request), TenantContextHolder.getRequestId());
    }

    @GetMapping("/archive-snapshots/{snapshotId}")
    public ApiResponse<ArchiveSnapshotDTO> getSnapshot(@PathVariable String caseId,
            @PathVariable String snapshotId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "archive.view");
        return ApiResponse.ok(snapshotService.getSnapshot(caseId, snapshotId), TenantContextHolder.getRequestId());
    }

    @PostMapping("/archive-snapshots/{snapshotId}/seal")
    public ApiResponse<ArchiveSnapshotDTO> sealSnapshot(@PathVariable String caseId,
            @PathVariable String snapshotId, @RequestBody(required = false) SealArchiveRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "archive.finalize");
        return ApiResponse.ok(snapshotService.sealSnapshot(caseId, snapshotId, request), TenantContextHolder.getRequestId());
    }

    @GetMapping("/archive-snapshots/{snapshotId}/verify")
    public ApiResponse<ArchiveIntegrityResult> verifyIntegrity(@PathVariable String caseId,
            @PathVariable String snapshotId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "archive.view");
        return ApiResponse.ok(snapshotService.verifyIntegrity(caseId, snapshotId), TenantContextHolder.getRequestId());
    }

    @GetMapping("/archive-suggestion")
    public ApiResponse<ArchiveSuggestionDTO> getSuggestion(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "archive.view");
        return ApiResponse.ok(snapshotService.getSuggestion(caseId), TenantContextHolder.getRequestId());
    }

    @GetMapping("/archive-statistics")
    public ApiResponse<Map<String, Object>> getStatistics(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "archive.view");
        return ApiResponse.ok(snapshotService.getStatistics(caseId), TenantContextHolder.getRequestId());
    }

    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ApiResponse<String> handleValidation(IllegalStateException ex) {
        return ApiResponse.error("BAD_REQUEST", ex.getMessage(), TenantContextHolder.getRequestId());
    }
}
