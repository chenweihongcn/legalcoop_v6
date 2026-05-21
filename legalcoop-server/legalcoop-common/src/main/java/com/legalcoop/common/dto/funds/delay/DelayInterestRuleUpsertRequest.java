package com.legalcoop.common.dto.funds.delay;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;

public record DelayInterestRuleUpsertRequest(
    @NotBlank String ruleVersion,
    @DecimalMin("0.00000001") BigDecimal dailyRate,
    @NotBlank String paymentAllocationMode,
    @NotBlank String calcRoundingMode,
    boolean lockAfterConfirm
) {}
