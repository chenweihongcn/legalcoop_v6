package com.legalcoop.common.dto.funds.delay;

import java.math.BigDecimal;
import java.time.LocalDate;

public record DelayRecoveryEventVO(
    String id,
    LocalDate eventDate,
    String sourceType,
    BigDecimal amount,
    String referenceNo,
    String note
) {}
