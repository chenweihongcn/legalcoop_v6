package com.legalcoop.common.dto.archive;

import java.util.List;

public record ArchiveSuggestionDTO(
    boolean shouldArchive, String reason, String suggestedType,
    String suggestedStage, List<String> candidateDocIds, int completenessScore
) {}
