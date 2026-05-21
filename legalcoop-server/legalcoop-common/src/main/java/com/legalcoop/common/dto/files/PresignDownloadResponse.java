package com.legalcoop.common.dto.files;

public record PresignDownloadResponse(
    String downloadUrl,
    String expireAt
) {}
