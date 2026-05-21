package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.documents.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.DocumentService;
import com.legalcoop.tenant.service.PermissionService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tenant/cases/{caseId}/documents")
public class DocumentController {

    private final DocumentService documentService;
    private final PermissionService permissionService;

    public DocumentController(DocumentService documentService, PermissionService permissionService) {
        this.documentService = documentService;
        this.permissionService = permissionService;
    }

    @GetMapping
    public ApiResponse<List<DocumentListItemDTO>> listDocuments(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "document.view");
        return ApiResponse.ok(documentService.listDocuments(caseId), TenantContextHolder.getRequestId());
    }

    @PostMapping
    public ApiResponse<DocumentListItemDTO> createDocument(
            @PathVariable String caseId,
            @Valid @RequestBody DocumentCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "document.create");
        return ApiResponse.ok(documentService.createDocument(caseId, request), TenantContextHolder.getRequestId());
    }

    @GetMapping("/{documentId}")
    public ApiResponse<DocumentDetailDTO> getDocumentDetail(
            @PathVariable String caseId,
            @PathVariable String documentId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "document.view");
        return ApiResponse.ok(documentService.getDocumentDetail(caseId, documentId), TenantContextHolder.getRequestId());
    }

    @PatchMapping("/{documentId}/status")
    public ApiResponse<DocumentListItemDTO> updateStatus(
            @PathVariable String caseId,
            @PathVariable String documentId,
            @Valid @RequestBody DocumentStatusUpdateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "document.update");
        return ApiResponse.ok(documentService.updateStatus(caseId, documentId, request), TenantContextHolder.getRequestId());
    }
}
