package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.common.dto.archive.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.*;
import com.legalcoop.persistence.mapper.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class ArchiveSnapshotService {

    private final ArchiveSnapshotMapper snapshotMapper;
    private final DocumentMapper documentMapper;
    private final FileMapper fileMapper;
    private final CaseMapper caseMapper;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public ArchiveSnapshotService(ArchiveSnapshotMapper snapshotMapper, DocumentMapper documentMapper,
                                  FileMapper fileMapper, CaseMapper caseMapper,
                                  AuditService auditService, ObjectMapper objectMapper) {
        this.snapshotMapper = snapshotMapper;
        this.documentMapper = documentMapper;
        this.fileMapper = fileMapper;
        this.caseMapper = caseMapper;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    // ═══ List snapshots for a case ═══
    @Transactional(readOnly = true)
    public ArchiveSnapshotListDTO listSnapshots(String caseId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        List<ArchiveSnapshotEntity> entities = snapshotMapper.selectList(
            new LambdaQueryWrapper<ArchiveSnapshotEntity>()
                .eq(ArchiveSnapshotEntity::getTenantId, tenantId)
                .eq(ArchiveSnapshotEntity::getCaseId, caseId)
                .orderByDesc(ArchiveSnapshotEntity::getCreatedAt));

        List<ArchiveSnapshotDTO> items = entities.stream().map(this::toDTO).toList();
        return new ArchiveSnapshotListDTO(items, items.size());
    }

    // ═══ List all snapshots across cases (global) ═══
    @Transactional(readOnly = true)
    public ArchiveSnapshotListDTO listAllSnapshots(String type, String status) {
        String tenantId = TenantContextHolder.getTenantId();

        LambdaQueryWrapper<ArchiveSnapshotEntity> wrapper = new LambdaQueryWrapper<ArchiveSnapshotEntity>()
            .eq(ArchiveSnapshotEntity::getTenantId, tenantId);
        if (type != null && !type.isBlank()) wrapper.eq(ArchiveSnapshotEntity::getArchiveType, type);
        if (status != null && !status.isBlank()) {
            if ("SEALED".equals(status)) wrapper.eq(ArchiveSnapshotEntity::getSealed, true);
            else wrapper.eq(ArchiveSnapshotEntity::getStatus, status);
        }
        wrapper.orderByDesc(ArchiveSnapshotEntity::getCreatedAt);

        List<ArchiveSnapshotEntity> entities = snapshotMapper.selectList(wrapper);
        List<ArchiveSnapshotDTO> items = entities.stream().map(this::toDTO).toList();
        return new ArchiveSnapshotListDTO(items, items.size());
    }

    // ═══ Get single snapshot ═══
    @Transactional(readOnly = true)
    public ArchiveSnapshotDTO getSnapshot(String caseId, String snapshotId) {
        return toDTO(requireSnapshot(caseId, snapshotId));
    }

    // ═══ Create snapshot ═══
    @Transactional
    public ArchiveSnapshotDTO createSnapshot(String caseId, CreateArchiveSnapshotRequest req) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        // Validate archive type
        if (!"STAGE".equals(req.archiveType()) && !"FINAL".equals(req.archiveType()))
            throw new IllegalStateException("归档类型仅支持 STAGE 或 FINAL");

        // If FINAL, check no existing unsealed FINAL
        if ("FINAL".equals(req.archiveType())) {
            long existingFinal = snapshotMapper.selectCount(
                new LambdaQueryWrapper<ArchiveSnapshotEntity>()
                    .eq(ArchiveSnapshotEntity::getTenantId, tenantId)
                    .eq(ArchiveSnapshotEntity::getCaseId, caseId)
                    .eq(ArchiveSnapshotEntity::getArchiveType, "FINAL")
                    .ne(ArchiveSnapshotEntity::getStatus, "FAILED"));
            if (existingFinal > 0)
                throw new IllegalStateException("案件已存在终局归档，不可重复创建");
        }

        // Load selected documents
        List<DocumentEntity> docs = documentMapper.selectList(
            new LambdaQueryWrapper<DocumentEntity>()
                .eq(DocumentEntity::getTenantId, tenantId)
                .eq(DocumentEntity::getCaseId, caseId)
                .in(DocumentEntity::getId, req.documentIds()));

        if (docs.isEmpty())
            throw new IllegalStateException("未找到可归档文档");

        // Build manifest
        List<ArchiveSnapshotDTO.ManifestFileItem> manifestItems = new ArrayList<>();
        long totalSize = 0;
        for (DocumentEntity doc : docs) {
            String sha256 = null;
            long size = 0;
            if (doc.getFileId() != null) {
                FileEntity file = fileMapper.selectById(doc.getFileId());
                if (file != null) {
                    sha256 = file.getSha256();
                    size = file.getFileSize() != null ? file.getFileSize() : 0;
                }
            }
            totalSize += size;
            manifestItems.add(new ArchiveSnapshotDTO.ManifestFileItem(
                doc.getId(), doc.getTitle(), doc.getDocumentType(),
                doc.getArchiveSection(), doc.getFileId(), sha256, size,
                OffsetDateTime.now()));
        }

        // Completeness: count total case docs vs included
        long totalDocs = documentMapper.selectCount(
            new LambdaQueryWrapper<DocumentEntity>()
                .eq(DocumentEntity::getTenantId, tenantId)
                .eq(DocumentEntity::getCaseId, caseId)
                .in(DocumentEntity::getStatus, List.of("FINALIZED", "ARCHIVED")));
        List<String> includedIds = docs.stream().map(DocumentEntity::getId).toList();

        // Find missing finalized docs not in selection
        List<DocumentEntity> allFinalized = documentMapper.selectList(
            new LambdaQueryWrapper<DocumentEntity>()
                .eq(DocumentEntity::getTenantId, tenantId)
                .eq(DocumentEntity::getCaseId, caseId)
                .in(DocumentEntity::getStatus, List.of("FINALIZED", "ARCHIVED")));
        List<String> missing = allFinalized.stream()
            .filter(d -> !includedIds.contains(d.getId()))
            .map(d -> d.getTitle() + " (" + d.getDocumentType() + ")")
            .toList();

        int score = totalDocs > 0 ? (int)(docs.size() * 100 / totalDocs) : 100;
        ArchiveSnapshotDTO.CompletenessInfo completeness =
            new ArchiveSnapshotDTO.CompletenessInfo((int) totalDocs, docs.size(), missing, score);

        // Compute manifest SHA-256
        String manifestJson;
        String manifestSha256;
        try {
            manifestJson = objectMapper.writeValueAsString(manifestItems);
            manifestSha256 = sha256Hex(manifestJson);
        } catch (Exception e) {
            throw new IllegalStateException("清单序列化失败", e);
        }

        // Build entity
        String id = "ASNAP-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        OffsetDateTime now = OffsetDateTime.now();

        ArchiveSnapshotEntity entity = new ArchiveSnapshotEntity();
        entity.setId(id);
        entity.setTenantId(tenantId);
        entity.setCaseId(caseId);
        entity.setArchiveName(req.archiveName());
        entity.setArchiveType(req.archiveType());
        entity.setProcessStage(req.processStage());
        entity.setStatus("COMPLETED");
        entity.setFileManifest(manifestJson);
        try {
            entity.setCompleteness(objectMapper.writeValueAsString(completeness));
        } catch (Exception e) {
            entity.setCompleteness("{}");
        }
        entity.setTotalSizeBytes(totalSize);
        entity.setManifestSha256(manifestSha256);
        entity.setRetentionYears(req.retentionYears() > 0 ? req.retentionYears() : 10);
        entity.setRetentionExpires(now.plusYears(entity.getRetentionYears()));
        entity.setSealed(false);
        entity.setRemark(req.remark());
        entity.setCreatedBy(userId);
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);

        snapshotMapper.insert(entity);

        auditService.log("ARCHIVE_SNAPSHOT_CREATE", "ARCHIVE_SNAPSHOT", id, "SUCCESS",
            String.format("{\"type\":\"%s\",\"files\":%d,\"size\":%d}", req.archiveType(), docs.size(), totalSize));

        return toDTO(entity);
    }

    // ═══ Seal snapshot (immutable lock) ═══
    @Transactional
    public ArchiveSnapshotDTO sealSnapshot(String caseId, String snapshotId, SealArchiveRequest req) {
        ArchiveSnapshotEntity entity = requireSnapshot(caseId, snapshotId);

        if (Boolean.TRUE.equals(entity.getSealed()))
            throw new IllegalStateException("该归档已封存");
        if (!"COMPLETED".equals(entity.getStatus()))
            throw new IllegalStateException("仅 COMPLETED 状态的归档可封存");

        String userId = TenantContextHolder.getUserId();
        OffsetDateTime now = OffsetDateTime.now();
        entity.setSealed(true);
        entity.setSealedAt(now);
        entity.setSealedBy(userId);
        entity.setUpdatedAt(now);
        if (req != null && req.reason() != null) {
            entity.setRemark((entity.getRemark() != null ? entity.getRemark() + "\n" : "") + "封存: " + req.reason());
        }
        snapshotMapper.updateById(entity);

        auditService.log("ARCHIVE_SNAPSHOT_SEAL", "ARCHIVE_SNAPSHOT", snapshotId, "SUCCESS",
            String.format("{\"sealedBy\":\"%s\"}", userId));

        return toDTO(entity);
    }

    // ═══ Verify integrity ═══
    @Transactional(readOnly = true)
    public ArchiveIntegrityResult verifyIntegrity(String caseId, String snapshotId) {
        ArchiveSnapshotEntity entity = requireSnapshot(caseId, snapshotId);

        // Re-compute manifest SHA-256
        String computedSha256 = sha256Hex(entity.getFileManifest());
        boolean manifestOk = Objects.equals(entity.getManifestSha256(), computedSha256);

        // Verify each file still has matching SHA-256
        List<ArchiveSnapshotDTO.ManifestFileItem> manifest = parseManifest(entity.getFileManifest());
        int totalFiles = manifest.size();
        int verified = 0;
        int mismatch = 0;

        for (var item : manifest) {
            if (item.fileId() == null) { verified++; continue; }
            FileEntity file = fileMapper.selectById(item.fileId());
            if (file != null && Objects.equals(file.getSha256(), item.sha256())) {
                verified++;
            } else {
                mismatch++;
            }
        }

        boolean intact = manifestOk && mismatch == 0;

        auditService.log("ARCHIVE_SNAPSHOT_VERIFY", "ARCHIVE_SNAPSHOT", snapshotId,
            intact ? "SUCCESS" : "WARNING",
            String.format("{\"intact\":%s,\"mismatch\":%d}", intact, mismatch));

        return new ArchiveIntegrityResult(snapshotId, intact, totalFiles, verified,
            mismatch, entity.getManifestSha256(), computedSha256);
    }

    // ═══ Archive suggestion (smart recommendation) ═══
    @Transactional(readOnly = true)
    public ArchiveSuggestionDTO getSuggestion(String caseId) {
        CaseEntity caseEntity = requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        // Conditions that trigger suggestion
        String currentStage = caseEntity.getProcessStage();
        String archiveStatus = caseEntity.getArchiveStatus();

        // Count finalized documents needing archive
        List<DocumentEntity> finalized = documentMapper.selectList(
            new LambdaQueryWrapper<DocumentEntity>()
                .eq(DocumentEntity::getTenantId, tenantId)
                .eq(DocumentEntity::getCaseId, caseId)
                .in(DocumentEntity::getStatus, List.of("FINALIZED", "ARCHIVED")));

        if (finalized.isEmpty()) {
            return new ArchiveSuggestionDTO(false, "暂无已定稿文档", null, null, List.of(), 0);
        }

        // Check existing snapshots
        long existingSnapshots = snapshotMapper.selectCount(
            new LambdaQueryWrapper<ArchiveSnapshotEntity>()
                .eq(ArchiveSnapshotEntity::getTenantId, tenantId)
                .eq(ArchiveSnapshotEntity::getCaseId, caseId));

        // Already archived case → suggest FINAL if no FINAL snapshot
        if ("ARCHIVED".equals(archiveStatus)) {
            long finalCount = snapshotMapper.selectCount(
                new LambdaQueryWrapper<ArchiveSnapshotEntity>()
                    .eq(ArchiveSnapshotEntity::getTenantId, tenantId)
                    .eq(ArchiveSnapshotEntity::getCaseId, caseId)
                    .eq(ArchiveSnapshotEntity::getArchiveType, "FINAL"));
            if (finalCount == 0) {
                return new ArchiveSuggestionDTO(true, "案件已归档但未生成终局文档归档包，建议立即创建",
                    "FINAL", currentStage,
                    finalized.stream().map(DocumentEntity::getId).toList(),
                    100);
            }
        }

        // Threshold: >5 finalized docs and no snapshot → suggest
        if (finalized.size() >= 5 && existingSnapshots == 0) {
            return new ArchiveSuggestionDTO(true,
                "已有 " + finalized.size() + " 份定稿文档，建议创建阶段归档",
                "STAGE", currentStage,
                finalized.stream().map(DocumentEntity::getId).toList(),
                finalized.size() * 10);
        }

        return new ArchiveSuggestionDTO(false, "暂无归档建议", null, currentStage, List.of(), 0);
    }

    // ═══ Statistics for report integration ═══
    @Transactional(readOnly = true)
    public Map<String, Object> getStatistics(String caseId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        List<ArchiveSnapshotEntity> all = snapshotMapper.selectList(
            new LambdaQueryWrapper<ArchiveSnapshotEntity>()
                .eq(ArchiveSnapshotEntity::getTenantId, tenantId)
                .eq(ArchiveSnapshotEntity::getCaseId, caseId));

        long totalSizeBytes = all.stream().mapToLong(e -> e.getTotalSizeBytes() != null ? e.getTotalSizeBytes() : 0).sum();
        long sealedCount = all.stream().filter(e -> Boolean.TRUE.equals(e.getSealed())).count();
        long stageCount = all.stream().filter(e -> "STAGE".equals(e.getArchiveType())).count();
        long finalCount = all.stream().filter(e -> "FINAL".equals(e.getArchiveType())).count();

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalSnapshots", all.size());
        stats.put("stageSnapshots", stageCount);
        stats.put("finalSnapshots", finalCount);
        stats.put("sealedSnapshots", sealedCount);
        stats.put("totalSizeBytes", totalSizeBytes);
        stats.put("totalSizeMB", String.format("%.2f", totalSizeBytes / (1024.0 * 1024.0)));
        return stats;
    }

    // ═══ Helpers ═══
    private CaseEntity requireCase(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null || !c.getTenantId().equals(tenantId))
            throw new ResourceNotFoundException("Case not found: " + caseId);
        return c;
    }

    private ArchiveSnapshotEntity requireSnapshot(String caseId, String snapshotId) {
        String tenantId = TenantContextHolder.getTenantId();
        ArchiveSnapshotEntity entity = snapshotMapper.selectById(snapshotId);
        if (entity == null || !entity.getTenantId().equals(tenantId) || !entity.getCaseId().equals(caseId))
            throw new ResourceNotFoundException("Archive snapshot not found: " + snapshotId);
        return entity;
    }

    private ArchiveSnapshotDTO toDTO(ArchiveSnapshotEntity e) {
        List<ArchiveSnapshotDTO.ManifestFileItem> manifest = parseManifest(e.getFileManifest());
        ArchiveSnapshotDTO.CompletenessInfo completeness;
        try {
            completeness = objectMapper.readValue(e.getCompleteness(), ArchiveSnapshotDTO.CompletenessInfo.class);
        } catch (Exception ex) {
            completeness = new ArchiveSnapshotDTO.CompletenessInfo(0, 0, List.of(), 0);
        }
        return new ArchiveSnapshotDTO(
            e.getId(), e.getCaseId(), e.getArchiveName(), e.getArchiveType(),
            e.getProcessStage(), e.getStatus(), manifest, completeness,
            e.getCompiledPdfFileId(), e.getTotalSizeBytes() != null ? e.getTotalSizeBytes() : 0,
            e.getManifestSha256(), e.getRetentionYears() != null ? e.getRetentionYears() : 10,
            e.getRetentionExpires(), Boolean.TRUE.equals(e.getSealed()),
            e.getSealedAt(), e.getSealedBy(), e.getRemark(), e.getCreatedBy(), e.getCreatedAt());
    }

    private List<ArchiveSnapshotDTO.ManifestFileItem> parseManifest(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }
}
