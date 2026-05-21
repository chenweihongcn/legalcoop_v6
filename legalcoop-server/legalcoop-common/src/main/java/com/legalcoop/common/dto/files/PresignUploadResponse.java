package com.legalcoop.common.dto.files;

public record PresignUploadResponse(
    String fileId,
    String objectKey,
    String uploadUrl,
    String expireAt
) {}
