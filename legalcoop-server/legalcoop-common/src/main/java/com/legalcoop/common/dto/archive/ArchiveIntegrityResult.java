package com.legalcoop.common.dto.archive;

public record ArchiveIntegrityResult(
    String snapshotId, boolean intact, int totalFiles, int verifiedFiles,
    int mismatchFiles, String manifestSha256, String computedSha256
) {}
