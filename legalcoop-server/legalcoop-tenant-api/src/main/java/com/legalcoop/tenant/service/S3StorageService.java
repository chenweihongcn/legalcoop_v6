package com.legalcoop.tenant.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.*;

import java.time.Duration;

/**
 * S3-compatible storage service for MinIO/AWS S3 presigned URL operations.
 */
@Service
public class S3StorageService implements ObjectStorageClient {

    private static final Logger log = LoggerFactory.getLogger(S3StorageService.class);

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;
    private final String bucket;

    public S3StorageService(S3Client s3Client, S3Presigner s3Presigner,
                            @Value("${legalcoop.s3.bucket:legalcoop-bucket}") String bucket) {
        this.s3Client = s3Client;
        this.s3Presigner = s3Presigner;
        this.bucket = bucket;
    }

    /**
     * Initialize bucket if it doesn't exist (for dev/MinIO).
     */
    public void ensureBucket() {
        try {
            s3Client.headBucket(HeadBucketRequest.builder().bucket(bucket).build());
        } catch (NoSuchBucketException e) {
            log.info("Creating S3 bucket: {}", bucket);
            s3Client.createBucket(CreateBucketRequest.builder().bucket(bucket).build());
        }
    }

    /**
     * Generate presigned PUT URL for upload.
     */
    public String presignUpload(String objectKey, String contentType, Duration expiration) {
        ensureBucket();
        PutObjectRequest putRequest = PutObjectRequest.builder()
            .bucket(bucket)
            .key(objectKey)
            .contentType(contentType)
            .build();

        PutObjectPresignRequest presignRequest = PutObjectPresignRequest.builder()
            .signatureDuration(expiration)
            .putObjectRequest(putRequest)
            .build();

        PresignedPutObjectRequest presigned = s3Presigner.presignPutObject(presignRequest);
        log.debug("Generated presigned upload URL for {}", objectKey);
        return presigned.url().toString();
    }

    /**
     * Generate presigned GET URL for download.
     */
    public String presignDownload(String objectKey, Duration expiration) {
        GetObjectRequest getRequest = GetObjectRequest.builder()
            .bucket(bucket)
            .key(objectKey)
            .build();

        GetObjectPresignRequest presignRequest = GetObjectPresignRequest.builder()
            .signatureDuration(expiration)
            .getObjectRequest(getRequest)
            .build();

        PresignedGetObjectRequest presigned = s3Presigner.presignGetObject(presignRequest);
        log.debug("Generated presigned download URL for {}", objectKey);
        return presigned.url().toString();
    }
}
