package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.common.dto.timeline.TimelineDetailDTO;
import com.legalcoop.common.dto.timeline.TimelineEventDTO;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.AuditEventEntity;
import com.legalcoop.persistence.entity.CaseEntity;
import com.legalcoop.persistence.mapper.AuditEventMapper;
import com.legalcoop.persistence.mapper.CaseMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;

/**
 * Timeline service: aggregates audit_events into a unified case timeline.
 *
 * Data sources: tenant_app.audit_events filtered by action_codes that are
 * case-related (CASE_CREATED, GRAPH_VIEW, CLUE_*, TRACK_*, EVIDENCE_*, DOCUMENT_*).
 * The link between audit event and case is via:
 *   - target_id = caseId (for CASE_* actions)
 *   - extra_json.caseId (for all other actions)
 *
 * Sensitive events: if extra_json contains "sensitive":true,
 * users without timeline.view_sensitive see a redacted summary.
 */
@Service
public class TimelineService {

    private static final Logger log = LoggerFactory.getLogger(TimelineService.class);
    private static final ObjectMapper objectMapper = new ObjectMapper();

    /** Action codes that are timeline-relevant */
    private static final Set<String> TIMELINE_ACTIONS = Set.of(
        "CASE_CREATED", "CASE_UPDATED", "CASE_CLOSED", "GRAPH_VIEW",
        "CLUE_CREATED", "CLUE_UPDATED",
        "TRACK_CREATED",
        "EVIDENCE_CREATE", "EVIDENCE_VIEW",
        "DOCUMENT_CREATE", "DOCUMENT_VIEW", "DOCUMENT_STATUS_UPDATE",
        "FILE_PRESIGN_UPLOAD", "FILE_COMPLETE",
        "COLLABORATION_NOTE_CREATE", "COURT_CONTACT_CREATE"
    );

    /** Action code → human-readable title template */
    private static final Map<String, String> ACTION_TITLES = Map.ofEntries(
        Map.entry("CASE_CREATED", "案件创建"),
        Map.entry("CASE_UPDATED", "案件信息编辑"),
        Map.entry("CASE_CLOSED", "案件结案"),
        Map.entry("GRAPH_VIEW", "查看穿透图谱"),
        Map.entry("CLUE_CREATED", "新增线索"),
        Map.entry("CLUE_UPDATED", "更新线索"),
        Map.entry("TRACK_CREATED", "新增调查轨迹"),
        Map.entry("EVIDENCE_CREATE", "登记证据"),
        Map.entry("EVIDENCE_VIEW", "查看证据"),
        Map.entry("DOCUMENT_CREATE", "新建文书"),
        Map.entry("DOCUMENT_VIEW", "查看文书"),
        Map.entry("DOCUMENT_STATUS_UPDATE", "文书状态变更"),
        Map.entry("FILE_PRESIGN_UPLOAD", "上传文件"),
        Map.entry("FILE_COMPLETE", "文件上传完成"),
        Map.entry("COLLABORATION_NOTE_CREATE", "新增协作记录"),
        Map.entry("COURT_CONTACT_CREATE", "新增法官对接记录")
    );

    private final AuditEventMapper auditEventMapper;
    private final CaseMapper caseMapper;
    private final AuditService auditService;
    private final PermissionService permissionService;

    public TimelineService(AuditEventMapper auditEventMapper, CaseMapper caseMapper,
                           AuditService auditService, PermissionService permissionService) {
        this.auditEventMapper = auditEventMapper;
        this.caseMapper = caseMapper;
        this.auditService = auditService;
        this.permissionService = permissionService;
    }

