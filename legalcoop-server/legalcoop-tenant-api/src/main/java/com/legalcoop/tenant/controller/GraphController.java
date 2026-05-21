package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.graph.*;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.GraphService;
import com.legalcoop.tenant.service.PermissionService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

/**
 * Graph API controller per docs/14-api-freeze-sheet.md §5.4–5.6.
 * All endpoints enforce DB-backed permission checks per docs/13 §8.
 */
@RestController
@RequestMapping("/api/tenant/cases/{caseId}/graph")
public class GraphController {

    private final GraphService graphService;
    private final PermissionService permissionService;

    public GraphController(GraphService graphService, PermissionService permissionService) {
        this.graphService = graphService;
        this.permissionService = permissionService;
    }

    @GetMapping
    public ApiResponse<GraphDTO> getGraph(
            @PathVariable String caseId,
            @RequestParam(defaultValue = "penetration") String mode,
            @RequestParam(defaultValue = "1") int depth,
            @RequestParam(required = false) String filters) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "graph.view");
        GraphDTO graph = graphService.getGraph(caseId, mode, depth, filters);
        return ApiResponse.ok(graph, TenantContextHolder.getRequestId());
    }

    @PostMapping("/expand")
    public ApiResponse<GraphDeltaDTO> expandGraph(
            @PathVariable String caseId,
            @Valid @RequestBody GraphExpandRequest request) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "graph.expand");
        GraphDeltaDTO delta = graphService.expandGraph(caseId, request);
        return ApiResponse.ok(delta, TenantContextHolder.getRequestId());
    }

    @GetMapping("/node/{nodeId}")
    public ApiResponse<NodeDetailDTO> getNodeDetail(
            @PathVariable String caseId,
            @PathVariable String nodeId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "graph.view");
        NodeDetailDTO detail = graphService.getNodeDetail(caseId, nodeId);
        return ApiResponse.ok(detail, TenantContextHolder.getRequestId());
    }
}
