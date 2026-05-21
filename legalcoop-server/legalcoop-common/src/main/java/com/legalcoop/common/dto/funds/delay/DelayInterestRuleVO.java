package com.legalcoop.common.dto.funds.delay;

import java.math.BigDecimal;

public record DelayInterestRuleVO(
    String id,
    String ruleVersion,
    BigDecimal dailyRate,
    String paymentAllocationMode,
    String calcRoundingMode,
    boolean lockAfterConfirm
) {}
