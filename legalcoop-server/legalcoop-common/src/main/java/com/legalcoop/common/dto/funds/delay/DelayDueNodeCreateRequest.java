package com.legalcoop.common.dto.funds.delay;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;

public record DelayDueNodeCreateRequest(
    @NotNull Integer installmentNo,
    @NotNull LocalDate dueDate,
    @NotNull @DecimalMin("0.01") BigDecimal amount
) {}
