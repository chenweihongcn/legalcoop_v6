package com.legalcoop.common.dto.funds.delay;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
import java.time.LocalDate;

public record DelayDebtUpsertRequest(
    @NotBlank String debtCode,
    @NotBlank String debtType,
    @NotBlank String debtName,
    @DecimalMin("0") BigDecimal principalAmount,
    @DecimalMin("0") BigDecimal feeAmount,
    @DecimalMin("0") BigDecimal penaltyAmount,
    @DecimalMin("0") BigDecimal otherAmount,
    @NotBlank String generalInterestMode,
    @DecimalMin("0") BigDecimal generalInterestAmount,
    BigDecimal generalInterestRate,
    LocalDate titleEffectiveDate,
    LocalDate dueDate,
    LocalDate startCalcDate,
    Boolean isMonetaryObligation,
    Integer sortOrder
) {}
