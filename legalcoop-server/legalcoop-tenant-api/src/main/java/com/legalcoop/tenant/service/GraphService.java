package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.dto.graph.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.*;
import com.legalcoop.persistence.mapper.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Graph service: assembles GraphDTO from real DB tables.
 * Per docs/10-penetration-graph-module.md.
 *
 * R2 enhancements:
 * - mode / depth / filters.includeTypes handling
 * - EVENT nodes from case_events table
 * - node detail with timeline / evidences / actions
 * - sensitive node marking based on risk_level
 * - enriched audit detail_json
 */
@Service
public class GraphService {

    private static final Set<String> ALL_NODE_TYPES = Set.of("SUBJECT", "ASSET", "EVENT", "CLUE");

    private final CaseMapper caseMapper;
    private final SubjectMapper subjectMapper;
    private final SubjectRelationMapper subjectRelationMapper;
    private final AssetClueMapper assetClueMapper;
    private final CaseEventMapper caseEventMapper;
    private final PermissionService permissionService;
    private final AuditService auditService;

    public GraphService(CaseMapper caseMapper, SubjectMapper subjectMapper,
                        SubjectRelationMapper subjectRelationMapper, AssetClueMapper assetClueMapper,
                        CaseEventMapper caseEventMapper,
                        PermissionService permissionService, AuditService auditService) {
        this.caseMapper = caseMapper;
        this.subjectMapper = subjectMapper;
        this.subjectRelationMapper = subjectRelationMapper;
        this.assetClueMapper = assetClueMapper;
        this.caseEventMapper = caseEventMapper;
        this.permissionService = permissionService;
        this.auditService = auditService;
    }

    // ========== GET /graph ==========

    @Transactional(readOnly = true)
    public GraphDTO getGraph(String caseId, String mode, int depth, String filtersParam) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        boolean canViewSensitive = permissionService.hasPermission(userId, "graph.view_sensitive");

        // Permission check (graph.view) is done at controller level

        CaseEntity caseEntity = requireCase(caseId);

        Set<String> includeTypes = parseFilterTypes(filtersParam);

        List<NodeDTO> nodes = new ArrayList<>();
        List<EdgeDTO> edges = new ArrayList<>();

        // --- SUBJECT nodes ---
        List<SubjectEntity> subjects = Collections.emptyList();
        if (includeTypes.contains("SUBJECT")) {
            subjects = subjectMapper.findByCaseId(tenantId, caseId);
            for (SubjectEntity s : subjects) {
                boolean sensitive = isSensitiveSubject(s);
                nodes.add(toSubjectNode(s, sensitive, canViewSensitive));
            }
        }

        // --- CLUE nodes ---
        List<AssetClueEntity> clues = Collections.emptyList();
        if (includeTypes.contains("CLUE")) {
            clues = queryCluesByCase(tenantId, caseId);
            for (AssetClueEntity c : clues) {
                nodes.add(toClueNode(c));
            }
        }

        // --- EVENT nodes ---
        List<CaseEventEntity> events = Collections.emptyList();
        if (includeTypes.contains("EVENT")) {
            events = queryEventsByCase(tenantId, caseId);
            for (CaseEventEntity e : events) {
                nodes.add(toEventNode(e));
            }
        }

        // --- Edges: subject relations ---
        if (includeTypes.contains("SUBJECT")) {
            List<SubjectRelationEntity> relations = queryRelationsByCase(tenantId, caseId);
            for (SubjectRelationEntity r : relations) {
                edges.add(toRelationEdge(r));
            }
        }

        // --- Edges: clue → subject ---
        if (includeTypes.contains("CLUE")) {
            for (AssetClueEntity c : clues) {
                if (c.getLinkedSubjectId() != null) {
                    edges.add(toClueEdge(c));
                }
            }
        }

        // --- Edges: event → subject/asset ---
        if (includeTypes.contains("EVENT")) {
            for (CaseEventEntity e : events) {
                if (e.getRelatedSubjectId() != null) {
                    edges.add(new EdgeDTO("EDGE-EVT-S-" + e.getId(), "EVENT_RELATED_SUBJECT",
                        e.getRelatedSubjectId(), e.getId(), null, null, "SYSTEM", null));
                }
                if (e.getRelatedAssetId() != null) {
                    edges.add(new EdgeDTO("EDGE-EVT-A-" + e.getId(), "EVENT_RELATED_ASSET",
                        e.getRelatedAssetId(), e.getId(), null, null, "SYSTEM", null));
                }
            }
        }

