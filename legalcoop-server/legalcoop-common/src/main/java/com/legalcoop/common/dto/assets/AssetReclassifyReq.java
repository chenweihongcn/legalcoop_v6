package com.legalcoop.common.dto.assets;

import java.util.Map;

/**
 * 分类调整请求体.
 * reason 强制必填.
 * extData 在目标为 OTHER_PROPERTY 时必须包含 4 个必填扩展字段.
 */
public record AssetReclassifyReq(
    String level1Code,
    String level2Code,
    String level3Code,
    String reason,
    Map<String, Object> extData
) {}
