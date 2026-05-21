package com.legalcoop.common.dto.archive;
import java.time.OffsetDateTime;
public record RetrospectiveDTO(
    String caseId, String outcome, String lessonsLearned,
    String nextActions, String updatedBy, OffsetDateTime updatedAt
) {}
