package com.legalcoop.tenant.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.casecreate.dto.response.DraftDetailResp;
import com.legalcoop.tenant.domain.enums.CaseType;
import com.legalcoop.tenant.domain.enums.IntakeMode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class CaseDraftService {

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    public CaseDraftService(JdbcTemplate jdbcTemplate, ObjectMapper objectMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public DraftDetailResp createDraft(Map<String, Object> payload) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        String draftId = readString(payload, "draftId", null);
        if (draftId == null || draftId.isBlank()) {
            draftId = "CDR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        }

        CaseType caseType = normalizeCaseType(readString(payload, "caseType", null));
        IntakeMode intakeMode = normalizeIntakeMode(readString(payload, "intakeMode", null));
        long version = readLong(payload, "version", 0L);
        String stageOrMainItem = resolveStageOrMainItem(caseType, payload);
        String payloadJson = toJson(payload);

        String existingId = findExistingDraftId(draftId, tenantId, userId);
        if (existingId == null) {
            insertDraft(draftId, tenantId, userId, caseType, intakeMode, stageOrMainItem, payloadJson);
        } else {
            updateExistingDraft(existingId, tenantId, userId, caseType, intakeMode, stageOrMainItem, payloadJson, version);
        }

        return getDraftDetail(draftId);
    }

    @Transactional(readOnly = true)
    public DraftDetailResp getDraftDetail(String draftId) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, draft_no, case_type, intake_mode, stage_or_main_item, payload_json, version, updated_at " +
                "FROM tenant_app.case_intake_draft WHERE (id = ? OR draft_no = ?) AND tenant_id = ? AND last_edited_by = ? AND deleted = FALSE",
            draftId, draftId, tenantId, userId
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Draft not found: " + draftId);
        }

        Map<String, Object> row = rows.get(0);
        String draftNo = row.get("draft_no") == null ? String.valueOf(row.get("id")) : String.valueOf(row.get("draft_no"));
        return new DraftDetailResp(
            draftNo,
            CaseType.valueOf(String.valueOf(row.get("case_type"))),
            IntakeMode.valueOf(String.valueOf(row.get("intake_mode"))),
            row.get("stage_or_main_item") == null ? null : String.valueOf(row.get("stage_or_main_item")),
            parseJsonObject(String.valueOf(row.get("payload_json"))),
            toLong(row.get("version")),
            toOffsetDateTime((Timestamp) row.get("updated_at"))
        );
    }

    @Transactional
    public DraftDetailResp updateDraft(String draftId, Map<String, Object> payload) {
        Map<String, Object> merged = new LinkedHashMap<>(payload);
        merged.put("draftId", draftId);
        return createDraft(merged);
    }

    @Transactional
    public void deleteDraft(String draftId, Long version) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        if (version == null) {
            jdbcTemplate.update(
                "DELETE FROM tenant_app.case_intake_draft WHERE (id = ? OR draft_no = ?) AND tenant_id = ? AND last_edited_by = ? AND deleted = FALSE",
                draftId, draftId, tenantId, userId
            );
            return;
        }

        int deleted = jdbcTemplate.update(
            "DELETE FROM tenant_app.case_intake_draft WHERE (id = ? OR draft_no = ?) AND tenant_id = ? AND last_edited_by = ? AND version = ? AND deleted = FALSE",
            draftId, draftId, tenantId, userId, version
        );
        if (deleted == 0) {
            throw new IllegalStateException("draft version conflict or draft not found");
        }
    }

    private String findExistingDraftId(String draftId, String tenantId, String userId) {
        List<String> ids = jdbcTemplate.query(
            "SELECT id FROM tenant_app.case_intake_draft WHERE (id = ? OR draft_no = ?) AND tenant_id = ? AND last_edited_by = ? AND deleted = FALSE LIMIT 1",
            (rs, rowNum) -> rs.getString("id"),
            draftId, draftId, tenantId, userId
        );
        return ids.isEmpty() ? null : ids.get(0);
    }

    private void insertDraft(String draftId,
                             String tenantId,
                             String userId,
                             CaseType caseType,
                             IntakeMode intakeMode,
                             String stageOrMainItem,
                             String payloadJson) {
        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_intake_draft (id, draft_no, tenant_id, intake_mode, case_type, stage_or_main_item, payload_json, version, last_edited_by, last_edited_at, created_at, updated_at, deleted) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?::jsonb, 1, ?, NOW(), NOW(), NOW(), FALSE) " +
                "ON CONFLICT (id) DO NOTHING",
            draftId, draftId, tenantId, intakeMode.name(), caseType.name(), stageOrMainItem, payloadJson, userId
        );
    }

    private void updateExistingDraft(String draftId,
                                     String tenantId,
                                     String userId,
                                     CaseType caseType,
                                     IntakeMode intakeMode,
                                     String stageOrMainItem,
                                     String payloadJson,
                                     long requestVersion) {
        Long currentVersion = jdbcTemplate.queryForObject(
            "SELECT version FROM tenant_app.case_intake_draft WHERE id = ? AND tenant_id = ? AND last_edited_by = ? AND deleted = FALSE",
            Long.class,
            draftId, tenantId, userId
        );
        if (currentVersion == null) {
            throw new ResourceNotFoundException("Draft not found: " + draftId);
        }

        long expectedVersion = requestVersion <= 0 ? currentVersion : requestVersion;
        int updated = jdbcTemplate.update(
            "UPDATE tenant_app.case_intake_draft SET case_type = ?, intake_mode = ?, stage_or_main_item = ?, payload_json = ?::jsonb, " +
                "version = version + 1, last_edited_by = ?, last_edited_at = NOW(), updated_at = NOW() " +
                "WHERE id = ? AND tenant_id = ? AND last_edited_by = ? AND version = ? AND deleted = FALSE",
            caseType.name(), intakeMode.name(), stageOrMainItem, payloadJson, userId,
            draftId, tenantId, userId, expectedVersion
        );
        if (updated == 0) {
            throw new IllegalStateException("draft version conflict or draft not found");
        }
    }

    private String resolveStageOrMainItem(CaseType caseType, Map<String, Object> payload) {
        if (caseType == CaseType.FULL_PROCESS) {
            String stage = readString(payload, "processEntryStage", null);
            if (stage != null && !stage.isBlank()) {
                return stage.trim().toUpperCase(Locale.ROOT);
            }
            Object profile = payload.get("fullProcessProfile");
            if (profile instanceof Map<?, ?> raw) {
                Object selected = raw.get("processEntryStage");
                if (selected != null && !String.valueOf(selected).isBlank()) {
                    return String.valueOf(selected).trim().toUpperCase(Locale.ROOT);
                }
            }
            return null;
        }

        String mainItemCode = readString(payload, "mainItemCode", null);
        if (mainItemCode != null && !mainItemCode.isBlank()) {
            return mainItemCode.trim().toUpperCase(Locale.ROOT);
        }
        Object profile = payload.get("singleMatterProfile");
        if (profile instanceof Map<?, ?> raw) {
            Object selected = raw.get("mainItemCode");
            if (selected != null && !String.valueOf(selected).isBlank()) {
                return String.valueOf(selected).trim().toUpperCase(Locale.ROOT);
            }
        }
        return null;
    }

    private CaseType normalizeCaseType(String value) {
        String code = requireText(value, "caseType").toUpperCase(Locale.ROOT);
        return CaseType.valueOf(code);
    }

    private IntakeMode normalizeIntakeMode(String value) {
        String code = requireText(value, "intakeMode").toUpperCase(Locale.ROOT);
        return IntakeMode.valueOf(code);
    }

    private String requireText(String value, String field) {
        if (value == null || value.trim().isBlank()) {
            throw new IllegalArgumentException(field + " is required");
        }
        return value.trim();
    }

    private String readString(Map<String, Object> map, String key, String defaultValue) {
        if (map == null) {
            return defaultValue;
        }
        Object value = map.get(key);
        return value == null ? defaultValue : String.valueOf(value);
    }

    private long readLong(Map<String, Object> map, String key, long defaultValue) {
        String raw = readString(map, key, null);
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException e) {
            return defaultValue;
        }
    }

    private Map<String, Object> parseJsonObject(String json) {
        try {
            Object value = objectMapper.readValue(json, Object.class);
            if (value instanceof Map<?, ?> map) {
                Map<String, Object> out = new LinkedHashMap<>();
                for (Map.Entry<?, ?> entry : map.entrySet()) {
                    out.put(String.valueOf(entry.getKey()), entry.getValue());
                }
                return out;
            }
            return Map.of();
        } catch (Exception e) {
            return Map.of();
        }
    }

    private OffsetDateTime toOffsetDateTime(Timestamp ts) {
        return ts == null ? null : ts.toInstant().atOffset(ZoneOffset.UTC);
    }

    private Long toLong(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number n) {
            return n.longValue();
        }
        try {
            return Long.parseLong(String.valueOf(value));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("invalid json payload");
        }
    }

}
