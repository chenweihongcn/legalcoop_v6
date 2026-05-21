package com.legalcoop.common.dto.assets;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Compact asset list item for paginated queries.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AssetListItemDTO(
    String id,
    String assetName,
    String level1Code, String level1Name,
    String level2Code, String level2Name,
    String level3Code, String level3Name,
    String controlStatus,
    String clueReliability,
    String liquidityLevel,
    String disposalPriority,
    String estimatedValue,
    String currency,
    String caseId,
    String subjectId,
    String updatedAt
) {}
