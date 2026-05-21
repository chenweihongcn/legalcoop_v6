package com.legalcoop.common.dto.graph;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.Map;

/**
 * Node detail DTO per docs/04-openapi.yaml NodeDetailDTO and docs/14 §5.6.
 * Returned by GET /api/tenant/cases/{caseId}/graph/node/{nodeId}.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record NodeDetailDTO(
    NodeDTO node,
    List<Map<String, Object>> evidences,
    List<Map<String, Object>> timeline,
    List<Map<String, Object>> tasks,
    List<String> actions
) {}
