package com.legalcoop.bootstrap.testconfig;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.HttpWaitStrategy;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.Duration;

/**
 * Testcontainers MinIO configuration for real S3-compatible object storage tests.
 * Spins up a MinIO container, exposes endpoint/credentials as Spring properties,
 * and lets S3ClientConfig create real S3Client/S3Presigner beans.
 */
@Testcontainers
@TestConfiguration
public class MinioTestcontainersConfig {

    static final String MINIO_ACCESS_KEY = "testadmin";
    static final String MINIO_SECRET_KEY = "testadmin123";

    @Container
    static final GenericContainer<?> MINIO = new GenericContainer<>("minio/minio:latest")
            .withExposedPorts(9000)
            .withEnv("MINIO_ROOT_USER", MINIO_ACCESS_KEY)
            .withEnv("MINIO_ROOT_PASSWORD", MINIO_SECRET_KEY)
            .withCommand("server", "/data")
            .waitingFor(new HttpWaitStrategy()
                    .forPort(9000)
                    .forPath("/minio/health/live")
                    .withStartupTimeout(Duration.ofSeconds(30)));

    @DynamicPropertySource
    static void minioProperties(DynamicPropertyRegistry registry) {
        registry.add("legalcoop.s3.endpoint",
                () -> "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000));
        registry.add("legalcoop.s3.access-key", () -> MINIO_ACCESS_KEY);
        registry.add("legalcoop.s3.secret-key", () -> MINIO_SECRET_KEY);
        registry.add("legalcoop.s3.bucket", () -> "legalcoop-test-bucket");
        registry.add("legalcoop.s3.region", () -> "us-east-1");
    }
}
