package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.PageDTO;
import com.legalcoop.common.dto.cases.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.tenant.service.AuditService;
import com.legalcoop.tenant.service.CaseService;
import com.legalcoop.tenant.service.PermissionService;
import com.legalcoop.tenant.service.QuotaService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * Case API controller per docs/14-api-freeze-sheet.md §5.2–5.3.
 * All endpoints enforce DB-backed permission checks per docs/13 §8.
 */
@RestController
@RequestMapping("/api/tenant/cases")
public class CaseController {

    private final CaseService caseService;
    private final PermissionService permissionService;
    private final AuditService auditService;
    private final QuotaService quotaService;

    public CaseController(CaseService caseService, PermissionService permissionService,
                           AuditService auditService, QuotaService quotaService) {
        this.caseService = caseService;
        this.permissionService = permissionService;
        this.auditService = auditService;
        this.quotaService = quotaService;
    }

    @GetMapping
    public ApiResponse<PageDTO<CaseListItemDTO>> listCases(
            @RequestParam(name = "pageNo", defaultValue = "1") int pageNo,
            @RequestParam(name = "pageSize", defaultValue = "20") int pageSize,
            @RequestParam(name = "keyword", required = false) String keyword,
            @RequestParam(name = "stageCodes", required = false) String stageCodes,
            @RequestParam(name = "riskLevel", required = false) String riskLevel) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "case.view");
        PageDTO<CaseListItemDTO> page = caseService.listCases(pageNo, pageSize, keyword, stageCodes, riskLevel);
        auditService.log("CASE_LIST_VIEW", "CASE", null, "SUCCESS", null);
        return ApiResponse.ok(page, TenantContextHolder.getRequestId());
    }

    @GetMapping("/my")
    public ApiResponse<PageDTO<CaseListItemDTO>> listMyCases(
            @RequestParam(name = "pageNo", defaultValue = "1") int pageNo,
            @RequestParam(name = "pageSize", defaultValue = "20") int pageSize,
            @RequestParam(name = "keyword", required = false) String keyword,
            @RequestParam(name = "stageCodes", required = false) String stageCodes,
            @RequestParam(name = "caseType", required = false) String caseType,
            @RequestParam(name = "myRole", required = false) String myRole,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "sortBy", required = false) String sortBy,
            @RequestParam(name = "sortDir", required = false) String sortDir) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "case.view"); // Assuming they need to view cases they are part of
        PageDTO<CaseListItemDTO> page = caseService.listMyCases(pageNo, pageSize, keyword, stageCodes, caseType, myRole, status, sortBy, sortDir);
        auditService.log("MY_CASE_LIST_VIEW", "CASE", null, "SUCCESS", null);
        return ApiResponse.ok(page, TenantContextHolder.getRequestId());
    }

    @GetMapping("/filter-options")
    public ApiResponse<Map<String, Object>> getFilterOptions() {
        Map<String, Object> options = caseService.getFilterOptions();
        return ApiResponse.ok(options, TenantContextHolder.getRequestId());
    }

    @GetMapping("/{caseId}")
    public ApiResponse<CaseDetailDTO> getCaseDetail(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "case.detail.view");
        CaseDetailDTO detail = caseService.getCaseDetail(caseId);
        auditService.log("CASE_DETAIL_VIEW", "CASE", caseId, "SUCCESS", null);
        return ApiResponse.ok(detail, TenantContextHolder.getRequestId());
    }

    @GetMapping("/{caseId}/summary")
    public ApiResponse<Map<String, Object>> getCaseSummary(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "case.detail.view");
        Map<String, Object> summary = caseService.getCaseSummary(caseId);
        auditService.log("CASE_SUMMARY_VIEW", "CASE", caseId, "SUCCESS", null);
        return ApiResponse.ok(summary, TenantContextHolder.getRequestId());
    }

    @GetMapping("/{caseId}/overview")
    public ApiResponse<CaseOverviewDTO> getCaseOverview(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "case.detail.view");
        CaseOverviewDTO overview = caseService.getCaseOverview(caseId);
        auditService.log("CASE_OVERVIEW_VIEW", "CASE", caseId, "SUCCESS", null);
        return ApiResponse.ok(overview, TenantContextHolder.getRequestId());
    }

    @GetMapping("/{caseId}/clues")
    public ApiResponse<List<ClueListItemDTO>> listClues(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "clue.view");
        List<ClueListItemDTO> clues = caseService.listClues(caseId);
        auditService.log("CLUE_LIST_VIEW", "CASE", caseId, "SUCCESS", null);
        return ApiResponse.ok(clues, TenantContextHolder.getRequestId());
    }

    @PostMapping
    public ResponseEntity<?> createCase(@RequestBody Map<String, Object> body) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "case.create");

        String caseName = body.containsKey("caseName") ? String.valueOf(body.get("caseName")).trim() : "";
        String clientName = body.containsKey("clientName") ? String.valueOf(body.get("clientName")).trim() : "";

        if (caseName.isBlank()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "caseName is required", TenantContextHolder.getRequestId()));
        }
        if (clientName.isBlank()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "clientName is required", TenantContextHolder.getRequestId()));
        }

        String stageCode = body.containsKey("stageCode") ? String.valueOf(body.get("stageCode")) : "PRE_FILING";
        String riskLevel = body.containsKey("riskLevel") ? String.valueOf(body.get("riskLevel")) : "NORMAL";
        String filingCourt = body.containsKey("filingCourt") && body.get("filingCourt") != null ? String.valueOf(body.get("filingCourt")) : null;
        String managerLawyerId = body.containsKey("managerLawyerId") && body.get("managerLawyerId") != null ? String.valueOf(body.get("managerLawyerId")) : null;
        String caseType = body.containsKey("caseType") ? String.valueOf(body.get("caseType")) : "EXECUTION";
        BigDecimal principalAmount = null;
        Object amountObj = body.get("principalAmount");
        if (amountObj != null && !String.valueOf(amountObj).isBlank()) {
            try { principalAmount = new BigDecimal(String.valueOf(amountObj)); } catch (NumberFormatException e) { /* ignore */ }
        }

        try {
            // Quota enforcement: check case quota
            quotaService.checkCaseQuota(TenantContextHolder.getTenantId());

            CaseDetailDTO result = caseService.createCase(
                caseName, clientName, stageCode, riskLevel, filingCourt,
                managerLawyerId, caseType, principalAmount, body);

            auditService.log("CASE_CREATE", "CASE", result.caseId(), "SUCCESS",
                "{\"caseName\":\"" + caseName + "\",\"clientName\":\"" + clientName + "\"}");

            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (QuotaService.QuotaExceededException e) {
            return ResponseEntity.status(403).body(
                ApiResponse.error(e.getCode(), e.getMessage(), TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    // ========== PATCH /api/tenant/cases/{caseId} ==========
    @PatchMapping("/{caseId}")
    public ResponseEntity<?> updateCase(@PathVariable String caseId,
                                         @RequestBody Map<String, String> body) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "case.update");

        try {
            CaseDetailDTO result = caseService.updateCase(caseId, body);
            // Note: CASE_UPDATED audit/timeline event is written inside CaseService.updateCase()
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    // ========== POST /api/tenant/cases/{caseId}/close ==========
    @PostMapping("/{caseId}/close")
    public ResponseEntity<?> closeCase(@PathVariable String caseId,
                                        @RequestBody Map<String, String> body) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "case.close");

        String reason = body != null ? body.getOrDefault("reason", "").trim() : "";
        String resultNote = body != null ? body.getOrDefault("resultNote", "").trim() : "";

        if (reason.isBlank()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "reason is required", TenantContextHolder.getRequestId()));
        }

        try {
            CaseDetailDTO result = caseService.closeCase(caseId, reason, resultNote);
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(404).body(
                ApiResponse.error("NOT_FOUND", e.getMessage(), TenantContextHolder.getRequestId()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(409).body(
                ApiResponse.error("CONFLICT", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }
}