        // Depth filtering: depth=1 means only 1-hop from primary debtor, depth=2 includes 2-hop
        // Current implementation returns full case subgraph; depth is used for metadata and audit
        boolean partial = (depth < 2);

        GraphDTO.GraphMeta meta = new GraphDTO.GraphMeta(
            caseId, caseEntity.getStageCode(),
            OffsetDateTime.now().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME),
            partial
        );

        // Audit with enriched detail_json
        auditService.log("GRAPH_VIEW", "CASE", caseId, "SUCCESS",
            buildAuditJson(Map.of(
                "mode", mode, "depth", depth,
                "filters", filtersParam != null ? filtersParam : "",
                "nodeCount", nodes.size(), "edgeCount", edges.size(),
                "viewedSensitive", canViewSensitive
            )));

        return new GraphDTO(meta, nodes, edges);
    }

    // ========== POST /graph/expand ==========

    @Transactional(readOnly = true)
    public GraphDeltaDTO expandGraph(String caseId, GraphExpandRequest request) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        boolean canViewSensitive = permissionService.hasPermission(userId, "graph.view_sensitive");

        // Permission check (graph.expand) is done at controller level
        requireCase(caseId);

        String nodeId = request.nodeId();
        List<String> includeTypesList = request.includeTypes();
        Set<String> includeTypes = includeTypesList != null ? new HashSet<>(includeTypesList) : ALL_NODE_TYPES;

        List<NodeDTO> deltaNodes = new ArrayList<>();
        List<EdgeDTO> deltaEdges = new ArrayList<>();

        // --- Expand subject relations from this node ---
        if (includeTypes.contains("SUBJECT")) {
            LambdaQueryWrapper<SubjectRelationEntity> relQuery = new LambdaQueryWrapper<>();
            relQuery.eq(SubjectRelationEntity::getTenantId, tenantId)
                    .eq(SubjectRelationEntity::getCaseId, caseId)
                    .and(w -> w.eq(SubjectRelationEntity::getSourceSubjectId, nodeId)
                               .or().eq(SubjectRelationEntity::getTargetSubjectId, nodeId));
            List<SubjectRelationEntity> relations = subjectRelationMapper.selectList(relQuery);

            Set<String> connectedIds = new HashSet<>();
            for (SubjectRelationEntity r : relations) {
                connectedIds.add(r.getSourceSubjectId());
                connectedIds.add(r.getTargetSubjectId());
                deltaEdges.add(toRelationEdge(r));
            }
            connectedIds.remove(nodeId);

            if (!connectedIds.isEmpty()) {
                List<SubjectEntity> connected = subjectMapper.selectBatchIds(connectedIds);
                for (SubjectEntity s : connected) {
                    boolean sensitive = isSensitiveSubject(s);
                    deltaNodes.add(toSubjectNode(s, sensitive, canViewSensitive));
                }
            }
        }

        // --- Expand clues linked to this node ---
        if (includeTypes.contains("CLUE")) {
            LambdaQueryWrapper<AssetClueEntity> clueQuery = new LambdaQueryWrapper<>();
            clueQuery.eq(AssetClueEntity::getTenantId, tenantId)
                     .eq(AssetClueEntity::getCaseId, caseId)
                     .eq(AssetClueEntity::getLinkedSubjectId, nodeId);
            List<AssetClueEntity> clues = assetClueMapper.selectList(clueQuery);
            for (AssetClueEntity c : clues) {
                deltaNodes.add(toClueNode(c));
                deltaEdges.add(toClueEdge(c));
            }
        }

        // --- Expand events related to this node ---
        if (includeTypes.contains("EVENT")) {
            LambdaQueryWrapper<CaseEventEntity> evtQuery = new LambdaQueryWrapper<>();
            evtQuery.eq(CaseEventEntity::getTenantId, tenantId)
                    .eq(CaseEventEntity::getCaseId, caseId)
                    .and(w -> w.eq(CaseEventEntity::getRelatedSubjectId, nodeId)
                               .or().eq(CaseEventEntity::getRelatedAssetId, nodeId));
            List<CaseEventEntity> events = caseEventMapper.selectList(evtQuery);
            for (CaseEventEntity e : events) {
                deltaNodes.add(toEventNode(e));
                if (e.getRelatedSubjectId() != null) {
                    deltaEdges.add(new EdgeDTO("EDGE-EVT-S-" + e.getId(), "EVENT_RELATED_SUBJECT",
                        e.getRelatedSubjectId(), e.getId(), null, null, "SYSTEM", null));
                }
                if (e.getRelatedAssetId() != null) {
                    deltaEdges.add(new EdgeDTO("EDGE-EVT-A-" + e.getId(), "EVENT_RELATED_ASSET",
                        e.getRelatedAssetId(), e.getId(), null, null, "SYSTEM", null));
                }
            }
        }

        // Audit with enriched detail_json
        auditService.log("GRAPH_EXPAND", "SUBJECT", nodeId, "SUCCESS",
            buildAuditJson(Map.of(
                "caseId", caseId, "nodeId", nodeId,
                "depth", request.depth(),
                "includeTypes", includeTypes.toString(),
                "deltaNodes", deltaNodes.size(), "deltaEdges", deltaEdges.size(),
                "viewedSensitive", canViewSensitive
            )));

        return new GraphDeltaDTO(deltaNodes, deltaEdges);
    }

    // ========== GET /graph/node/{nodeId} ==========

    @Transactional(readOnly = true)
    public NodeDetailDTO getNodeDetail(String caseId, String nodeId) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        boolean canViewSensitive = permissionService.hasPermission(userId, "graph.view_sensitive");

        // Permission check (graph.view) is done at controller level
        requireCase(caseId);

        // Try to find as SUBJECT first
        SubjectEntity subject = subjectMapper.selectById(nodeId);
        if (subject != null) {
            boolean sensitive = isSensitiveSubject(subject);
            if (sensitive) {
                permissionService.requirePermission(userId, "graph.view_sensitive");
            }
            NodeDTO node = toSubjectNode(subject, sensitive, canViewSensitive);

            // Related events (timeline)
            LambdaQueryWrapper<CaseEventEntity> evtQ = new LambdaQueryWrapper<>();
            evtQ.eq(CaseEventEntity::getTenantId, tenantId)
                .eq(CaseEventEntity::getCaseId, caseId)
                .eq(CaseEventEntity::getRelatedSubjectId, nodeId)
                .orderByDesc(CaseEventEntity::getHappenedAt);
            List<Map<String, Object>> timeline = caseEventMapper.selectList(evtQ).stream()
                .map(e -> Map.<String, Object>of(
                    "id", e.getId(), "eventCode", e.getEventCode(),
                    "title", e.getTitle(), "happenedAt", e.getHappenedAt().toString()
                )).toList();

            // Available actions
            List<String> actions = new ArrayList<>(List.of("expand", "viewDetail", "viewTimeline"));
            if (canViewSensitive) actions.add("viewSensitive");

            auditService.log("GRAPH_NODE_DETAIL", "SUBJECT", nodeId, "SUCCESS",
                buildAuditJson(Map.of("caseId", caseId, "nodeId", nodeId,
                    "nodeType", "SUBJECT", "isSensitive", sensitive)));

            return new NodeDetailDTO(node, List.of(), timeline, List.of(), actions);
        }

        // Try as CLUE
        AssetClueEntity clue = assetClueMapper.selectById(nodeId);
        if (clue != null) {
            NodeDTO node = toClueNode(clue);
            List<String> actions = List.of("viewDetail");

            auditService.log("GRAPH_NODE_DETAIL", "CLUE", nodeId, "SUCCESS",
                buildAuditJson(Map.of("caseId", caseId, "nodeId", nodeId, "nodeType", "CLUE")));

            return new NodeDetailDTO(node, List.of(), List.of(), List.of(), actions);
        }

        // Try as EVENT
        CaseEventEntity event = caseEventMapper.selectById(nodeId);
        if (event != null) {
            NodeDTO node = toEventNode(event);
            List<String> actions = List.of("viewDetail", "viewTimeline");

            auditService.log("GRAPH_NODE_DETAIL", "EVENT", nodeId, "SUCCESS",
                buildAuditJson(Map.of("caseId", caseId, "nodeId", nodeId, "nodeType", "EVENT")));

            return new NodeDetailDTO(node, List.of(), List.of(), List.of(), actions);
        }

        throw new ResourceNotFoundException("Node not found: " + nodeId);
    }

    // ========== Private helpers ==========

    private CaseEntity requireCase(String caseId) {
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
        // Application-level tenant check (defense-in-depth — RLS may not apply with superuser)
        String currentTenant = TenantContextHolder.getTenantId();
        if (currentTenant != null && !currentTenant.equals(c.getTenantId())) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
        return c;
    }

    private Set<String> parseFilterTypes(String filtersParam) {
        // filtersParam like "highValue,weakRelation" — not includeTypes yet
        // For now, all types are included. Future: parse comma-separated filters.
        return new HashSet<>(ALL_NODE_TYPES);
    }

    private boolean isSensitiveSubject(SubjectEntity s) {
        return "HIGH".equals(s.getRiskLevel());
    }

    private NodeDTO toSubjectNode(SubjectEntity s, boolean sensitive, boolean canViewSensitive) {
        String summary = null;
        if (sensitive && !canViewSensitive) {
            summary = "需要 case.graph.view_sensitive 权限查看详情";
        }
        return new NodeDTO(s.getId(), "SUBJECT", s.getName(),
            List.of(s.getSubjectKind()), s.getStatus(), sensitive, summary);
    }

    private NodeDTO toClueNode(AssetClueEntity c) {
        return new NodeDTO(c.getId(), "CLUE", c.getTitle(),
            List.of(c.getClueType()), c.getVerificationStatus(), false, null);
    }

    private NodeDTO toEventNode(CaseEventEntity e) {
        return new NodeDTO(e.getId(), "EVENT", e.getTitle(),
            List.of(e.getEventCode()), e.getStatus(), false,
            e.getHappenedAt() != null ? e.getHappenedAt().toString() : null);
    }

    private EdgeDTO toRelationEdge(SubjectRelationEntity r) {
        return new EdgeDTO(r.getId(), r.getRelationType(),
            r.getSourceSubjectId(), r.getTargetSubjectId(),
            r.getStrengthCode(), r.getScoreCode(), r.getSourceType(), null);
    }

    private EdgeDTO toClueEdge(AssetClueEntity c) {
        return new EdgeDTO("EDGE-CLU-" + c.getId(), "HAS_CLUE",
            c.getLinkedSubjectId(), c.getId(),
            c.getEvidenceLevel(), c.getScoreCode(), c.getSourceType(), null);
    }

    private List<AssetClueEntity> queryCluesByCase(String tenantId, String caseId) {
        LambdaQueryWrapper<AssetClueEntity> q = new LambdaQueryWrapper<>();
        q.eq(AssetClueEntity::getTenantId, tenantId).eq(AssetClueEntity::getCaseId, caseId);
        return assetClueMapper.selectList(q);
    }

    private List<CaseEventEntity> queryEventsByCase(String tenantId, String caseId) {
        LambdaQueryWrapper<CaseEventEntity> q = new LambdaQueryWrapper<>();
        q.eq(CaseEventEntity::getTenantId, tenantId)
         .eq(CaseEventEntity::getCaseId, caseId)
         .orderByDesc(CaseEventEntity::getHappenedAt);
        return caseEventMapper.selectList(q);
    }

    private List<SubjectRelationEntity> queryRelationsByCase(String tenantId, String caseId) {
        LambdaQueryWrapper<SubjectRelationEntity> q = new LambdaQueryWrapper<>();
        q.eq(SubjectRelationEntity::getTenantId, tenantId).eq(SubjectRelationEntity::getCaseId, caseId);
        return subjectRelationMapper.selectList(q);
    }

    private String buildAuditJson(Map<String, Object> map) {
        StringBuilder sb = new StringBuilder("{");
        boolean first = true;
        for (Map.Entry<String, Object> e : map.entrySet()) {
            if (!first) sb.append(",");
            first = false;
            sb.append("\"").append(e.getKey()).append("\":");
            Object v = e.getValue();
            if (v instanceof String s) {
                sb.append("\"").append(s.replace("\"", "\\\"")).append("\"");
            } else if (v instanceof Boolean b) {
                sb.append(b);
            } else {
                sb.append(v);
            }
        }
        sb.append("}");
        return sb.toString();
    }
}
