package com.legalcoop.bootstrap.testconfig;

import com.legalcoop.tenant.service.ObjectStorageClient;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.time.Duration;

/**
 * Stub ObjectStorageClient for integration tests — generates fake presigned URLs
 * so file metadata flow can be tested without real MinIO/S3.
 */
@TestConfiguration
public class StubObjectStorageConfig {

    @Bean
    @Primary
    public ObjectStorageClient stubObjectStorageClient() {
        return new ObjectStorageClient() {
            @Override
            public String presignUpload(String objectKey, String contentType, Duration expiration) {
                return "http://stub-s3/upload/" + objectKey + "?expires=" + expiration.getSeconds();
            }

            @Override
            public String presignDownload(String objectKey, Duration expiration) {
                return "http://stub-s3/download/" + objectKey + "?expires=" + expiration.getSeconds();
            }

            @Override
            public void ensureBucket() {
                // no-op in tests
            }
        };
    }
}
