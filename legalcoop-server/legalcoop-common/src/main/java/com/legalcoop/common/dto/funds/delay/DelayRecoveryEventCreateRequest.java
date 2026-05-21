package com.legalcoop.common.dto.funds.delay;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;

public record DelayRecoveryEventCreateRequest(
    @NotNull LocalDate eventDate,
    @NotBlank String sourceType,
    @NotNull @DecimalMin("0.01") BigDecimal amount,
    String referenceNo,
    String note,
    String idempotencyKey
) {}
