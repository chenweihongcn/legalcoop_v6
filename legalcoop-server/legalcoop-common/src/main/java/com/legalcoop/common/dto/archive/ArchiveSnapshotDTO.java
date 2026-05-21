package com.legalcoop.common.dto.archive;

import java.time.OffsetDateTime;
import java.util.List;

public record ArchiveSnapshotDTO(
    String id, String caseId, String archiveName, String archiveType,
    String processStage, String status,
    List<ManifestFileItem> fileManifest, CompletenessInfo completeness,
    String compiledPdfFileId, long totalSizeBytes, String manifestSha256,
    int retentionYears, OffsetDateTime retentionExpires,
    boolean sealed, OffsetDateTime sealedAt, String sealedBy,
    String remark, String createdBy, OffsetDateTime createdAt
) {
    public record ManifestFileItem(
        String docId, String title, String docType, String section,
        String fileId, String sha256, long size, OffsetDateTime snapshotAt
    ) {}

    public record CompletenessInfo(int total, int included, List<String> missing, int score) {}
}
