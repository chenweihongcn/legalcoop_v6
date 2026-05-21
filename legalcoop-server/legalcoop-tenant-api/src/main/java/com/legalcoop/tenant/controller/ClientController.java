package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.ClientService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * Client API controller — read-only views for client_viewer role.
 * All endpoints filter data to the authenticated client's own cases.
 *
 * Visibility rules enforced by ClientService:
 * - Cases: client_user_id = current user
 * - Timeline: only CASE_CREATED, DOCUMENT_CREATE, DOCUMENT_STATUS_UPDATE, TRACK_CREATED
 * - Documents: only FINALIZED (no DRAFT)
 * - Never exposed: collaboration notes, court contacts, clue details, audit events, internal tasks
 */
@RestController
@RequestMapping("/api/client/cases")
public class ClientController {

    private final ClientService clientService;
    private final PermissionService permissionService;

    public ClientController(ClientService clientService, PermissionService permissionService) {
        this.clientService = clientService;
        this.permissionService = permissionService;
    }

    @GetMapping
    public ApiResponse<Map<String, Object>> listCases() {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "client.case.view");
        List<Map<String, Object>> items = clientService.listClientCases();
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", items.size());
        return ApiResponse.ok(result, TenantContextHolder.getRequestId());
    }

    @GetMapping("/{caseId}")
    public ResponseEntity<?> getCaseDetail(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "client.case.view");
        try {
            Map<String, Object> detail = clientService.getClientCaseDetail(caseId);
            return ResponseEntity.ok(ApiResponse.ok(detail, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    @GetMapping("/{caseId}/timeline")
    public ResponseEntity<?> getTimeline(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "client.timeline.view");
        try {
            List<Map<String, Object>> items = clientService.getClientTimeline(caseId);
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("items", items);
            result.put("total", items.size());
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    @GetMapping("/{caseId}/documents")
    public ResponseEntity<?> getDocuments(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "client.document.view");
        try {
            List<Map<String, Object>> items = clientService.getClientDocuments(caseId);
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("items", items);
            result.put("total", items.size());
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }
}
