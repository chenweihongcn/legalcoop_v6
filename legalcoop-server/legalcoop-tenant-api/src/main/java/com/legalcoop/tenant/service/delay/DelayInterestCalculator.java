package com.legalcoop.tenant.service.delay;

import com.legalcoop.persistence.entity.CaseDebtDueNodeEntity;
import com.legalcoop.persistence.entity.CaseEnforcementDebtEntity;
import com.legalcoop.persistence.entity.CaseRecoveryAllocationEntity;
import com.legalcoop.persistence.entity.CaseRecoveryEventEntity;
import com.legalcoop.persistence.entity.InterestDelayRuleEntity;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public class DelayInterestCalculator {

    private static final BigDecimal DEFAULT_DAILY_RATE = new BigDecimal("0.000175");
    private static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

    public CalculationResult calculate(
        List<CaseEnforcementDebtEntity> debts,
        List<CaseDebtDueNodeEntity> dueNodes,
        List<CaseRecoveryEventEntity> recoveryEvents,
        InterestDelayRuleEntity rule,
        LocalDate asOfDate,
        String tenantId,
        String caseId,
        String userId
    ) {
        List<WorkingDebt> workingDebts = buildWorkingDebts(debts, dueNodes);
        List<CaseRecoveryEventEntity> sortedEvents = recoveryEvents.stream()
            .filter(e -> Boolean.TRUE.equals(e.getEnabled()))
            .sorted(Comparator.comparing(CaseRecoveryEventEntity::getEventDate).thenComparing(CaseRecoveryEventEntity::getCreatedAt))
            .toList();

        BigDecimal rate = rule != null && rule.getDailyRate() != null ? rule.getDailyRate() : DEFAULT_DAILY_RATE;
        RoundingMode roundingMode = parseRounding(rule != null ? rule.getCalcRoundingMode() : null);

        List<LineResult> lines = new ArrayList<>();
        List<CaseRecoveryAllocationEntity> allocations = new ArrayList<>();

        int sort = 0;
        for (CaseRecoveryEventEntity event : sortedEvents) {
            for (WorkingDebt debt : workingDebts) {
                int days = daysBetween(debt.nextCalcDate, event.getEventDate());
                if (days <= 0 || debt.unpaidBase.compareTo(ZERO) <= 0) {
                    continue;
                }
                BigDecimal doubled = debt.unpaidBase
                    .multiply(rate)
                    .multiply(BigDecimal.valueOf(days))
                    .setScale(2, roundingMode);

                BigDecimal general = calcGeneralInterest(debt, days, roundingMode);
                debt.accruedGeneralInterest = debt.accruedGeneralInterest.add(general);
                debt.accruedDoubledInterest = debt.accruedDoubledInterest.add(doubled);

                lines.add(new LineResult(
                    debt.debtId,
                    debt.nextCalcDate,
                    event.getEventDate(),
                    days,
                    debt.unpaidBase,
                    rate,
                    doubled,
                    general,
                    "RECOVERY_EVENT",
                    event.getId(),
                    "回款事件触发分段",
                    sort++
                ));
                debt.nextCalcDate = event.getEventDate();
            }

            BigDecimal remaining = event.getAmount().setScale(2, RoundingMode.HALF_UP);
            for (WorkingDebt debt : workingDebts) {
                if (remaining.compareTo(ZERO) <= 0) break;

                BigDecimal allocGeneral = min(remaining, debt.accruedGeneralInterest);
                debt.accruedGeneralInterest = debt.accruedGeneralInterest.subtract(allocGeneral);
                remaining = remaining.subtract(allocGeneral);

                BigDecimal allocDoubled = min(remaining, debt.accruedDoubledInterest);
                debt.accruedDoubledInterest = debt.accruedDoubledInterest.subtract(allocDoubled);
                remaining = remaining.subtract(allocDoubled);

                BigDecimal allocPrincipal = min(remaining, debt.unpaidBase);
                debt.unpaidBase = debt.unpaidBase.subtract(allocPrincipal);
                remaining = remaining.subtract(allocPrincipal);

                if (allocGeneral.compareTo(ZERO) > 0 || allocDoubled.compareTo(ZERO) > 0 || allocPrincipal.compareTo(ZERO) > 0) {
                    CaseRecoveryAllocationEntity allocation = new CaseRecoveryAllocationEntity();
                    allocation.setId("DRA-" + shortId());
                    allocation.setTenantId(tenantId);
                    allocation.setCaseId(caseId);
                    allocation.setPaymentEventId(event.getId());
                    allocation.setDebtId(debt.debtId);
                    allocation.setAllocatedGeneralInterest(allocGeneral);
                    allocation.setAllocatedDoubledInterest(allocDoubled);
                    allocation.setAllocatedPrincipal(allocPrincipal);
                    allocation.setAllocatedFee(ZERO);
                    allocation.setAllocatedOther(ZERO);
                    allocation.setNote("FIFO: 一般利息->加倍利息->本金");
                    allocation.setCreatedBy(userId);
                    allocations.add(allocation);
                }
            }
        }

        for (WorkingDebt debt : workingDebts) {
            int days = daysBetween(debt.nextCalcDate, asOfDate);
            if (days <= 0 || debt.unpaidBase.compareTo(ZERO) <= 0) {
                continue;
            }
            BigDecimal doubled = debt.unpaidBase
                .multiply(rate)
                .multiply(BigDecimal.valueOf(days))
                .setScale(2, roundingMode);
            BigDecimal general = calcGeneralInterest(debt, days, roundingMode);
            debt.accruedGeneralInterest = debt.accruedGeneralInterest.add(general);
            debt.accruedDoubledInterest = debt.accruedDoubledInterest.add(doubled);

            lines.add(new LineResult(
                debt.debtId,
                debt.nextCalcDate,
                asOfDate,
                days,
                debt.unpaidBase,
                rate,
                doubled,
                general,
                "AS_OF_DATE",
                null,
                "截至日期收口分段",
                sort++
            ));
        }

        BigDecimal principalTotal = sum(workingDebts.stream().map(d -> d.originalBase).toList());
        BigDecimal generalTotal = sum(workingDebts.stream().map(d -> d.accruedGeneralInterest).toList());
        BigDecimal doubledTotal = sum(workingDebts.stream().map(d -> d.accruedDoubledInterest).toList());
        BigDecimal paidTotal = sum(sortedEvents.stream().map(CaseRecoveryEventEntity::getAmount).toList());
        BigDecimal totalPayable = principalTotal.add(generalTotal).add(doubledTotal);
        BigDecimal outstanding = totalPayable.subtract(paidTotal).max(ZERO);

        String explanation = "加倍部分债务利息=未清偿金钱债务(剔除一般债务利息)×日利率×天数；回款事件切段并按FIFO分配。";

        return new CalculationResult(lines, allocations, principalTotal, generalTotal, doubledTotal, totalPayable, paidTotal, outstanding, explanation);
    }

    private List<WorkingDebt> buildWorkingDebts(List<CaseEnforcementDebtEntity> debts, List<CaseDebtDueNodeEntity> dueNodes) {
        Map<String, List<CaseDebtDueNodeEntity>> nodeMap = new HashMap<>();
        for (CaseDebtDueNodeEntity n : dueNodes) {
            if (Boolean.TRUE.equals(n.getEnabled())) {
                nodeMap.computeIfAbsent(n.getDebtId(), k -> new ArrayList<>()).add(n);
            }
        }

        List<WorkingDebt> result = new ArrayList<>();
        for (CaseEnforcementDebtEntity debt : debts) {
            if (!Boolean.TRUE.equals(debt.getEnabled()) || !Boolean.TRUE.equals(debt.getIsMonetaryObligation())) {
                continue;
            }
            List<CaseDebtDueNodeEntity> nodes = nodeMap.getOrDefault(debt.getId(), List.of());
            if (!nodes.isEmpty()) {
                for (CaseDebtDueNodeEntity n : nodes) {
                    LocalDate start = n.getDueDate().plusDays(1);
                    result.add(new WorkingDebt(
                        debt.getId(),
                        n.getAmount().setScale(2, RoundingMode.HALF_UP),
                        n.getAmount().setScale(2, RoundingMode.HALF_UP),
                        start,
                        debt.getGeneralInterestMode(),
                        debt.getGeneralInterestRate(),
                        ZERO
                    ));
                }
                continue;
            }

            BigDecimal base = nz(debt.getPrincipalAmount())
                .add(nz(debt.getFeeAmount()))
                .add(nz(debt.getPenaltyAmount()))
                .add(nz(debt.getOtherAmount()))
                .setScale(2, RoundingMode.HALF_UP);

            LocalDate start = resolveStartDate(debt);
            result.add(new WorkingDebt(
                debt.getId(),
                base,
                base,
                start,
                debt.getGeneralInterestMode(),
                debt.getGeneralInterestRate(),
                nz(debt.getGeneralInterestAmount()).setScale(2, RoundingMode.HALF_UP)
            ));
        }

        result.sort(Comparator.comparing(w -> w.nextCalcDate));
        return result;
    }

    private LocalDate resolveStartDate(CaseEnforcementDebtEntity debt) {
        if (debt.getStartCalcDate() != null) return debt.getStartCalcDate();
        if (debt.getDueDate() != null) return debt.getDueDate().plusDays(1);
        if (debt.getTitleEffectiveDate() != null) return debt.getTitleEffectiveDate();
        return LocalDate.now();
    }

    private int daysBetween(LocalDate start, LocalDate end) {
        if (start == null || end == null || !end.isAfter(start)) return 0;
        return (int) ChronoUnit.DAYS.between(start, end);
    }

    private BigDecimal calcGeneralInterest(WorkingDebt debt, int days, RoundingMode mode) {
        if ("RATE".equalsIgnoreCase(debt.generalInterestMode) && debt.generalInterestRate != null) {
            return debt.unpaidBase.multiply(debt.generalInterestRate)
                .multiply(BigDecimal.valueOf(days))
                .setScale(2, mode);
        }
        return ZERO;
    }

    private BigDecimal nz(BigDecimal v) {
        return v == null ? ZERO : v;
    }

    private BigDecimal min(BigDecimal a, BigDecimal b) {
        return a.compareTo(b) < 0 ? a : b;
    }

    private BigDecimal sum(List<BigDecimal> values) {
        return values.stream().map(this::nz).reduce(ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
    }

    private RoundingMode parseRounding(String mode) {
        if ("DOWN_2".equalsIgnoreCase(mode)) return RoundingMode.DOWN;
        if ("UP_2".equalsIgnoreCase(mode)) return RoundingMode.UP;
        return RoundingMode.HALF_UP;
    }

    private String shortId() {
        return UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    public record CalculationResult(
        List<LineResult> lines,
        List<CaseRecoveryAllocationEntity> allocations,
        BigDecimal principalTotal,
        BigDecimal generalInterestTotal,
        BigDecimal doubledInterestTotal,
        BigDecimal totalPayable,
        BigDecimal totalPaid,
        BigDecimal outstandingTotal,
        String explanationText
    ) {}

    public record LineResult(
        String debtId,
        LocalDate periodStart,
        LocalDate periodEnd,
        Integer days,
        BigDecimal unpaidBase,
        BigDecimal dailyRate,
        BigDecimal doubledInterestAmount,
        BigDecimal generalInterestAmount,
        String triggerEventType,
        String triggerEventId,
        String explanation,
        Integer sortOrder
    ) {}

    private static class WorkingDebt {
        private final String debtId;
        private final BigDecimal originalBase;
        private BigDecimal unpaidBase;
        private LocalDate nextCalcDate;
        private final String generalInterestMode;
        private final BigDecimal generalInterestRate;
        private BigDecimal accruedGeneralInterest;
        private BigDecimal accruedDoubledInterest = ZERO;

        private WorkingDebt(
            String debtId,
            BigDecimal originalBase,
            BigDecimal unpaidBase,
            LocalDate nextCalcDate,
            String generalInterestMode,
            BigDecimal generalInterestRate,
            BigDecimal accruedGeneralInterest
        ) {
            this.debtId = debtId;
            this.originalBase = originalBase;
            this.unpaidBase = unpaidBase;
            this.nextCalcDate = nextCalcDate;
            this.generalInterestMode = generalInterestMode;
            this.generalInterestRate = generalInterestRate;
            this.accruedGeneralInterest = accruedGeneralInterest;
        }
    }
}
