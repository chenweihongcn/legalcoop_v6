package com.legalcoop.common.dto.funds.delay;

import java.math.BigDecimal;
import java.time.LocalDate;

public record DelayCalcDetailVO(
    String id,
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
