package com.legalcoop.common.dto.funds.delay;

import java.math.BigDecimal;
import java.time.LocalDate;

public record DelayDueNodeVO(
    String id,
    String debtId,
    Integer installmentNo,
    LocalDate dueDate,
    BigDecimal amount
) {}
