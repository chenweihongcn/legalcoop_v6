package com.legalcoop.common.dto.cases;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * 将多条线索关联到指定财产。
 */
public record AssetLinkCluesRequest(
    List<String> clueIds,
    String reason,
    Map<String, Object> evidenceSnapshot,
    String linkType,
    BigDecimal confidenceScore,
    String relationNote
) {}
