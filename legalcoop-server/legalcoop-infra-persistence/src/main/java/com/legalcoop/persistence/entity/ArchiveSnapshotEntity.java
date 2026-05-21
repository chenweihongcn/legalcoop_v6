package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.time.OffsetDateTime;

@TableName(value = "archive_snapshots", schema = "tenant_app")
public class ArchiveSnapshotEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("archive_name") private String archiveName;
    @TableField("archive_type") private String archiveType;
    @TableField("process_stage") private String processStage;
    @TableField("status") private String status;
    @TableField("file_manifest") private String fileManifest;
    @TableField("completeness") private String completeness;
    @TableField("compiled_pdf_file_id") private String compiledPdfFileId;
    @TableField("total_size_bytes") private Long totalSizeBytes;
    @TableField("manifest_sha256") private String manifestSha256;
    @TableField("retention_years") private Integer retentionYears;
    @TableField("retention_expires") private OffsetDateTime retentionExpires;
    @TableField("sealed") private Boolean sealed;
    @TableField("sealed_at") private OffsetDateTime sealedAt;
    @TableField("sealed_by") private String sealedBy;
    @TableField("remark") private String remark;
    @TableField("created_by") private String createdBy;
    @TableField("created_at") private OffsetDateTime createdAt;
    @TableField("updated_at") private OffsetDateTime updatedAt;

    public String getId() { return id; } public void setId(String v) { this.id = v; }
    public String getTenantId() { return tenantId; } public void setTenantId(String v) { this.tenantId = v; }
    public String getCaseId() { return caseId; } public void setCaseId(String v) { this.caseId = v; }
    public String getArchiveName() { return archiveName; } public void setArchiveName(String v) { this.archiveName = v; }
    public String getArchiveType() { return archiveType; } public void setArchiveType(String v) { this.archiveType = v; }
    public String getProcessStage() { return processStage; } public void setProcessStage(String v) { this.processStage = v; }
    public String getStatus() { return status; } public void setStatus(String v) { this.status = v; }
    public String getFileManifest() { return fileManifest; } public void setFileManifest(String v) { this.fileManifest = v; }
    public String getCompleteness() { return completeness; } public void setCompleteness(String v) { this.completeness = v; }
    public String getCompiledPdfFileId() { return compiledPdfFileId; } public void setCompiledPdfFileId(String v) { this.compiledPdfFileId = v; }
    public Long getTotalSizeBytes() { return totalSizeBytes; } public void setTotalSizeBytes(Long v) { this.totalSizeBytes = v; }
    public String getManifestSha256() { return manifestSha256; } public void setManifestSha256(String v) { this.manifestSha256 = v; }
    public Integer getRetentionYears() { return retentionYears; } public void setRetentionYears(Integer v) { this.retentionYears = v; }
    public OffsetDateTime getRetentionExpires() { return retentionExpires; } public void setRetentionExpires(OffsetDateTime v) { this.retentionExpires = v; }
    public Boolean getSealed() { return sealed; } public void setSealed(Boolean v) { this.sealed = v; }
    public OffsetDateTime getSealedAt() { return sealedAt; } public void setSealedAt(OffsetDateTime v) { this.sealedAt = v; }
    public String getSealedBy() { return sealedBy; } public void setSealedBy(String v) { this.sealedBy = v; }
    public String getRemark() { return remark; } public void setRemark(String v) { this.remark = v; }
    public String getCreatedBy() { return createdBy; } public void setCreatedBy(String v) { this.createdBy = v; }
    public OffsetDateTime getCreatedAt() { return createdAt; } public void setCreatedAt(OffsetDateTime v) { this.createdAt = v; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; } public void setUpdatedAt(OffsetDateTime v) { this.updatedAt = v; }
}
