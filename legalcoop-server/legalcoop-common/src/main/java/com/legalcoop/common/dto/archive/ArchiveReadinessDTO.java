package com.legalcoop.common.dto.archive;
import java.time.OffsetDateTime;
import java.util.List;
public record ArchiveReadinessDTO(
    String caseId, boolean canArchive, String archiveStatus,
    List<ChecklistItem> checklist, List<String> blockers, OffsetDateTime generatedAt
) {
    public record ChecklistItem(String code, String title, boolean passed, String message) {}
}
