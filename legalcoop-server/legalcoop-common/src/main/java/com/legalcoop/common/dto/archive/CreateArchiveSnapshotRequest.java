package com.legalcoop.common.dto.archive;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CreateArchiveSnapshotRequest(
    @NotBlank @Size(max = 200) String archiveName,
    @NotBlank String archiveType,
    String processStage,
    @NotEmpty List<String> documentIds,
    int retentionYears,
    String remark
) {}
