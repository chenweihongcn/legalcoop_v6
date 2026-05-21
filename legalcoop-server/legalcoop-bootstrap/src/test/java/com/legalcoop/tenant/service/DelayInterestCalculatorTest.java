package com.legalcoop.tenant.service;

import com.legalcoop.persistence.entity.CaseDebtDueNodeEntity;
import com.legalcoop.persistence.entity.CaseEnforcementDebtEntity;
import com.legalcoop.persistence.entity.CaseRecoveryEventEntity;
import com.legalcoop.persistence.entity.InterestDelayRuleEntity;
import com.legalcoop.tenant.service.delay.DelayInterestCalculator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DelayInterestCalculatorTest {

    private final DelayInterestCalculator calculator = new DelayInterestCalculator();

    @Test
    @DisplayName("回款事件触发分段重算并生成分配记录")
    void shouldSegmentByRecoveryEvents() {
        CaseEnforcementDebtEntity debt = new CaseEnforcementDebtEntity();
        debt.setId("D1");
        debt.setEnabled(true);
        debt.setIsMonetaryObligation(true);
        debt.setPrincipalAmount(new BigDecimal("10000"));
        debt.setFeeAmount(BigDecimal.ZERO);
        debt.setPenaltyAmount(BigDecimal.ZERO);
        debt.setOtherAmount(BigDecimal.ZERO);
        debt.setGeneralInterestMode("FIXED");
        debt.setGeneralInterestAmount(BigDecimal.ZERO);
        debt.setDueDate(LocalDate.of(2026, 1, 1));

        CaseRecoveryEventEntity event = new CaseRecoveryEventEntity();
        event.setId("E1");
        event.setEnabled(true);
        event.setEventDate(LocalDate.of(2026, 1, 11));
        event.setAmount(new BigDecimal("2000"));
        event.setCreatedAt(OffsetDateTime.now());

        InterestDelayRuleEntity rule = new InterestDelayRuleEntity();
        rule.setDailyRate(new BigDecimal("0.000175"));
        rule.setCalcRoundingMode("HALF_UP_2");

        DelayInterestCalculator.CalculationResult result = calculator.calculate(
            List.of(debt),
            List.of(),
            List.of(event),
            rule,
            LocalDate.of(2026, 1, 21),
            "T1",
            "C1",
            "U1"
        );

        assertEquals(2, result.lines().size());
        assertTrue(result.totalPaid().compareTo(new BigDecimal("2000.00")) == 0);
        assertTrue(result.allocations().size() >= 1);
        assertTrue(result.doubledInterestTotal().compareTo(BigDecimal.ZERO) > 0);
    }

    @Test
    @DisplayName("分期节点分别起算")
    void shouldCalculateFromInstallmentDueDate() {
        CaseEnforcementDebtEntity debt = new CaseEnforcementDebtEntity();
        debt.setId("D2");
        debt.setEnabled(true);
        debt.setIsMonetaryObligation(true);
        debt.setPrincipalAmount(new BigDecimal("10000"));
        debt.setFeeAmount(BigDecimal.ZERO);
        debt.setPenaltyAmount(BigDecimal.ZERO);
        debt.setOtherAmount(BigDecimal.ZERO);
        debt.setGeneralInterestMode("FIXED");
        debt.setGeneralInterestAmount(BigDecimal.ZERO);

        CaseDebtDueNodeEntity n1 = new CaseDebtDueNodeEntity();
        n1.setId("N1");
        n1.setDebtId("D2");
        n1.setEnabled(true);
        n1.setDueDate(LocalDate.of(2026, 1, 1));
        n1.setAmount(new BigDecimal("3000"));

        CaseDebtDueNodeEntity n2 = new CaseDebtDueNodeEntity();
        n2.setId("N2");
        n2.setDebtId("D2");
        n2.setEnabled(true);
        n2.setDueDate(LocalDate.of(2026, 1, 10));
        n2.setAmount(new BigDecimal("7000"));

        InterestDelayRuleEntity rule = new InterestDelayRuleEntity();
        rule.setDailyRate(new BigDecimal("0.000175"));
        rule.setCalcRoundingMode("HALF_UP_2");

        DelayInterestCalculator.CalculationResult result = calculator.calculate(
            List.of(debt),
            List.of(n1, n2),
            List.of(),
            rule,
            LocalDate.of(2026, 1, 20),
            "T1",
            "C1",
            "U1"
        );

        assertEquals(2, result.lines().size());
        assertTrue(result.doubledInterestTotal().compareTo(BigDecimal.ZERO) > 0);
        assertEquals(new BigDecimal("10000.00"), result.principalTotal());
    }
}
