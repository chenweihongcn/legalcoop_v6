package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.funds.delay.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.DelayInterestService;
import com.legalcoop.tenant.service.PermissionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tenant/cases/{caseId}/delay-interest")
public class DelayInterestController {

    private final DelayInterestService delayInterestService;
    private final PermissionService permissionService;

    public DelayInterestController(DelayInterestService delayInterestService, PermissionService permissionService) {
        this.delayInterestService = delayInterestService;
        this.permissionService = permissionService;
    }

    @PutMapping("/rule")
    public ApiResponse<DelayInterestRuleVO> upsertRule(@PathVariable String caseId, @Valid @RequestBody DelayInterestRuleUpsertRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.rule.edit");
        return ApiResponse.ok(delayInterestService.upsertRule(caseId, request), TenantContextHolder.getRequestId());
    }

    @PostMapping("/debts")
    public ApiResponse<DelayDebtVO> createDebt(@PathVariable String caseId, @Valid @RequestBody DelayDebtUpsertRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.debt.create");
        return ApiResponse.ok(delayInterestService.createDebt(caseId, request), TenantContextHolder.getRequestId());
    }

    @PutMapping("/debts/{debtId}")
    public ApiResponse<DelayDebtVO> updateDebt(@PathVariable String caseId, @PathVariable String debtId, @Valid @RequestBody DelayDebtUpsertRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.debt.edit");
        return ApiResponse.ok(delayInterestService.updateDebt(caseId, debtId, request), TenantContextHolder.getRequestId());
    }

    @PostMapping("/debts/{debtId}/due-nodes")
    public ApiResponse<DelayDueNodeVO> createDueNode(@PathVariable String caseId, @PathVariable String debtId, @Valid @RequestBody DelayDueNodeCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.debt.edit");
        return ApiResponse.ok(delayInterestService.createDueNode(caseId, debtId, request), TenantContextHolder.getRequestId());
    }

    @PostMapping("/recovery-events")
    public ApiResponse<DelayRecoveryEventVO> createRecoveryEvent(@PathVariable String caseId, @Valid @RequestBody DelayRecoveryEventCreateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.recovery.create");
        return ApiResponse.ok(delayInterestService.createRecoveryEvent(caseId, request), TenantContextHolder.getRequestId());
    }

    @PutMapping("/recovery-events/{eventId}")
    public ApiResponse<DelayRecoveryEventVO> updateRecoveryEvent(@PathVariable String caseId, @PathVariable String eventId, @Valid @RequestBody DelayRecoveryEventUpdateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.recovery.edit");
        return ApiResponse.ok(delayInterestService.updateRecoveryEvent(caseId, eventId, request), TenantContextHolder.getRequestId());
    }

    @DeleteMapping("/recovery-events/{eventId}")
    public ApiResponse<DelayCalcSummaryVO> deleteRecoveryEventAndRecalculate(@PathVariable String caseId, @PathVariable String eventId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.recovery.edit");
        return ApiResponse.ok(delayInterestService.deleteRecoveryEventAndRecalculate(caseId, eventId), TenantContextHolder.getRequestId());
    }

    @PostMapping("/calc/recalculate")
    public ApiResponse<DelayCalcSummaryVO> recalculate(@PathVariable String caseId, @Valid @RequestBody DelayRecalculateRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.calculate");
        return ApiResponse.ok(delayInterestService.recalculate(caseId, request), TenantContextHolder.getRequestId());
    }

    @PostMapping("/calc/trial")
    public ApiResponse<DelayCalcSummaryVO> trial(@PathVariable String caseId, @Valid @RequestBody DelayTrialRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.calculate");
        return ApiResponse.ok(delayInterestService.trialCalculate(caseId, request), TenantContextHolder.getRequestId());
    }

    @GetMapping("/calc/summary")
    public ApiResponse<DelayCalcSummaryVO> getSummary(@PathVariable String caseId,
                                                      @RequestParam(required = false) String runId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.view");
        return ApiResponse.ok(delayInterestService.getSummary(caseId, runId), TenantContextHolder.getRequestId());
    }

    @GetMapping("/calc/details")
    public ApiResponse<List<DelayCalcDetailVO>> getDetails(@PathVariable String caseId,
                                                           @RequestParam String runId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.view");
        return ApiResponse.ok(delayInterestService.getDetails(caseId, runId), TenantContextHolder.getRequestId());
    }

    @PatchMapping("/calc/{runId}/lock")
    public ApiResponse<DelayCalcSummaryVO> lockOrUnlock(@PathVariable String caseId,
                                                         @PathVariable String runId,
                                                         @Valid @RequestBody DelayLockRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.lock");
        return ApiResponse.ok(delayInterestService.lockOrUnlock(caseId, runId, request), TenantContextHolder.getRequestId());
    }

    @GetMapping("/calc/{runId}/export")
    public ApiResponse<DelayExportVO> export(@PathVariable String caseId, @PathVariable String runId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "fund.interest.delay.export");
        return ApiResponse.ok(delayInterestService.exportExplanation(caseId, runId), TenantContextHolder.getRequestId());
    }

    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ApiResponse<String> handleValidation(IllegalStateException ex) {
        return ApiResponse.error("BAD_REQUEST", ex.getMessage(), TenantContextHolder.getRequestId());
    }
}
