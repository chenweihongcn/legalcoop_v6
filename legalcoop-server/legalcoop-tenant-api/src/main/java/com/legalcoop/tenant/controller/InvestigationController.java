package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.cases.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.InvestigationService;
import com.legalcoop.tenant.service.PermissionService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Investigation API: clue CRUD + track CRUD.
 * All endpoints enforce DB-backed permission checks per docs/13 §8.
 */
@RestController
@RequestMapping("/api/tenant/cases/{caseId}")
public class InvestigationController {

    private final InvestigationService investigationService;
    private final PermissionService permissionService;

    public InvestigationController(InvestigationService investigationService,
                                    PermissionService permissionService) {
        this.investigationService = investigationService;
        this.permissionService = permissionService;
    }

    @PostMapping("/clues")
    public ApiResponse<ClueListItemDTO> createClue(
            @PathVariable String caseId,
            @Valid @RequestBody ClueCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "clue.create");
        ClueListItemDTO created = investigationService.createClue(caseId, request);
        return ApiResponse.ok(created, TenantContextHolder.getRequestId());
    }

    @PatchMapping("/clues/{clueId}")
    public ApiResponse<ClueListItemDTO> updateClue(
            @PathVariable String caseId,
            @PathVariable String clueId,
            @RequestBody CluePatchRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "clue.update");
        ClueListItemDTO updated = investigationService.updateClue(caseId, clueId, request);
        return ApiResponse.ok(updated, TenantContextHolder.getRequestId());
    }

    @GetMapping("/tracks")
    public ApiResponse<List<TrackDTO>> listTracks(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "track.view");
        List<TrackDTO> tracks = investigationService.listTracks(caseId);
        return ApiResponse.ok(tracks, TenantContextHolder.getRequestId());
    }

    @PostMapping("/tracks")
    public ApiResponse<TrackDTO> createTrack(
            @PathVariable String caseId,
            @Valid @RequestBody TrackCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "track.create");
        TrackDTO created = investigationService.createTrack(caseId, request);
        return ApiResponse.ok(created, TenantContextHolder.getRequestId());
    }
}
