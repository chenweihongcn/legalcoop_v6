package com.legalcoop.common.dto.assets;

import java.math.BigDecimal;
import java.util.Map;

/**
 * 新增财产请求体.
 */
public record AssetCreateReq(
    String caseId,
    String subjectId,
    String assetName,
    String level1Code,
    String level2Code,
    String level3Code,
    String ownershipStatus,
    String controlStatus,
    String clueReliability,
    String liquidityLevel,
    String disposalPriority,
    BigDecimal estimatedValue,
    String currency,
    String sourceChannel,
    String sourceNote,
    String propertyDescription,
    String rightsBasis,
    String holderName,
    String holderIdNo,
    String relatedPlatformName,
    String relatedAccountIdentifier,
    Map<String, Object> extData
) {}
