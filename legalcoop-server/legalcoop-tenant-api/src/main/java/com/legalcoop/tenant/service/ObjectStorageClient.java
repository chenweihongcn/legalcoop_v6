package com.legalcoop.tenant.service;

import java.time.Duration;

/**
 * Abstraction for object storage (S3/MinIO) presigned URL operations.
 * Allows stubbing in tests without requiring real S3/MinIO.
 */
public interface ObjectStorageClient {
    String presignUpload(String objectKey, String contentType, Duration expiration);
    String presignDownload(String objectKey, Duration expiration);
    void ensureBucket();
}
