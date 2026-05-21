package com.legalcoop.common.dto.funds;
import java.math.BigDecimal;
public record FundAllocationCreateRequest(
    String sourceTransactionId, String allocationType, BigDecimal amount,
    String currency, String receiverType, String receiverName, String note
) {}
