package com.legalcoop.common.dto.files;

public record PresignUploadRequest(
    String fileName,
    String contentType,
    Long size,
    String bizType
) {}
