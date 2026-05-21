package com.legalcoop.common.dto.files;

public record FileCompleteRequest(
    String fileId,
    String etag,
    Long size,
    String status
) {}
