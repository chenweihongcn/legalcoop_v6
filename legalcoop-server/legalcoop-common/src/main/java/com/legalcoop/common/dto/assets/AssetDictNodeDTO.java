package com.legalcoop.common.dto.assets;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.Map;

/**
 * Asset dictionary tree node DTO.
 * Used by GET /api/tenant/asset-dicts/tree
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AssetDictNodeDTO(
    String code,
    String name,
    int level,
    String parentCode,
    String rootCategoryCode,
    int sortOrder,
    boolean enabled,
    boolean builtIn,
    String description,
    Map<String, Object> extraConfigJson,
    List<AssetDictNodeDTO> children
) {}
