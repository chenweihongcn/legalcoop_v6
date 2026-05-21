package com.legalcoop.common.dto.funds;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
public record FundTransactionCreateRequest(
    String type, BigDecimal amount, String currency, String payerName,
    String referenceNo, OffsetDateTime occurredAt, String note, String status
) {}
