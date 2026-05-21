package com.legalcoop.common.dto.funds.delay;

import java.math.BigDecimal;

public record DelayRecoveryAllocationVO(
    String id,
    String paymentEventId,
    String debtId,
    BigDecimal allocatedPrincipal,
    BigDecimal allocatedGeneralInterest,
    BigDecimal allocatedDoubledInterest,
    BigDecimal allocatedFee,
    BigDecimal allocatedOther,
    String note
) {}
