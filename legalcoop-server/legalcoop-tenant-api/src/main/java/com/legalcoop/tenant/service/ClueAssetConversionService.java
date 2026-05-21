package com.legalcoop.tenant.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.common.dto.assets.AssetCreateReq;
import com.legalcoop.common.dto.assets.AssetDetailDTO;
import com.legalcoop.common.dto.cases.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class ClueAssetConversionService {

    private static final Set<String> VALID_MODES = Set.of("NEW_ASSET", "LINK_EXISTING", "SPLIT");
    private static final Set<String> CONVERTIBLE_STATUSES = Set.of("CONFIRMED", "VERIFIED");

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final AssetService assetService;

    public ClueAssetConversionService(JdbcTemplate jdbcTemplate, ObjectMapper objectMapper, AssetService assetService) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
        this.assetService = assetService;
    }

    @Transactional
    public ClueConvertResultDTO convert(String caseId, ClueConvertRequest req) {
        String tenantId = TenantContextHolder.getTenantId();
        String operatorId = TenantContextHolder.getUserId();

        requireCase(caseId, tenantId);

        String mode = normalize(req.mode());
        if (!VALID_MODES.contains(mode)) {
            throw new IllegalArgumentException("Invalid mode: " + req.mode());
        }

        List<String> clueIds = sanitizeIds(req.clueIds());
        if (clueIds.isEmpty()) {
            throw new IllegalArgumentException("clueIds is required");
        }
        ensureCluesConvertible(caseId, tenantId, clueIds);

        List<String> targetAssetIds = new ArrayList<>();
        int linkedCount = 0;
        String linkType = normalizeBlankTo(req.linkType(), "DERIVED");

        if ("LINK_EXISTING".equals(mode)) {
            String targetAssetId = requireNotBlank(req.targetAssetId(), "targetAssetId");
            ensureAssetInCase(caseId, tenantId, targetAssetId);
            targetAssetIds.add(targetAssetId);
            for (String clueId : clueIds) {
                linkedCount += insertLink(tenantId, caseId, clueId, targetAssetId, linkType,
                    req.confidenceScore(), req.relationNote(), operatorId);
            }
        } else {
            List<AssetCreateReq> assets = req.newAssets() != null ? req.newAssets() : List.of();
            if (assets.isEmpty()) {
                throw new IllegalArgumentException("newAssets is required for mode " + mode);
            }
            for (AssetCreateReq raw : assets) {
                String assetCaseId = (raw.caseId() != null && !raw.caseId().isBlank()) ? raw.caseId() : caseId;
                AssetCreateReq normalized = new AssetCreateReq(
                    assetCaseId,
                    raw.subjectId(),
                    raw.assetName(),
                    raw.level1Code(),
                    raw.level2Code(),
                    raw.level3Code(),
                    raw.ownershipStatus(),
                    raw.controlStatus(),
                    raw.clueReliability(),
                    raw.liquidityLevel(),
                    raw.disposalPriority(),
                    raw.estimatedValue(),
                    raw.currency(),
                    raw.sourceChannel(),
                    raw.sourceNote(),
                    raw.propertyDescription(),
                    raw.rightsBasis(),
                    raw.holderName(),
                    raw.holderIdNo(),
                    raw.relatedPlatformName(),
                    raw.relatedAccountIdentifier(),
                    raw.extData()
                );
                AssetDetailDTO created = assetService.createAsset(normalized);
                targetAssetIds.add(created.id());
            }

            if ("NEW_ASSET".equals(mode)) {
                // NEW_ASSET: 每条线索关联到每个新财产，支持多线索 -> 单/多财产
                for (String clueId : clueIds) {
                    for (String assetId : targetAssetIds) {
                        linkedCount += insertLink(tenantId, caseId, clueId, assetId, linkType,
                            req.confidenceScore(), req.relationNote(), operatorId);
                    }
                }
            } else {
                // SPLIT: 单线索拆分成多财产；若传多线索，按同样笛卡尔方式处理
                for (String clueId : clueIds) {
                    for (String assetId : targetAssetIds) {
                        linkedCount += insertLink(tenantId, caseId, clueId, assetId, "DERIVED",
                            req.confidenceScore(), req.relationNote(), operatorId);
                    }
                }
            }
        }

        String conversionNo = "CCV-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String eventId = UUID.randomUUID().toString();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.clue_conversion_events " +
            "(id, tenant_id, case_id, conversion_no, source_clue_ids, target_asset_ids, mode, reason, evidence_snapshot, operator_id) " +
            "VALUES (?::uuid, ?, ?, ?, ?::jsonb, ?::jsonb, ?, ?, ?::jsonb, ?)",
            eventId, tenantId, caseId, conversionNo,
            toJson(clueIds), toJson(targetAssetIds), mode, req.reason(), toJson(req.evidenceSnapshot()), operatorId
        );

        return new ClueConvertResultDTO(eventId, conversionNo, mode, clueIds, targetAssetIds, linkedCount);
    }

    @Transactional
    public ClueConvertResultDTO linkCluesToAsset(String caseId, String assetId, AssetLinkCluesRequest req) {
        String tenantId = TenantContextHolder.getTenantId();
        String operatorId = TenantContextHolder.getUserId();

        requireCase(caseId, tenantId);
        ensureAssetInCase(caseId, tenantId, assetId);

        List<String> clueIds = sanitizeIds(req.clueIds());
        if (clueIds.isEmpty()) {
            throw new IllegalArgumentException("clueIds is required");
        }
        ensureCluesConvertible(caseId, tenantId, clueIds);

        int linkedCount = 0;
        String linkType = normalizeBlankTo(req.linkType(), "MANUAL");
        for (String clueId : clueIds) {
            linkedCount += insertLink(tenantId, caseId, clueId, assetId, linkType,
                req.confidenceScore(), req.relationNote(), operatorId);
        }

        String conversionNo = "CCV-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String eventId = UUID.randomUUID().toString();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.clue_conversion_events " +
            "(id, tenant_id, case_id, conversion_no, source_clue_ids, target_asset_ids, mode, reason, evidence_snapshot, operator_id) " +
            "VALUES (?::uuid, ?, ?, ?, ?::jsonb, ?::jsonb, 'LINK_EXISTING', ?, ?::jsonb, ?)",
            eventId, tenantId, caseId, conversionNo,
            toJson(clueIds), toJson(List.of(assetId)), req.reason(), toJson(req.evidenceSnapshot()), operatorId
        );

        return new ClueConvertResultDTO(eventId, conversionNo, "LINK_EXISTING", clueIds, List.of(assetId), linkedCount);
    }

    @Transactional(readOnly = true)
    public List<ClueAssetLinkDTO> listLinkedAssets(String caseId, String clueId) {
        String tenantId = TenantContextHolder.getTenantId();
        requireCase(caseId, tenantId);

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT l.clue_id, c.title AS clue_title, l.asset_id::text AS asset_id, a.asset_name, " +
            "l.link_type, l.confidence_score, l.relation_note, l.created_at " +
            "FROM tenant_app.clue_asset_links l " +
            "JOIN tenant_app.asset_clues c ON c.id = l.clue_id AND c.tenant_id = l.tenant_id " +
            "JOIN tenant_app.case_assets a ON a.id = l.asset_id AND a.tenant_id = l.tenant_id " +
            "WHERE l.tenant_id = ? AND l.case_id = ? AND l.clue_id = ? " +
            "ORDER BY l.created_at DESC",
            tenantId, caseId, clueId
        );
        return rows.stream().map(this::toLinkDto).toList();
    }

    @Transactional(readOnly = true)
    public List<ClueAssetLinkDTO> listLinkedClues(String caseId, String assetId) {
        String tenantId = TenantContextHolder.getTenantId();
        requireCase(caseId, tenantId);
        ensureAssetInCase(caseId, tenantId, assetId);

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT l.clue_id, c.title AS clue_title, l.asset_id::text AS asset_id, a.asset_name, " +
            "l.link_type, l.confidence_score, l.relation_note, l.created_at " +
            "FROM tenant_app.clue_asset_links l " +
            "JOIN tenant_app.asset_clues c ON c.id = l.clue_id AND c.tenant_id = l.tenant_id " +
            "JOIN tenant_app.case_assets a ON a.id = l.asset_id AND a.tenant_id = l.tenant_id " +
            "WHERE l.tenant_id = ? AND l.case_id = ? AND l.asset_id = ?::uuid " +
            "ORDER BY l.created_at DESC",
            tenantId, caseId, assetId
        );
        return rows.stream().map(this::toLinkDto).toList();
    }

    private int insertLink(String tenantId, String caseId, String clueId, String assetId, String linkType,
                           BigDecimal confidenceScore, String relationNote, String createdBy) {
        return jdbcTemplate.update(
            "INSERT INTO tenant_app.clue_asset_links " +
            "(id, tenant_id, case_id, clue_id, asset_id, link_type, confidence_score, relation_note, created_by) " +
            "VALUES (?::uuid, ?, ?, ?, ?::uuid, ?, ?, ?, ?) " +
            "ON CONFLICT (tenant_id, clue_id, asset_id) DO NOTHING",
            UUID.randomUUID().toString(), tenantId, caseId, clueId, assetId, linkType, confidenceScore, relationNote, createdBy
        );
    }

    private void requireCase(String caseId, String tenantId) {
        Long cnt = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE id = ? AND tenant_id = ?",
            Long.class, caseId, tenantId
        );
        if (cnt == null || cnt == 0) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
    }

    private void ensureAssetInCase(String caseId, String tenantId, String assetId) {
        Long cnt = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.case_assets WHERE id = ?::uuid AND tenant_id = ? AND case_id::text = ? AND is_deleted = false",
            Long.class, assetId, tenantId, caseId
        );
        if (cnt == null || cnt == 0) {
            throw new ResourceNotFoundException("Asset not found: " + assetId);
        }
    }

    private void ensureCluesConvertible(String caseId, String tenantId, List<String> clueIds) {
        String placeholders = clueIds.stream().map(x -> "?").collect(Collectors.joining(","));
        List<Object> params = new ArrayList<>();
        params.add(tenantId);
        params.add(caseId);
        params.addAll(clueIds);

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, verification_status FROM tenant_app.asset_clues " +
            "WHERE tenant_id = ? AND case_id = ? AND id IN (" + placeholders + ")",
            params.toArray()
        );

        if (rows.size() != clueIds.size()) {
            throw new ResourceNotFoundException("Some clues not found in current case");
        }

        for (Map<String, Object> row : rows) {
            String status = normalize((String) row.get("verification_status"));
            if (!CONVERTIBLE_STATUSES.contains(status)) {
                throw new IllegalArgumentException("Clue status is not convertible: " + row.get("id") + " (" + status + ")");
            }
        }
    }

    private static String normalize(String s) {
        return s == null ? "" : s.trim().toUpperCase(Locale.ROOT);
    }

    private static String normalizeBlankTo(String s, String defaultVal) {
        if (s == null || s.isBlank()) return defaultVal;
        return s.trim().toUpperCase(Locale.ROOT);
    }

    private static String requireNotBlank(String s, String field) {
        if (s == null || s.isBlank()) {
            throw new IllegalArgumentException(field + " is required");
        }
        return s.trim();
    }

    private static List<String> sanitizeIds(List<String> ids) {
        if (ids == null) return List.of();
        return ids.stream().filter(Objects::nonNull).map(String::trim).filter(s -> !s.isBlank()).distinct().toList();
    }

    private String toJson(Object o) {
        if (o == null) return "{}";
        try {
            return objectMapper.writeValueAsString(o);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Invalid json payload");
        }
    }

    private ClueAssetLinkDTO toLinkDto(Map<String, Object> r) {
        OffsetDateTime createdAt = (OffsetDateTime) r.get("created_at");
        return new ClueAssetLinkDTO(
            Objects.toString(r.get("clue_id"), null),
            Objects.toString(r.get("clue_title"), null),
            Objects.toString(r.get("asset_id"), null),
            Objects.toString(r.get("asset_name"), null),
            Objects.toString(r.get("link_type"), null),
            (BigDecimal) r.get("confidence_score"),
            Objects.toString(r.get("relation_note"), null),
            createdAt != null ? createdAt.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null
        );
    }
}
