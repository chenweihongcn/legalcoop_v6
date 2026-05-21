package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.funds.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.FundService;
import com.legalcoop.tenant.service.PermissionService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/tenant/cases/{caseId}")
public class FundController {

    private final FundService fundService;
    private final PermissionService permissionService;

    public FundController(FundService fundService, PermissionService permissionService) {
        this.fundService = fundService;
        this.permissionService = permissionService;
    }

    @GetMapping("/funds/summary")
    public ApiResponse<FundSummaryDTO> getSummary(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.view");
        return ApiResponse.ok(fundService.getSummary(caseId), TenantContextHolder.getRequestId());
    }

    @GetMapping("/fund-transactions")
    public ApiResponse<List<FundTransactionDTO>> listTransactions(
            @PathVariable String caseId,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime to) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.view");
        return ApiResponse.ok(fundService.listTransactions(caseId, type, status, from, to), TenantContextHolder.getRequestId());
    }

    @PostMapping("/fund-transactions")
    public ApiResponse<FundTransactionDTO> createTransaction(
            @PathVariable String caseId,
            @Valid @RequestBody FundTransactionCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.transaction.create");
        return ApiResponse.ok(fundService.createTransaction(caseId, request), TenantContextHolder.getRequestId());
    }

    @GetMapping("/fund-allocations")
    public ApiResponse<List<FundAllocationDTO>> listAllocations(@PathVariable String caseId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.view");
        return ApiResponse.ok(fundService.listAllocations(caseId), TenantContextHolder.getRequestId());
    }

    @PostMapping("/fund-allocations")
    public ApiResponse<FundAllocationDTO> createAllocation(
            @PathVariable String caseId,
            @Valid @RequestBody FundAllocationCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.allocation.create");
        return ApiResponse.ok(fundService.createAllocation(caseId, request), TenantContextHolder.getRequestId());
    }

    /** Handle business validation errors as 400 */
    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ApiResponse<String> handleValidation(IllegalStateException ex) {
        return ApiResponse.error("BAD_REQUEST", ex.getMessage(), TenantContextHolder.getRequestId());
    }
}
