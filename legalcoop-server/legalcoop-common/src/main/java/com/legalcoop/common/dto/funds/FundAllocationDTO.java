package com.legalcoop.common.dto.funds;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
public record FundAllocationDTO(
    String allocationId, String caseId, String sourceTransactionId,
    String allocationType, BigDecimal amount, String currency,
    String receiverType, String receiverName, String note,
    String createdBy, OffsetDateTime createdAt
) {}
