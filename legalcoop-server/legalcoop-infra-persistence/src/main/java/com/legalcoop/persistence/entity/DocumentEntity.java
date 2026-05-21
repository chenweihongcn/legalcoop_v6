package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.time.OffsetDateTime;

@TableName(value = "documents", schema = "tenant_app")
public class DocumentEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("title") private String title;
    @TableField("document_type") private String documentType;
    @TableField("status") private String status;
    @TableField("related_subject_id") private String relatedSubjectId;
    @TableField("related_clue_id") private String relatedClueId;
    @TableField("file_id") private String fileId;
    @TableField("summary") private String summary;
    @TableField("sensitivity_level") private String sensitivityLevel;
    @TableField("archive_section") private String archiveSection;
    @TableField("created_by") private String createdBy;
    @TableField("created_at") private OffsetDateTime createdAt;
    @TableField("updated_at") private OffsetDateTime updatedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getCaseId() { return caseId; }
    public void setCaseId(String caseId) { this.caseId = caseId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDocumentType() { return documentType; }
    public void setDocumentType(String documentType) { this.documentType = documentType; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getRelatedSubjectId() { return relatedSubjectId; }
    public void setRelatedSubjectId(String relatedSubjectId) { this.relatedSubjectId = relatedSubjectId; }
    public String getRelatedClueId() { return relatedClueId; }
    public void setRelatedClueId(String relatedClueId) { this.relatedClueId = relatedClueId; }
    public String getFileId() { return fileId; }
    public void setFileId(String fileId) { this.fileId = fileId; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getSensitivityLevel() { return sensitivityLevel; }
    public void setSensitivityLevel(String sensitivityLevel) { this.sensitivityLevel = sensitivityLevel; }
    public String getArchiveSection() { return archiveSection; }
    public void setArchiveSection(String archiveSection) { this.archiveSection = archiveSection; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
