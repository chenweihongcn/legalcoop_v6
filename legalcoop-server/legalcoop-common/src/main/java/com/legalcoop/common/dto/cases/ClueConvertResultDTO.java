package com.legalcoop.common.dto.cases;

import java.util.List;

/**
 * 线索转化结果。
 */
public record ClueConvertResultDTO(
    String eventId,
    String conversionNo,
    String mode,
    List<String> clueIds,
    List<String> assetIds,
    int linkedCount
) {}
