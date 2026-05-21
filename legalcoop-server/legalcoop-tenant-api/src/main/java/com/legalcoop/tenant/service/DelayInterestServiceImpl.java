package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.legalcoop.common.dto.funds.delay.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.*;
import com.legalcoop.persistence.mapper.*;
import com.legalcoop.tenant.service.converter.DelayInterestConverter;
import com.legalcoop.tenant.service.delay.DelayInterestCalculator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class DelayInterestServiceImpl implements DelayInterestService {

    private final InterestDelayRuleMapper ruleMapper;
    private final CaseEnforcementDebtMapper debtMapper;
    private final CaseDebtDueNodeMapper dueNodeMapper;
    private final CaseRecoveryEventMapper recoveryEventMapper;
    private final CaseRecoveryAllocationMapper recoveryAllocationMapper;
    private final CaseDelayInterestCalcRunMapper calcRunMapper;
    private final CaseDelayInterestCalcDetailMapper calcDetailMapper;
    private final CaseMapper caseMapper;
    private final AuditService auditService;
    private final DelayInterestCalculator calculator;

    public DelayInterestServiceImpl(
        InterestDelayRuleMapper ruleMapper,
        CaseEnforcementDebtMapper debtMapper,
        CaseDebtDueNodeMapper dueNodeMapper,
        CaseRecoveryEventMapper recoveryEventMapper,
        CaseRecoveryAllocationMapper recoveryAllocationMapper,
        CaseDelayInterestCalcRunMapper calcRunMapper,
        CaseDelayInterestCalcDetailMapper calcDetailMapper,
        CaseMapper caseMapper,
        AuditService auditService
    ) {
        this.ruleMapper = ruleMapper;
        this.debtMapper = debtMapper;
        this.dueNodeMapper = dueNodeMapper;
        this.recoveryEventMapper = recoveryEventMapper;
        this.recoveryAllocationMapper = recoveryAllocationMapper;
        this.calcRunMapper = calcRunMapper;
        this.calcDetailMapper = calcDetailMapper;
        this.caseMapper = caseMapper;
        this.auditService = auditService;
        this.calculator = new DelayInterestCalculator();
    }

    @Override
    @Transactional
    public DelayInterestRuleVO upsertRule(String caseId, DelayInterestRuleUpsertRequest request) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        InterestDelayRuleEntity existing = ruleMapper.selectOne(new LambdaQueryWrapper<InterestDelayRuleEntity>()
            .eq(InterestDelayRuleEntity::getTenantId, tenantId)
            .eq(InterestDelayRuleEntity::getCaseId, caseId)
            .last("LIMIT 1"));

        if (existing == null) {
            existing = new InterestDelayRuleEntity();
            existing.setId("DIR-" + shortId());
            existing.setTenantId(tenantId);
            existing.setCaseId(caseId);
            existing.setCreatedBy(userId);
            existing.setCreatedAt(OffsetDateTime.now());
            existing.setEnabled(true);
            existing.setExtraJson("{}");
            fillRule(existing, request, userId);
            ruleMapper.insert(existing);
        } else {
            fillRule(existing, request, userId);
            ruleMapper.updateById(existing);
        }

        auditService.log("DELAY_INTEREST_RULE_UPSERT", "CASE", caseId, "SUCCESS",
            "{\"ruleVersion\":\"" + request.ruleVersion() + "\"}");
        return DelayInterestConverter.toRuleVO(existing);
    }

    @Override
    @Transactional
    public DelayDebtVO createDebt(String caseId, DelayDebtUpsertRequest request) {
        requireCase(caseId);
        validateDebt(request);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        CaseEnforcementDebtEntity e = new CaseEnforcementDebtEntity();
        e.setId("DDT-" + shortId());
        e.setTenantId(tenantId);
        e.setCaseId(caseId);
        e.setCreatedBy(userId);
        e.setCreatedAt(OffsetDateTime.now());
        e.setEnabled(true);
        e.setExtraJson("{}");
        applyDebt(e, request, userId);
        debtMapper.insert(e);

        auditService.log("DELAY_DEBT_CREATE", "CASE", caseId, "SUCCESS",
            "{\"debtId\":\"" + e.getId() + "\"}");
        return DelayInterestConverter.toDebtVO(e);
    }

    @Override
    @Transactional
    public DelayDebtVO updateDebt(String caseId, String debtId, DelayDebtUpsertRequest request) {
        requireCase(caseId);
        validateDebt(request);
        CaseEnforcementDebtEntity e = requireDebt(caseId, debtId);
        applyDebt(e, request, TenantContextHolder.getUserId());
        debtMapper.updateById(e);

        auditService.log("DELAY_DEBT_UPDATE", "DEBT", debtId, "SUCCESS", null);
        return DelayInterestConverter.toDebtVO(e);
    }

    @Override
    @Transactional
    public DelayDueNodeVO createDueNode(String caseId, String debtId, DelayDueNodeCreateRequest request) {
        requireCase(caseId);
        requireDebt(caseId, debtId);

        CaseDebtDueNodeEntity e = new CaseDebtDueNodeEntity();
        e.setId("DDN-" + shortId());
        e.setTenantId(TenantContextHolder.getTenantId());
        e.setCaseId(caseId);
        e.setDebtId(debtId);
        e.setInstallmentNo(request.installmentNo());
        e.setDueDate(request.dueDate());
        e.setAmount(request.amount());
        e.setEnabled(true);
        e.setExtraJson("{}");
        e.setCreatedBy(TenantContextHolder.getUserId());
        e.setUpdatedBy(TenantContextHolder.getUserId());
        e.setCreatedAt(OffsetDateTime.now());
        e.setUpdatedAt(OffsetDateTime.now());
        dueNodeMapper.insert(e);

        auditService.log("DELAY_DUE_NODE_CREATE", "DEBT", debtId, "SUCCESS", null);
        return DelayInterestConverter.toDueNodeVO(e);
    }

    @Override
    @Transactional
    public DelayRecoveryEventVO createRecoveryEvent(String caseId, DelayRecoveryEventCreateRequest request) {
        requireCase(caseId);
        ensureRecoveryEventInput(request.eventDate(), request.amount());

        if (request.idempotencyKey() != null && !request.idempotencyKey().isBlank()) {
            QueryWrapper<CaseRecoveryEventEntity> query = new QueryWrapper<>();
            query.eq("tenant_id", TenantContextHolder.getTenantId())
                .eq("case_id", caseId)
                .eq("enabled", true)
                .apply("extra_json ->> 'idempotencyKey' = {0}", request.idempotencyKey())
                .last("LIMIT 1");
            CaseRecoveryEventEntity existing = recoveryEventMapper.selectOne(query);
            if (existing != null) {
                return DelayInterestConverter.toRecoveryEventVO(existing);
            }
        }

        CaseRecoveryEventEntity e = new CaseRecoveryEventEntity();
        e.setId("DRV-" + shortId());
        e.setTenantId(TenantContextHolder.getTenantId());
        e.setCaseId(caseId);
        e.setEventDate(request.eventDate());
        e.setSourceType(request.sourceType());
        e.setAmount(request.amount());
        e.setReferenceNo(request.referenceNo());
        e.setNote(request.note());
        e.setEnabled(true);
        e.setExtraJson(request.idempotencyKey() == null || request.idempotencyKey().isBlank()
            ? "{}"
            : "{\"idempotencyKey\":\"" + safeJson(request.idempotencyKey()) + "\"}");
        e.setCreatedBy(TenantContextHolder.getUserId());
        e.setUpdatedBy(TenantContextHolder.getUserId());
        e.setCreatedAt(OffsetDateTime.now());
        e.setUpdatedAt(OffsetDateTime.now());
        recoveryEventMapper.insert(e);

        DelayCalcSummaryVO recalculated = internalCalculate(caseId, request.eventDate(), false, true, "AUTO_RECOVERY_EVENT_CREATE");
        auditService.log("DELAY_RECOVERY_EVENT_CREATE", "RECOVERY_EVENT", e.getId(), "SUCCESS",
            "{\"runId\":\"" + recalculated.runId() + "\"}");
        return DelayInterestConverter.toRecoveryEventVO(e);
    }

    @Override
    @Transactional
    public DelayRecoveryEventVO updateRecoveryEvent(String caseId, String eventId, DelayRecoveryEventUpdateRequest request) {
        requireCase(caseId);
        ensureRecoveryEventInput(request.eventDate(), request.amount());

        CaseRecoveryEventEntity e = requireRecoveryEvent(caseId, eventId);
        e.setEventDate(request.eventDate());
        e.setSourceType(request.sourceType());
        e.setAmount(request.amount());
        e.setReferenceNo(request.referenceNo());
        e.setNote(request.note());
        e.setUpdatedBy(TenantContextHolder.getUserId());
        e.setUpdatedAt(OffsetDateTime.now());
        recoveryEventMapper.updateById(e);

        DelayCalcSummaryVO recalculated = internalCalculate(caseId, request.eventDate(), false, true, "AUTO_RECOVERY_EVENT_UPDATE");
        auditService.log("DELAY_RECOVERY_EVENT_UPDATE", "RECOVERY_EVENT", eventId, "SUCCESS",
            "{\"runId\":\"" + recalculated.runId() + "\"}");
        return DelayInterestConverter.toRecoveryEventVO(e);
    }

    @Override
    @Transactional
    public DelayCalcSummaryVO deleteRecoveryEventAndRecalculate(String caseId, String eventId) {
        requireCase(caseId);
        CaseRecoveryEventEntity e = requireRecoveryEvent(caseId, eventId);
        e.setEnabled(false);
        e.setUpdatedBy(TenantContextHolder.getUserId());
        e.setUpdatedAt(OffsetDateTime.now());
        recoveryEventMapper.updateById(e);

        DelayCalcSummaryVO summary = internalCalculate(caseId, LocalDate.now(), false, true, "AUTO_RECOVERY_EVENT_DELETE");
        auditService.log("DELAY_RECOVERY_EVENT_DELETE", "RECOVERY_EVENT", eventId, "SUCCESS",
            "{\"runId\":\"" + summary.runId() + "\"}");
        return summary;
    }

    @Override
    @Transactional
    public DelayCalcSummaryVO recalculate(String caseId, DelayRecalculateRequest request) {
        requireCase(caseId);
        DelayCalcSummaryVO summary = internalCalculate(caseId, request.asOfDate(), false, false, "MANUAL_RECALCULATE");
        auditService.log("DELAY_RECALCULATE", "CASE", caseId, "SUCCESS",
            "{\"runId\":\"" + summary.runId() + "\"}");
        return summary;
    }

    @Override
    @Transactional
    public DelayCalcSummaryVO trialCalculate(String caseId, DelayTrialRequest request) {
        requireCase(caseId);
        DelayCalcSummaryVO summary = internalCalculate(caseId, request.asOfDate(), true, false, "TRIAL_PREVIEW");
        auditService.log("DELAY_TRIAL_CALCULATE", "CASE", caseId, "SUCCESS",
            "{\"runId\":\"" + summary.runId() + "\"}");
        return summary;
    }

    @Override
    @Transactional(readOnly = true)
    public DelayCalcSummaryVO getSummary(String caseId, String runId) {
        requireCase(caseId);
        CaseDelayInterestCalcRunEntity run = runId == null || runId.isBlank()
            ? latestRun(caseId)
            : requireRun(caseId, runId);

        String ruleVersion = extractRuleVersion(run.getSnapshotJson());
        return DelayInterestConverter.toSummaryVO(run, ruleVersion);
    }

    @Override
    @Transactional(readOnly = true)
    public List<DelayCalcDetailVO> getDetails(String caseId, String runId) {
        requireCase(caseId);
        CaseDelayInterestCalcRunEntity run = requireRun(caseId, runId);
        return calcDetailMapper.selectList(new LambdaQueryWrapper<CaseDelayInterestCalcDetailEntity>()
                .eq(CaseDelayInterestCalcDetailEntity::getTenantId, TenantContextHolder.getTenantId())
                .eq(CaseDelayInterestCalcDetailEntity::getCaseId, caseId)
                .eq(CaseDelayInterestCalcDetailEntity::getRunId, run.getId())
                .orderByAsc(CaseDelayInterestCalcDetailEntity::getSortOrder))
            .stream().map(DelayInterestConverter::toDetailVO).toList();
    }

    @Override
    @Transactional
    public DelayCalcSummaryVO lockOrUnlock(String caseId, String runId, DelayLockRequest request) {
        requireCase(caseId);
        CaseDelayInterestCalcRunEntity run = requireRun(caseId, runId);
        if (request.locked()) {
            run.setStatus("LOCKED");
            run.setLockedBy(TenantContextHolder.getUserId());
            run.setLockedAt(OffsetDateTime.now());
        } else {
            run.setStatus("CALCULATED");
            run.setLockedBy(null);
            run.setLockedAt(null);
        }
        run.setUpdatedAt(OffsetDateTime.now());
        calcRunMapper.updateById(run);

        auditService.log(request.locked() ? "DELAY_RUN_LOCK" : "DELAY_RUN_UNLOCK",
            "DELAY_RUN", runId, "SUCCESS", null);
        return DelayInterestConverter.toSummaryVO(run, extractRuleVersion(run.getSnapshotJson()));
    }

    @Override
    @Transactional(readOnly = true)
    public DelayExportVO exportExplanation(String caseId, String runId) {
        requireCase(caseId);
        CaseDelayInterestCalcRunEntity run = requireRun(caseId, runId);
        DelayCalcSummaryVO summary = DelayInterestConverter.toSummaryVO(run, extractRuleVersion(run.getSnapshotJson()));
        List<DelayCalcDetailVO> details = getDetails(caseId, runId);
        return new DelayExportVO(summary, run.getExplanationText(), details);
    }

    private DelayCalcSummaryVO internalCalculate(String caseId, LocalDate asOfDate, boolean trial, boolean auto, String reason) {
        if (asOfDate == null) throw new IllegalStateException("asOfDate is required");

        InterestDelayRuleEntity rule = loadOrDefaultRule(caseId);
        if (auto && Boolean.TRUE.equals(rule.getLockAfterConfirm()) && latestLocked(caseId)) {
            throw new IllegalStateException("Latest calculation is locked; auto recalculation is disabled");
        }

        List<CaseEnforcementDebtEntity> debts = debtMapper.selectList(new LambdaQueryWrapper<CaseEnforcementDebtEntity>()
            .eq(CaseEnforcementDebtEntity::getTenantId, TenantContextHolder.getTenantId())
            .eq(CaseEnforcementDebtEntity::getCaseId, caseId)
            .eq(CaseEnforcementDebtEntity::getEnabled, true)
            .orderByAsc(CaseEnforcementDebtEntity::getSortOrder));

        if (debts.isEmpty()) {
            throw new IllegalStateException("No debt data found for calculation");
        }

        List<CaseDebtDueNodeEntity> dueNodes = dueNodeMapper.selectList(new LambdaQueryWrapper<CaseDebtDueNodeEntity>()
            .eq(CaseDebtDueNodeEntity::getTenantId, TenantContextHolder.getTenantId())
            .eq(CaseDebtDueNodeEntity::getCaseId, caseId)
            .eq(CaseDebtDueNodeEntity::getEnabled, true));

        List<CaseRecoveryEventEntity> recoveryEvents = recoveryEventMapper.selectList(new LambdaQueryWrapper<CaseRecoveryEventEntity>()
            .eq(CaseRecoveryEventEntity::getTenantId, TenantContextHolder.getTenantId())
            .eq(CaseRecoveryEventEntity::getCaseId, caseId)
            .eq(CaseRecoveryEventEntity::getEnabled, true));

        DelayInterestCalculator.CalculationResult result = calculator.calculate(
            debts,
            dueNodes,
            recoveryEvents,
            rule,
            asOfDate,
            TenantContextHolder.getTenantId(),
            caseId,
            TenantContextHolder.getUserId()
        );

        if (!trial) {
            recoveryAllocationMapper.delete(new LambdaQueryWrapper<CaseRecoveryAllocationEntity>()
                .eq(CaseRecoveryAllocationEntity::getTenantId, TenantContextHolder.getTenantId())
                .eq(CaseRecoveryAllocationEntity::getCaseId, caseId));
            for (CaseRecoveryAllocationEntity alloc : result.allocations()) {
                alloc.setCreatedAt(OffsetDateTime.now());
                recoveryAllocationMapper.insert(alloc);
            }
        }

        CaseDelayInterestCalcRunEntity run = new CaseDelayInterestCalcRunEntity();
        run.setId("DRUN-" + shortId());
        run.setTenantId(TenantContextHolder.getTenantId());
        run.setCaseId(caseId);
        run.setRuleId(rule.getId());
        run.setAsOfDate(asOfDate);
        run.setIsTrial(trial);
        run.setStatus(trial ? "PREVIEW" : "CALCULATED");
        run.setPrincipalTotal(result.principalTotal());
        run.setGeneralInterestTotal(result.generalInterestTotal());
        run.setDoubledInterestTotal(result.doubledInterestTotal());
        run.setTotalPayable(result.totalPayable());
        run.setTotalPaid(result.totalPaid());
        run.setOutstandingTotal(result.outstandingTotal());
        run.setLineCount(result.lines().size());
        run.setExplanationText(result.explanationText());
        run.setSnapshotJson("{\"reason\":\"" + reason + "\",\"ruleVersion\":\"" + safeJson(rule.getRuleVersion()) + "\"}");
        run.setCreatedBy(TenantContextHolder.getUserId());
        run.setCreatedAt(OffsetDateTime.now());
        run.setUpdatedAt(OffsetDateTime.now());
        calcRunMapper.insert(run);

        for (DelayInterestCalculator.LineResult line : result.lines()) {
            CaseDelayInterestCalcDetailEntity d = new CaseDelayInterestCalcDetailEntity();
            d.setId("DLN-" + shortId());
            d.setTenantId(TenantContextHolder.getTenantId());
            d.setCaseId(caseId);
            d.setRunId(run.getId());
            d.setDebtId(line.debtId());
            d.setPeriodStart(line.periodStart());
            d.setPeriodEnd(line.periodEnd());
            d.setDays(line.days());
            d.setUnpaidBase(line.unpaidBase());
            d.setDailyRate(line.dailyRate());
            d.setDoubledInterestAmount(line.doubledInterestAmount());
            d.setGeneralInterestAmount(line.generalInterestAmount());
            d.setTriggerEventType(line.triggerEventType());
            d.setTriggerEventId(line.triggerEventId());
            d.setExplanation(line.explanation());
            d.setSortOrder(line.sortOrder());
            d.setCreatedAt(OffsetDateTime.now());
            calcDetailMapper.insert(d);
        }

        return DelayInterestConverter.toSummaryVO(run, rule.getRuleVersion());
    }

    private void requireCase(String caseId) {
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null || !TenantContextHolder.getTenantId().equals(c.getTenantId())) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
    }

    private CaseEnforcementDebtEntity requireDebt(String caseId, String debtId) {
        CaseEnforcementDebtEntity e = debtMapper.selectById(debtId);
        if (e == null || !e.getCaseId().equals(caseId) || !e.getTenantId().equals(TenantContextHolder.getTenantId())) {
            throw new ResourceNotFoundException("Debt not found: " + debtId);
        }
        return e;
    }

    private CaseRecoveryEventEntity requireRecoveryEvent(String caseId, String eventId) {
        CaseRecoveryEventEntity e = recoveryEventMapper.selectById(eventId);
        if (e == null || !e.getCaseId().equals(caseId) || !e.getTenantId().equals(TenantContextHolder.getTenantId())) {
            throw new ResourceNotFoundException("Recovery event not found: " + eventId);
        }
        return e;
    }

    private CaseDelayInterestCalcRunEntity requireRun(String caseId, String runId) {
        CaseDelayInterestCalcRunEntity run = calcRunMapper.selectById(runId);
        if (run == null || !run.getCaseId().equals(caseId) || !run.getTenantId().equals(TenantContextHolder.getTenantId())) {
            throw new ResourceNotFoundException("Calc run not found: " + runId);
        }
        return run;
    }

    private CaseDelayInterestCalcRunEntity latestRun(String caseId) {
        CaseDelayInterestCalcRunEntity run = calcRunMapper.selectOne(new LambdaQueryWrapper<CaseDelayInterestCalcRunEntity>()
            .eq(CaseDelayInterestCalcRunEntity::getTenantId, TenantContextHolder.getTenantId())
            .eq(CaseDelayInterestCalcRunEntity::getCaseId, caseId)
            .orderByDesc(CaseDelayInterestCalcRunEntity::getCreatedAt)
            .last("LIMIT 1"));
        if (run == null) throw new ResourceNotFoundException("No delay calculation run found");
        return run;
    }

    private InterestDelayRuleEntity loadOrDefaultRule(String caseId) {
        InterestDelayRuleEntity rule = ruleMapper.selectOne(new LambdaQueryWrapper<InterestDelayRuleEntity>()
            .eq(InterestDelayRuleEntity::getTenantId, TenantContextHolder.getTenantId())
            .eq(InterestDelayRuleEntity::getCaseId, caseId)
            .eq(InterestDelayRuleEntity::getEnabled, true)
            .last("LIMIT 1"));

        if (rule != null) return rule;

        InterestDelayRuleEntity defaultRule = new InterestDelayRuleEntity();
        defaultRule.setId("DIR-" + shortId());
        defaultRule.setTenantId(TenantContextHolder.getTenantId());
        defaultRule.setCaseId(caseId);
        defaultRule.setRuleVersion("CN_EXEC_DELAY_V1");
        defaultRule.setDailyRate(new BigDecimal("0.000175"));
        defaultRule.setPaymentAllocationMode("FIFO");
        defaultRule.setCalcRoundingMode("HALF_UP_2");
        defaultRule.setLockAfterConfirm(false);
        defaultRule.setEnabled(true);
        defaultRule.setExtraJson("{}");
        defaultRule.setCreatedBy(TenantContextHolder.getUserId());
        defaultRule.setUpdatedBy(TenantContextHolder.getUserId());
        defaultRule.setCreatedAt(OffsetDateTime.now());
        defaultRule.setUpdatedAt(OffsetDateTime.now());
        ruleMapper.insert(defaultRule);
        return defaultRule;
    }

    private boolean latestLocked(String caseId) {
        CaseDelayInterestCalcRunEntity run = calcRunMapper.selectOne(new LambdaQueryWrapper<CaseDelayInterestCalcRunEntity>()
            .eq(CaseDelayInterestCalcRunEntity::getTenantId, TenantContextHolder.getTenantId())
            .eq(CaseDelayInterestCalcRunEntity::getCaseId, caseId)
            .orderByDesc(CaseDelayInterestCalcRunEntity::getCreatedAt)
            .last("LIMIT 1"));
        return run != null && "LOCKED".equals(run.getStatus());
    }

    private void fillRule(InterestDelayRuleEntity target, DelayInterestRuleUpsertRequest request, String userId) {
        target.setRuleVersion(request.ruleVersion());
        target.setDailyRate(request.dailyRate());
        target.setPaymentAllocationMode(request.paymentAllocationMode());
        target.setCalcRoundingMode(request.calcRoundingMode());
        target.setLockAfterConfirm(request.lockAfterConfirm());
        target.setUpdatedBy(userId);
        target.setUpdatedAt(OffsetDateTime.now());
    }

    private void applyDebt(CaseEnforcementDebtEntity e, DelayDebtUpsertRequest request, String userId) {
        e.setDebtCode(request.debtCode());
        e.setDebtType(request.debtType());
        e.setDebtName(request.debtName());
        e.setPrincipalAmount(nz(request.principalAmount()));
        e.setFeeAmount(nz(request.feeAmount()));
        e.setPenaltyAmount(nz(request.penaltyAmount()));
        e.setOtherAmount(nz(request.otherAmount()));
        e.setGeneralInterestMode(request.generalInterestMode());
        e.setGeneralInterestAmount(nz(request.generalInterestAmount()));
        e.setGeneralInterestRate(request.generalInterestRate());
        e.setTitleEffectiveDate(request.titleEffectiveDate());
        e.setDueDate(request.dueDate());
        e.setStartCalcDate(request.startCalcDate());
        e.setIsMonetaryObligation(request.isMonetaryObligation() == null || request.isMonetaryObligation());
        e.setSortOrder(request.sortOrder() == null ? 0 : request.sortOrder());
        e.setUpdatedBy(userId);
        e.setUpdatedAt(OffsetDateTime.now());
    }

    private void validateDebt(DelayDebtUpsertRequest request) {
        if (nz(request.principalAmount()).add(nz(request.feeAmount())).add(nz(request.penaltyAmount())).add(nz(request.otherAmount()))
            .compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalStateException("Debt monetary amount must be positive");
        }
    }

    private void ensureRecoveryEventInput(LocalDate eventDate, BigDecimal amount) {
        if (eventDate == null) throw new IllegalStateException("eventDate is required");
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) throw new IllegalStateException("amount must be positive");
    }

    private BigDecimal nz(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }

    private String extractRuleVersion(String snapshotJson) {
        if (snapshotJson == null) return "CN_EXEC_DELAY_V1";
        String key = "\"ruleVersion\":\"";
        int idx = snapshotJson.indexOf(key);
        if (idx < 0) return "CN_EXEC_DELAY_V1";
        int start = idx + key.length();
        int end = snapshotJson.indexOf('"', start);
        if (end <= start) return "CN_EXEC_DELAY_V1";
        return snapshotJson.substring(start, end);
    }

    private String shortId() {
        return UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private String safeJson(String v) {
        return v.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
