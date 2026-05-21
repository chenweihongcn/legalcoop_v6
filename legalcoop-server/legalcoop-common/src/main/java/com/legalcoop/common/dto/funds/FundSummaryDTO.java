package com.legalcoop.common.dto.funds;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
public record FundSummaryDTO(
    String caseId, BigDecimal totalReceived, BigDecimal totalAllocated,
    BigDecimal totalPending, BigDecimal totalReturned, String currency,
    OffsetDateTime lastTransactionAt, OffsetDateTime lastAllocationAt
) {}
