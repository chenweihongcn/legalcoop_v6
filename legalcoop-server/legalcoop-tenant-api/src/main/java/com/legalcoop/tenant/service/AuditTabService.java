package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.common.dto.audit.AuditDetailDTO;
import com.legalcoop.common.dto.audit.AuditListItemDTO;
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
 * AuditTabService — renders audit_events into the case audit ledger.
 *
 * Summary generation strategy:
 *   1. Use `reason` if present (human-readable action description stored at write time)
 *   2. Fall back to ACTION_LABELS[action_code] + target_type:target_id
 *   3. Never expose raw extra_json as the summary
 *
 * Anti-recursion: AUDIT_LIST_VIEW / AUDIT_DETAIL_VIEW actions are excluded from
 * the audit list query to prevent infinite log inflation.
 */
@Service
public class AuditTabService {

    private static final Logger log = LoggerFactory.getLogger(AuditTabService.class);
    private static final ObjectMapper objectMapper = new ObjectMapper();

    private static final Set<String> SELF_AUDIT_ACTIONS = Set.of("AUDIT_LIST_VIEW", "AUDIT_DETAIL_VIEW");

    private static final Map<String, String> ACTION_LABELS = Map.ofEntries(
        Map.entry("CASE_CREATED", "创建案件"),
        Map.entry("CASE_VIEW", "查看案件"),
        Map.entry("GRAPH_VIEW", "查看穿透图谱"),
        Map.entry("GRAPH_EXPAND", "展开图谱节点"),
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
        Map.entry("FILE_PRESIGN_DOWNLOAD", "下载文件"),
        Map.entry("TASK_CREATE", "新建任务"),
        Map.entry("TASK_UPDATE", "更新任务"),
        Map.entry("ALERT_VIEW", "查看预警"),
        Map.entry("TIMELINE_VIEW", "查看时间线"),
        Map.entry("TIMELINE_EVENT_VIEW", "查看活动详情")
    );

    private final AuditEventMapper auditEventMapper;
    private final CaseMapper caseMapper;
    private final AuditService auditService;

    public AuditTabService(AuditEventMapper auditEventMapper, CaseMapper caseMapper, AuditService auditService) {
        this.auditEventMapper = auditEventMapper;
        this.caseMapper = caseMapper;
        this.auditService = auditService;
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
    public List<AuditListItemDTO> listAuditEvents(String caseId, String actionCode, String operatorId,
                                                    String resultCode, OffsetDateTime from, OffsetDateTime to,
                                                    Integer page, Integer size) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        int pageNum = page != null && page > 0 ? page : 1;
        int pageSize = size != null && size > 0 ? Math.min(size, 100) : 20;

        LambdaQueryWrapper<AuditEventEntity> w = new LambdaQueryWrapper<AuditEventEntity>()
            .eq(AuditEventEntity::getTenantId, tenantId)
            .notIn(AuditEventEntity::getActionCode, SELF_AUDIT_ACTIONS)
            .orderByDesc(AuditEventEntity::getCreatedAt)
            .last("LIMIT " + pageSize + " OFFSET " + ((pageNum - 1) * pageSize));

        if (actionCode != null && !actionCode.isBlank()) w.eq(AuditEventEntity::getActionCode, actionCode);
        if (operatorId != null && !operatorId.isBlank()) w.eq(AuditEventEntity::getActorUserId, operatorId);
        if (resultCode != null && !resultCode.isBlank()) w.eq(AuditEventEntity::getResultCode, resultCode);
        if (from != null) w.ge(AuditEventEntity::getCreatedAt, from);
        if (to != null) w.le(AuditEventEntity::getCreatedAt, to);

        List<AuditEventEntity> events = auditEventMapper.selectList(w);

        // Filter to case-related events
        List<AuditListItemDTO> results = new ArrayList<>();
        for (AuditEventEntity e : events) {
            String eventCaseId = extractCaseId(e);
            if (!caseId.equals(eventCaseId)) continue;

            results.add(new AuditListItemDTO(
                e.getId(), caseId, e.getActionCode(), e.getTargetType(), e.getTargetId(),
                e.getActorUserId(), e.getActorUserId(), e.getResultCode(), e.getRequestId(),
                e.getCreatedAt(), generateSummary(e)
            ));
        }

        // Record self-audit (minimal, non-recursive)
        auditService.log("AUDIT_LIST_VIEW", "CASE", caseId, "SUCCESS",
            String.format("{\"count\":%d}", results.size()));

        return results;
    }

    @Transactional(readOnly = true)
    public AuditDetailDTO getAuditDetail(String caseId, String auditId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        AuditEventEntity e = auditEventMapper.selectById(auditId);
        if (e == null || !e.getTenantId().equals(tenantId)) {
            throw new ResourceNotFoundException("Audit event not found: " + auditId);
        }

        String eventCaseId = extractCaseId(e);
        if (!caseId.equals(eventCaseId)) {
            throw new ResourceNotFoundException("Audit event not found for case: " + caseId);
        }

        Object detailJson = parseExtraJson(e.getExtraJson());

        auditService.log("AUDIT_DETAIL_VIEW", "AUDIT_EVENT", auditId, "SUCCESS", null);

        return new AuditDetailDTO(
            e.getId(), caseId, e.getActionCode(), e.getTargetType(), e.getTargetId(),
            e.getActorUserId(), e.getActorUserId(), e.getResultCode(), e.getRequestId(),
            e.getCreatedAt(), generateSummary(e), detailJson, e.getActorRoleCode()
        );
    }

    /**
     * Generate human-readable summary:
     * 1. If reason is present → use it
     * 2. Otherwise → ACTION_LABEL + " [targetType:targetId]"
     */
    private String generateSummary(AuditEventEntity e) {
        if (e.getReason() != null && !e.getReason().isBlank()) {
            return e.getReason();
        }
        String label = ACTION_LABELS.getOrDefault(e.getActionCode(), e.getActionCode());
        if (e.getTargetId() != null) {
            return label + " [" + e.getTargetType() + ":" + e.getTargetId() + "]";
        }
        return label;
    }

    private String extractCaseId(AuditEventEntity e) {
        if ("CASE".equals(e.getTargetType())) return e.getTargetId();
        Map<String, Object> extra = parseExtraJsonMap(e.getExtraJson());
        Object caseIdVal = extra.get("caseId");
        return caseIdVal != null ? caseIdVal.toString() : null;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> parseExtraJsonMap(String json) {
        if (json == null || json.isBlank() || "{}".equals(json)) return Collections.emptyMap();
        try { return objectMapper.readValue(json, new TypeReference<Map<String, Object>>() {}); }
        catch (Exception ex) { return Collections.emptyMap(); }
    }

    private Object parseExtraJson(String json) {
        if (json == null || json.isBlank() || "{}".equals(json)) return null;
        try { return objectMapper.readValue(json, new TypeReference<Map<String, Object>>() {}); }
        catch (Exception ex) { return json; }
    }
}
