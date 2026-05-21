package com.legalcoop.common.dto.assets;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.Map;

/**
 * Full asset detail DTO returned by GET /detail and POST /create.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AssetDetailDTO(
    String id,
    String caseId,
    String subjectId,
    String assetName,
    String level1Code, String level1Name,
    String level2Code, String level2Name,
    String level3Code, String level3Name,
    String ownershipStatus,
    String controlStatus,
    String clueReliability,
    String liquidityLevel,
    String disposalPriority,
    String estimatedValue,
    String currency,
    String sourceChannel,
    String sourceNote,
    String propertyDescription,
    String rightsBasis,
    String holderName,
    String holderIdNo,
    String relatedPlatformName,
    String relatedAccountIdentifier,
    String status,
    Map<String, Object> extData,
    String createdBy,
    String updatedBy,
    String createdAt,
    String updatedAt
) {}
