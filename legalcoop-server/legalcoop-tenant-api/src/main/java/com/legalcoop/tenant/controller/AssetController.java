package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.PageDTO;
import com.legalcoop.common.dto.assets.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.AssetService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 财产分类体系 API 控制器 (Slice 2.1 修正版).
 *
 * 路由:
 *   字典树:           GET  /api/tenant/asset-dicts/tree
 *   字典子树:         GET  /api/tenant/asset-dicts/tree/{rootCode}
 *   财产列表:         GET  /api/tenant/assets
 *   财产详情:         GET  /api/tenant/assets/{assetId}
 *   新增财产:         POST /api/tenant/assets
 *   编辑财产:         PUT  /api/tenant/assets/{assetId}
 *   删除财产:         DELETE /api/tenant/assets/{assetId}
 *   分类调整:         POST /api/tenant/assets/{assetId}/reclassify
 *   审计日志:         GET  /api/tenant/assets/{assetId}/audit-logs
 *   财产统计:         GET  /api/tenant/assets/stats
 */
@RestController
@RequestMapping("/api/tenant")
public class AssetController {

    private final AssetService assetService;
    private final PermissionService permissionService;

    public AssetController(AssetService assetService, PermissionService permissionService) {
        this.assetService = assetService;
        this.permissionService = permissionService;
    }

    // ========== 字典树 ==========

    @GetMapping("/asset-dicts/tree")
    public ApiResponse<List<AssetDictNodeDTO>> getDictTree() {
        List<AssetDictNodeDTO> tree = assetService.getDictTree();
        return ApiResponse.ok(tree, TenantContextHolder.getRequestId());
    }

    @GetMapping("/asset-dicts/tree/{rootCode}")
    public ApiResponse<List<AssetDictNodeDTO>> getDictSubTree(@PathVariable String rootCode) {
        List<AssetDictNodeDTO> tree = assetService.getDictSubTree(rootCode);
        return ApiResponse.ok(tree, TenantContextHolder.getRequestId());
    }

    // ========== 财产列表 ==========

    @GetMapping("/assets")
    public ApiResponse<PageDTO<AssetListItemDTO>> listAssets(
            @RequestParam(name = "pageNo", defaultValue = "1") int pageNo,
            @RequestParam(name = "pageSize", defaultValue = "20") int pageSize,
            @RequestParam(name = "level1Code", required = false) String level1Code,
            @RequestParam(name = "level2Code", required = false) String level2Code,
            @RequestParam(name = "level3Code", required = false) String level3Code,
            @RequestParam(name = "controlStatus", required = false) String controlStatus,
            @RequestParam(name = "clueReliability", required = false) String clueReliability,
            @RequestParam(name = "liquidityLevel", required = false) String liquidityLevel,
            @RequestParam(name = "disposalPriority", required = false) String disposalPriority,
            @RequestParam(name = "caseId", required = false) String caseId,
            @RequestParam(name = "subjectId", required = false) String subjectId,
            @RequestParam(name = "keyword", required = false) String keyword) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "asset.view");
        PageDTO<AssetListItemDTO> page = assetService.listAssets(
            pageNo, pageSize, level1Code, level2Code, level3Code,
            controlStatus, clueReliability, liquidityLevel, disposalPriority,
            caseId, subjectId, keyword
        );
        return ApiResponse.ok(page, TenantContextHolder.getRequestId());
    }

    // ========== 财产详情 ==========

    @GetMapping("/assets/{assetId}")
    public ResponseEntity<?> getAssetDetail(@PathVariable String assetId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "asset.view");
        try {
            AssetDetailDTO detail = assetService.getAssetDetail(assetId);
            return ResponseEntity.ok(ApiResponse.ok(detail, TenantContextHolder.getRequestId()));
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    // ========== 新增财产 ==========

    @PostMapping("/assets")
    public ResponseEntity<?> createAsset(@RequestBody AssetCreateReq req) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "asset.create");
        try {
            AssetDetailDTO result = assetService.createAsset(req);
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    // ========== 编辑财产 (禁止修改分类，分类调整走 /reclassify) ==========

    @PutMapping("/assets/{assetId}")
    public ResponseEntity<?> updateAsset(@PathVariable String assetId,
                                          @RequestBody AssetUpdateReq req) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "asset.update");
        try {
            AssetDetailDTO result = assetService.updateAsset(assetId, req);
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    // ========== 删除财产 ==========

    @DeleteMapping("/assets/{assetId}")
    public ResponseEntity<?> deleteAsset(@PathVariable String assetId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "asset.delete");
        try {
            assetService.deleteAsset(assetId);
            return ResponseEntity.ok(ApiResponse.ok("deleted", TenantContextHolder.getRequestId()));
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    // ========== 分类调整 (reason 强制必填) ==========

    @PostMapping("/assets/{assetId}/reclassify")
    public ResponseEntity<?> reclassifyAsset(@PathVariable String assetId,
                                              @RequestBody AssetReclassifyReq req) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "asset.update");
        try {
            AssetDetailDTO result = assetService.reclassifyAsset(assetId, req);
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    // ========== 审计日志 ==========

    @GetMapping("/assets/{assetId}/audit-logs")
    public ApiResponse<List<AssetAuditLogDTO>> getAuditLogs(@PathVariable String assetId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "asset.view");
        List<AssetAuditLogDTO> logs = assetService.getAuditLogs(assetId);
        return ApiResponse.ok(logs, TenantContextHolder.getRequestId());
    }

    // ========== 财产统计 ==========

    @GetMapping("/assets/stats")
    public ApiResponse<AssetStatsDTO> getStats(
            @RequestParam(name = "caseId", required = false) String caseId,
            @RequestParam(name = "subjectId", required = false) String subjectId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "asset.view");
        AssetStatsDTO stats = assetService.getStats(caseId, subjectId);
        return ApiResponse.ok(stats, TenantContextHolder.getRequestId());
    }
}
