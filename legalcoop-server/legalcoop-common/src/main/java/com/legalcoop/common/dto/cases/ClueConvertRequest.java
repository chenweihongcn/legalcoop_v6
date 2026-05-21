package com.legalcoop.common.dto.cases;

import com.legalcoop.common.dto.assets.AssetCreateReq;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * 线索转化请求体：支持新建财产、关联已有财产、一线索拆多财产。
 */
public record ClueConvertRequest(
    String mode,
    List<String> clueIds,
    String targetAssetId,
    List<AssetCreateReq> newAssets,
    String reason,
    Map<String, Object> evidenceSnapshot,
    String linkType,
    BigDecimal confidenceScore,
    String relationNote
) {}
