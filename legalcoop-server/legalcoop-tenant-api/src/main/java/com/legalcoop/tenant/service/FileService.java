package com.legalcoop.tenant.service;

import com.legalcoop.common.dto.files.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.FileEntity;
import com.legalcoop.persistence.mapper.FileMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

/**
 * File service: presign-upload, complete, presign-download.
 * Audit: FILE_PRESIGN_UPLOAD, FILE_COMPLETE, FILE_PRESIGN_DOWNLOAD.
 */
@Service
public class FileService {

    private static final Logger log = LoggerFactory.getLogger(FileService.class);
    private static final Duration UPLOAD_EXPIRY = Duration.ofMinutes(30);
    private static final Duration DOWNLOAD_EXPIRY = Duration.ofMinutes(5);

    private final FileMapper fileMapper;
    private final ObjectStorageClient objectStorageClient;
    private final AuditService auditService;

    public FileService(FileMapper fileMapper, ObjectStorageClient objectStorageClient, AuditService auditService) {
        this.fileMapper = fileMapper;
        this.objectStorageClient = objectStorageClient;
        this.auditService = auditService;
    }

    @Transactional
    public PresignUploadResponse presignUpload(PresignUploadRequest request) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        String fileId = "FILE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String objectKey = String.format("tenants/%s/files/%s/%s",
            tenantId, fileId, request.fileName());

        // Create file record (PENDING status)
        FileEntity entity = new FileEntity();
        entity.setId(fileId);
        entity.setTenantId(tenantId);
        entity.setObjectKey(objectKey);
        entity.setOriginalName(request.fileName());
        entity.setContentType(request.contentType());
        entity.setFileSize(request.size() != null ? request.size() : 0L);
        entity.setStorageProvider("S3");
        entity.setSensitivityLevel("NORMAL");
        entity.setUploadedBy(userId);
        entity.setUploadedAt(OffsetDateTime.now());
        entity.setStatus("PENDING");
        entity.setBizType(request.bizType());
        fileMapper.insert(entity);

        // Generate presigned URL
        String uploadUrl = objectStorageClient.presignUpload(objectKey,
            request.contentType() != null ? request.contentType() : "application/octet-stream",
            UPLOAD_EXPIRY);

        String expireAt = Instant.now().plus(UPLOAD_EXPIRY).atOffset(ZoneOffset.UTC).toString();

        auditService.log("FILE_PRESIGN_UPLOAD", "FILE", fileId, "SUCCESS",
            String.format("{\"fileName\":\"%s\",\"bizType\":\"%s\"}", request.fileName(), request.bizType()));

        return new PresignUploadResponse(fileId, objectKey, uploadUrl, expireAt);
    }

    @Transactional
    public void completeUpload(FileCompleteRequest request) {
        String tenantId = TenantContextHolder.getTenantId();
        FileEntity file = fileMapper.selectById(request.fileId());
        if (file == null || !file.getTenantId().equals(tenantId)) {
            throw new ResourceNotFoundException("File not found: " + request.fileId());
        }
        if (!"PENDING".equals(file.getStatus())) {
            throw new IllegalStateException("File is not in PENDING status");
        }

        file.setStatus("COMPLETE");
        file.setEtag(request.etag());
        if (request.size() != null && request.size() > 0) {
            file.setFileSize(request.size());
        }
        fileMapper.updateById(file);

        auditService.log("FILE_COMPLETE", "FILE", request.fileId(), "SUCCESS",
            String.format("{\"etag\":\"%s\",\"size\":%d}", request.etag(), file.getFileSize()));
    }

    @Transactional(readOnly = true)
    public PresignDownloadResponse presignDownload(String fileId) {
        String tenantId = TenantContextHolder.getTenantId();
        FileEntity file = fileMapper.selectById(fileId);
        if (file == null || !file.getTenantId().equals(tenantId)) {
            throw new ResourceNotFoundException("File not found: " + fileId);
        }

        String downloadUrl = objectStorageClient.presignDownload(file.getObjectKey(), DOWNLOAD_EXPIRY);
        String expireAt = Instant.now().plus(DOWNLOAD_EXPIRY).atOffset(ZoneOffset.UTC).toString();

        auditService.log("FILE_PRESIGN_DOWNLOAD", "FILE", fileId, "SUCCESS",
            String.format("{\"fileName\":\"%s\"}", file.getOriginalName()));

        return new PresignDownloadResponse(downloadUrl, expireAt);
    }

    /** Get file entity (for evidence validation). */
    public FileEntity getFile(String fileId) {
        String tenantId = TenantContextHolder.getTenantId();
        FileEntity file = fileMapper.selectById(fileId);
        if (file == null || !file.getTenantId().equals(tenantId)) {
            return null;
        }
        return file;
    }
}
