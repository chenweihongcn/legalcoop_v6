package com.legalcoop.tenant.service.converter;

import com.legalcoop.common.dto.funds.delay.*;
import com.legalcoop.persistence.entity.*;

public final class DelayInterestConverter {

    private DelayInterestConverter() {}

    public static DelayInterestRuleVO toRuleVO(InterestDelayRuleEntity e) {
        return new DelayInterestRuleVO(
            e.getId(),
            e.getRuleVersion(),
            e.getDailyRate(),
            e.getPaymentAllocationMode(),
            e.getCalcRoundingMode(),
            Boolean.TRUE.equals(e.getLockAfterConfirm())
        );
    }

    public static DelayDebtVO toDebtVO(CaseEnforcementDebtEntity e) {
        return new DelayDebtVO(
            e.getId(),
            e.getDebtCode(),
            e.getDebtType(),
            e.getDebtName(),
            e.getPrincipalAmount(),
            e.getFeeAmount(),
            e.getPenaltyAmount(),
            e.getOtherAmount(),
            e.getGeneralInterestMode(),
            e.getGeneralInterestAmount(),
            e.getGeneralInterestRate(),
            e.getTitleEffectiveDate(),
            e.getDueDate(),
            e.getStartCalcDate(),
            e.getIsMonetaryObligation(),
            e.getSortOrder()
        );
    }

    public static DelayDueNodeVO toDueNodeVO(CaseDebtDueNodeEntity e) {
        return new DelayDueNodeVO(
            e.getId(),
            e.getDebtId(),
            e.getInstallmentNo(),
            e.getDueDate(),
            e.getAmount()
        );
    }

    public static DelayRecoveryEventVO toRecoveryEventVO(CaseRecoveryEventEntity e) {
        return new DelayRecoveryEventVO(
            e.getId(),
            e.getEventDate(),
            e.getSourceType(),
            e.getAmount(),
            e.getReferenceNo(),
            e.getNote()
        );
    }

    public static DelayCalcSummaryVO toSummaryVO(CaseDelayInterestCalcRunEntity e, String ruleVersion) {
        return new DelayCalcSummaryVO(
            e.getId(),
            e.getAsOfDate(),
            e.getStatus(),
            ruleVersion,
            e.getPrincipalTotal(),
            e.getGeneralInterestTotal(),
            e.getDoubledInterestTotal(),
            e.getTotalPayable(),
            e.getTotalPaid(),
            e.getOutstandingTotal(),
            e.getLineCount(),
            Boolean.TRUE.equals(e.getIsTrial()),
            e.getCreatedAt(),
            e.getLockedAt()
        );
    }

    public static DelayCalcDetailVO toDetailVO(CaseDelayInterestCalcDetailEntity e) {
        return new DelayCalcDetailVO(
            e.getId(),
            e.getDebtId(),
            e.getPeriodStart(),
            e.getPeriodEnd(),
            e.getDays(),
            e.getUnpaidBase(),
            e.getDailyRate(),
            e.getDoubledInterestAmount(),
            e.getGeneralInterestAmount(),
            e.getTriggerEventType(),
            e.getTriggerEventId(),
            e.getExplanation(),
            e.getSortOrder()
        );
    }

    public static DelayRecoveryAllocationVO toAllocationVO(CaseRecoveryAllocationEntity e) {
        return new DelayRecoveryAllocationVO(
            e.getId(),
            e.getPaymentEventId(),
            e.getDebtId(),
            e.getAllocatedPrincipal(),
            e.getAllocatedGeneralInterest(),
            e.getAllocatedDoubledInterest(),
            e.getAllocatedFee(),
            e.getAllocatedOther(),
            e.getNote()
        );
    }
}
