package com.legalcoop.common.dto.assets;

import java.math.BigDecimal;
import java.util.Map;

/**
 * 编辑财产请求体.
 * 禁止修改 level1Code / level2Code / level3Code，分类调整必须走 /reclassify 接口.
 */
public record AssetUpdateReq(
    String assetName,
    String subjectId,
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
