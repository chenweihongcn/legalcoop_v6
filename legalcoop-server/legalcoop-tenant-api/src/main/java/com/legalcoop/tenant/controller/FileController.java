package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.files.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.FileService;
import com.legalcoop.tenant.service.PermissionService;
import com.legalcoop.tenant.service.QuotaService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/**
 * File API: presign-upload, complete, presign-download.
 * Permission: file.upload, file.download.
 */
@RestController
@RequestMapping("/api/tenant/files")
public class FileController {

    private final FileService fileService;
    private final PermissionService permissionService;
    private final QuotaService quotaService;

    public FileController(FileService fileService, PermissionService permissionService, QuotaService quotaService) {
        this.fileService = fileService;
        this.permissionService = permissionService;
        this.quotaService = quotaService;
    }

    @PostMapping("/presign-upload")
    public ResponseEntity<?> presignUpload(@Valid @RequestBody PresignUploadRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "file.upload");
        try {
            quotaService.checkStorageQuota(TenantContextHolder.getTenantId());
            PresignUploadResponse response = fileService.presignUpload(request);
            return ResponseEntity.ok(ApiResponse.ok(response, TenantContextHolder.getRequestId()));
        } catch (QuotaService.QuotaExceededException e) {
            return ResponseEntity.status(403).body(
                ApiResponse.error(e.getCode(), e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    @PostMapping("/complete")
    public ApiResponse<String> completeUpload(@Valid @RequestBody FileCompleteRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "file.upload");
        fileService.completeUpload(request);
        return ApiResponse.ok("completed", TenantContextHolder.getRequestId());
    }

    @GetMapping("/{fileId}/presign-download")
    public ApiResponse<PresignDownloadResponse> presignDownload(@PathVariable String fileId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "file.download");
        PresignDownloadResponse response = fileService.presignDownload(fileId);
        return ApiResponse.ok(response, TenantContextHolder.getRequestId());
    }
}
