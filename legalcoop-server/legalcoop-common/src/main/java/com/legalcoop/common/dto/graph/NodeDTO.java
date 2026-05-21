package com.legalcoop.common.dto.graph;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * Node DTO per docs/04-openapi.yaml NodeDTO schema.
 * type enum: SUBJECT, ASSET, EVENT, CLUE
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record NodeDTO(
    String id,
    String type,
    String label,
    List<String> tags,
    String status,
    boolean sensitive,
    String summary
) {}
