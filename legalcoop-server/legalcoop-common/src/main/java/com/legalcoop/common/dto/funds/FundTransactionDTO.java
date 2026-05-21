package com.legalcoop.common.dto.funds;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
public record FundTransactionDTO(
    String transactionId, String caseId, String type, String status,
    BigDecimal amount, String currency, String payerName, String referenceNo,
    OffsetDateTime occurredAt, String note, String createdBy, OffsetDateTime createdAt
) {}
