package com.legalcoop.common.dto.cases;

import java.math.BigDecimal;

/**
 * 线索-财产关联明细。
 */
public record ClueAssetLinkDTO(
    String clueId,
    String clueTitle,
    String assetId,
    String assetName,
    String linkType,
    BigDecimal confidenceScore,
    String relationNote,
    String createdAt
) {}
