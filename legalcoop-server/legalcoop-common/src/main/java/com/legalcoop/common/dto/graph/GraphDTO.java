package com.legalcoop.common.dto.graph;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * Graph DTO per docs/10-penetration-graph-module.md §3.1.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record GraphDTO(
    GraphMeta meta,
    List<NodeDTO> nodes,
    List<EdgeDTO> edges
) {
    public record GraphMeta(
        String caseId,
        String stageCode,
        String generatedAt,
        boolean partial
    ) {}
}
