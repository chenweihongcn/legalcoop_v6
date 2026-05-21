package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.CollaborationService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/tenant/cases/{caseId}")
public class CollaborationController {

    private final CollaborationService collaborationService;

    public CollaborationController(CollaborationService collaborationService) {
        this.collaborationService = collaborationService;
    }

    @GetMapping("/collaboration-notes")
    public ApiResponse<List<Map<String, Object>>> listNotes(@PathVariable String caseId) {
        List<Map<String, Object>> notes = collaborationService.listNotes(caseId);
        return ApiResponse.ok(notes, TenantContextHolder.getRequestId());
    }

    @PostMapping("/collaboration-notes")
    public ResponseEntity<?> createNote(@PathVariable String caseId, @RequestBody Map<String, String> body) {
        try {
            Map<String, Object> result = collaborationService.createNote(
                caseId,
                body.getOrDefault("noteType", "").trim(),
                body.getOrDefault("content", "").trim(),
                body.get("nextAction"),
                body.get("nextActionDueAt"));
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    @GetMapping("/court-contacts")
    public ApiResponse<List<Map<String, Object>>> listCourtContacts(@PathVariable String caseId) {
        List<Map<String, Object>> contacts = collaborationService.listCourtContacts(caseId);
        return ApiResponse.ok(contacts, TenantContextHolder.getRequestId());
    }

    @PostMapping("/court-contacts")
    public ResponseEntity<?> createCourtContact(@PathVariable String caseId, @RequestBody Map<String, String> body) {
        try {
            Map<String, Object> result = collaborationService.createCourtContact(
                caseId,
                body.getOrDefault("courtName", "").trim(),
                body.getOrDefault("judgeName", "").trim(),
                body.getOrDefault("contactMethod", "").trim(),
                body.getOrDefault("summary", "").trim(),
                body.get("contactedAt"));
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }
}