    private CaseEntity requireCase(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null || !c.getTenantId().equals(tenantId)) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
        return c;
    }

    @Transactional(readOnly = true)
    public List<TimelineEventDTO> listTimeline(String caseId, Integer page, Integer size,
                                                String type, OffsetDateTime from, OffsetDateTime to) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        boolean canViewSensitive = permissionService.hasPermission(userId, "timeline.view_sensitive");

        int pageNum = page != null && page > 0 ? page : 1;
        int pageSize = size != null && size > 0 ? Math.min(size, 100) : 20;

        // Query audit_events for this case
        LambdaQueryWrapper<AuditEventEntity> wrapper = new LambdaQueryWrapper<AuditEventEntity>()
            .eq(AuditEventEntity::getTenantId, tenantId)
            .in(AuditEventEntity::getActionCode, TIMELINE_ACTIONS)
            .orderByDesc(AuditEventEntity::getCreatedAt)
            .last("LIMIT " + pageSize + " OFFSET " + ((pageNum - 1) * pageSize));

        if (type != null && !type.isBlank()) {
            wrapper.eq(AuditEventEntity::getActionCode, type);
        }
        if (from != null) {
            wrapper.ge(AuditEventEntity::getCreatedAt, from);
        }
        if (to != null) {
            wrapper.le(AuditEventEntity::getCreatedAt, to);
        }

        List<AuditEventEntity> events = auditEventMapper.selectList(wrapper);

        // Filter to only those related to the requested caseId
        List<TimelineEventDTO> results = new ArrayList<>();
        for (AuditEventEntity e : events) {
            String eventCaseId = extractCaseId(e);
            if (!caseId.equals(eventCaseId)) continue;

            Map<String, Object> extra = parseExtraJson(e.getExtraJson());
            boolean sensitive = Boolean.TRUE.equals(extra.get("sensitive"));

            String title = ACTION_TITLES.getOrDefault(e.getActionCode(), e.getActionCode());
            String summary = e.getReason();
            Object displayExtra = extra;

            if (sensitive && !canViewSensitive) {
                summary = "***（敏感内容，无权查看）***";
                displayExtra = Map.of("sensitive", true, "redacted", true);
            }

            results.add(new TimelineEventDTO(
                e.getId(), caseId, e.getActionCode(), title, summary,
                e.getTargetType(), e.getTargetId(), e.getActorUserId(),
                e.getActorUserId(), // operatorName = userId for now
                e.getCreatedAt(), sensitive, displayExtra
            ));
        }

        auditService.log("TIMELINE_VIEW", "CASE", caseId, "SUCCESS",
            String.format("{\"page\":%d,\"size\":%d,\"count\":%d}", pageNum, pageSize, results.size()));

        return results;
    }

    @Transactional(readOnly = true)
    public TimelineDetailDTO getTimelineEvent(String caseId, String eventId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        boolean canViewSensitive = permissionService.hasPermission(userId, "timeline.view_sensitive");

        AuditEventEntity e = auditEventMapper.selectById(eventId);
        if (e == null || !e.getTenantId().equals(tenantId)) {
            throw new ResourceNotFoundException("Timeline event not found: " + eventId);
        }

        // Verify case association
        String eventCaseId = extractCaseId(e);
        if (!caseId.equals(eventCaseId)) {
            throw new ResourceNotFoundException("Timeline event not found for case: " + caseId);
        }

        Map<String, Object> extra = parseExtraJson(e.getExtraJson());
        boolean sensitive = Boolean.TRUE.equals(extra.get("sensitive"));

        String title = ACTION_TITLES.getOrDefault(e.getActionCode(), e.getActionCode());
        String summary = e.getReason();
        Object displayExtra = extra;

        if (sensitive && !canViewSensitive) {
            summary = "***（敏感内容，无权查看）***";
            displayExtra = Map.of("sensitive", true, "redacted", true);
        }

        auditService.log("TIMELINE_EVENT_VIEW", "AUDIT_EVENT", eventId, "SUCCESS",
            String.format("{\"caseId\":\"%s\",\"eventType\":\"%s\"}", caseId, e.getActionCode()));

        return new TimelineDetailDTO(
            e.getId(), caseId, e.getActionCode(), title, summary,
            e.getTargetType(), e.getTargetId(), e.getActorUserId(),
            e.getActorUserId(), e.getCreatedAt(), sensitive, displayExtra,
            e.getRequestId(), e.getResultCode()
        );
    }

    /**
     * Extract caseId from an audit event:
     * - If target_type is CASE → target_id IS the caseId
     * - Otherwise → parse extra_json and look for caseId field
     */
    private String extractCaseId(AuditEventEntity e) {
        if ("CASE".equals(e.getTargetType())) {
            return e.getTargetId();
        }
        Map<String, Object> extra = parseExtraJson(e.getExtraJson());
        Object caseIdVal = extra.get("caseId");
        return caseIdVal != null ? caseIdVal.toString() : null;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> parseExtraJson(String json) {
        if (json == null || json.isBlank() || "{}".equals(json)) {
            return Collections.emptyMap();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<Map<String, Object>>() {});
        } catch (Exception ex) {
            log.warn("Failed to parse extra_json: {}", json, ex);
            return Collections.emptyMap();
        }
    }
}
