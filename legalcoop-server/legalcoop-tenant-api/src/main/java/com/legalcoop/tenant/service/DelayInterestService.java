package com.legalcoop.tenant.service;

import com.legalcoop.common.dto.funds.delay.*;
import java.util.List;

public interface DelayInterestService {

    DelayInterestRuleVO upsertRule(String caseId, DelayInterestRuleUpsertRequest request);

    DelayDebtVO createDebt(String caseId, DelayDebtUpsertRequest request);

    DelayDebtVO updateDebt(String caseId, String debtId, DelayDebtUpsertRequest request);

    DelayDueNodeVO createDueNode(String caseId, String debtId, DelayDueNodeCreateRequest request);

    DelayRecoveryEventVO createRecoveryEvent(String caseId, DelayRecoveryEventCreateRequest request);

    DelayRecoveryEventVO updateRecoveryEvent(String caseId, String eventId, DelayRecoveryEventUpdateRequest request);

    DelayCalcSummaryVO deleteRecoveryEventAndRecalculate(String caseId, String eventId);

    DelayCalcSummaryVO recalculate(String caseId, DelayRecalculateRequest request);

    DelayCalcSummaryVO trialCalculate(String caseId, DelayTrialRequest request);

    DelayCalcSummaryVO getSummary(String caseId, String runId);

    List<DelayCalcDetailVO> getDetails(String caseId, String runId);

    DelayCalcSummaryVO lockOrUnlock(String caseId, String runId, DelayLockRequest request);

    DelayExportVO exportExplanation(String caseId, String runId);
}
