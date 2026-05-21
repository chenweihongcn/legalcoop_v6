package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.time.OffsetDateTime;

@TableName(value = "files", schema = "tenant_app")
public class FileEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("object_key") private String objectKey;
    @TableField("original_name") private String originalName;
    @TableField("content_type") private String contentType;
    @TableField("file_size") private Long fileSize;
    @TableField("sha256") private String sha256;
    @TableField("storage_provider") private String storageProvider;
    @TableField("linked_entity_type") private String linkedEntityType;
    @TableField("linked_entity_id") private String linkedEntityId;
    @TableField("sensitivity_level") private String sensitivityLevel;
    @TableField("uploaded_by") private String uploadedBy;
    @TableField("uploaded_at") private OffsetDateTime uploadedAt;
    @TableField("status") private String status;
    @TableField("biz_type") private String bizType;
    @TableField("etag") private String etag;

    // Getters & setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getCaseId() { return caseId; }
    public void setCaseId(String caseId) { this.caseId = caseId; }
    public String getObjectKey() { return objectKey; }
    public void setObjectKey(String objectKey) { this.objectKey = objectKey; }
    public String getOriginalName() { return originalName; }
    public void setOriginalName(String originalName) { this.originalName = originalName; }
    public String getContentType() { return contentType; }
    public void setContentType(String contentType) { this.contentType = contentType; }
    public Long getFileSize() { return fileSize; }
    public void setFileSize(Long fileSize) { this.fileSize = fileSize; }
    public String getSha256() { return sha256; }
    public void setSha256(String sha256) { this.sha256 = sha256; }
    public String getStorageProvider() { return storageProvider; }
    public void setStorageProvider(String storageProvider) { this.storageProvider = storageProvider; }
    public String getLinkedEntityType() { return linkedEntityType; }
    public void setLinkedEntityType(String linkedEntityType) { this.linkedEntityType = linkedEntityType; }
    public String getLinkedEntityId() { return linkedEntityId; }
    public void setLinkedEntityId(String linkedEntityId) { this.linkedEntityId = linkedEntityId; }
    public String getSensitivityLevel() { return sensitivityLevel; }
    public void setSensitivityLevel(String sensitivityLevel) { this.sensitivityLevel = sensitivityLevel; }
    public String getUploadedBy() { return uploadedBy; }
    public void setUploadedBy(String uploadedBy) { this.uploadedBy = uploadedBy; }
    public OffsetDateTime getUploadedAt() { return uploadedAt; }
    public void setUploadedAt(OffsetDateTime uploadedAt) { this.uploadedAt = uploadedAt; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getBizType() { return bizType; }
    public void setBizType(String bizType) { this.bizType = bizType; }
    public String getEtag() { return etag; }
    public void setEtag(String etag) { this.etag = etag; }
}
