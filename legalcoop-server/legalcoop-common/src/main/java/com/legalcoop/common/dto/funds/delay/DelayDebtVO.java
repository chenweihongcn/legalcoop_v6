package com.legalcoop.common.dto.funds.delay;

import java.math.BigDecimal;
import java.time.LocalDate;

public record DelayDebtVO(
    String id,
    String debtCode,
    String debtType,
    String debtName,
    BigDecimal principalAmount,
    BigDecimal feeAmount,
    BigDecimal penaltyAmount,
    BigDecimal otherAmount,
    String generalInterestMode,
    BigDecimal generalInterestAmount,
    BigDecimal generalInterestRate,
    LocalDate titleEffectiveDate,
    LocalDate dueDate,
    LocalDate startCalcDate,
    Boolean isMonetaryObligation,
    Integer sortOrder
) {}
