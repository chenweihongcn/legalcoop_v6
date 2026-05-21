package com.legalcoop.common.dto.funds.delay;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

public record DelayCalcSummaryVO(
    String runId,
    LocalDate asOfDate,
    String status,
    String ruleVersion,
    BigDecimal principalTotal,
    BigDecimal generalInterestTotal,
    BigDecimal doubledInterestTotal,
    BigDecimal totalPayable,
    BigDecimal totalPaid,
    BigDecimal outstandingTotal,
    Integer lineCount,
    boolean trial,
    OffsetDateTime createdAt,
    OffsetDateTime lockedAt
) {}
