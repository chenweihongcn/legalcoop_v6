package com.legalcoop.common.dto.graph;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * Delta result for graph expand per OpenAPI ApiResponseGraphDelta.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record GraphDeltaDTO(
    List<NodeDTO> deltaNodes,
    List<EdgeDTO> deltaEdges
) {}
