package com.legalcoop.common.dto.archive;

import java.util.List;

public record ArchiveSnapshotListDTO(
    List<ArchiveSnapshotDTO> items, long total
) {}
