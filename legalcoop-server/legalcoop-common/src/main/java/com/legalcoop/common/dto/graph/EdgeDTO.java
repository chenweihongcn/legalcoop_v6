package com.legalcoop.common.dto.graph;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.Map;

/**
 * Edge DTO per docs/10-penetration-graph-module.md §3.3 and OpenAPI EdgeDTO.
 * strength: E0–E3, score: A–C
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record EdgeDTO(
    String id,
    String type,
    String source,
    String target,
    String strength,
    String score,
    String sourceType,
    Map<String, Object> attrs
) {}
