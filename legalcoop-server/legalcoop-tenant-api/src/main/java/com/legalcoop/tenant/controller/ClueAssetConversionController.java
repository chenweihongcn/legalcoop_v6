package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.cases.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.ClueAssetConversionService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tenant/cases/{caseId}")
public class ClueAssetConversionController {

    private final ClueAssetConversionService conversionService;
    private final PermissionService permissionService;

    public ClueAssetConversionController(ClueAssetConversionService conversionService,
                                         PermissionService permissionService) {
        this.conversionService = conversionService;
        this.permissionService = permissionService;
    }

    @PostMapping("/clues/convert")
    public ResponseEntity<?> convertClues(@PathVariable String caseId,
                                          @RequestBody ClueConvertRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "clue.update");
        try {
            ClueConvertResultDTO result = conversionService.convert(caseId, request);
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    @PostMapping("/assets/{assetId}/link-clues")
    public ResponseEntity<?> linkCluesToAsset(@PathVariable String caseId,
                                              @PathVariable String assetId,
                                              @RequestBody AssetLinkCluesRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "asset.update");
        try {
            ClueConvertResultDTO result = conversionService.linkCluesToAsset(caseId, assetId, request);
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    @GetMapping("/clues/{clueId}/linked-assets")
    public ApiResponse<List<ClueAssetLinkDTO>> listLinkedAssets(@PathVariable String caseId,
                                                                 @PathVariable String clueId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "clue.view");
        List<ClueAssetLinkDTO> links = conversionService.listLinkedAssets(caseId, clueId);
        return ApiResponse.ok(links, TenantContextHolder.getRequestId());
    }

    @GetMapping("/assets/{assetId}/linked-clues")
    public ApiResponse<List<ClueAssetLinkDTO>> listLinkedClues(@PathVariable String caseId,
                                                                @PathVariable String assetId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "asset.view");
        List<ClueAssetLinkDTO> links = conversionService.listLinkedClues(caseId, assetId);
        return ApiResponse.ok(links, TenantContextHolder.getRequestId());
    }
}
