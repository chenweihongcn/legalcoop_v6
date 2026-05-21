package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@TableName(value = "asset_clues", schema = "tenant_app")
public class AssetClueEntity {
    @TableId("id")
    private String id;
    @TableField("tenant_id")
    private String tenantId;
    @TableField("case_id")
    private String caseId;
    @TableField("linked_subject_id")
    private String linkedSubjectId;
    @TableField("clue_type")
    private String clueType;
    @TableField("title")
    private String title;
    @TableField("verification_status")
    private String verificationStatus;
    @TableField("evidence_level")
    private String evidenceLevel;
    @TableField("score_code")
    private String scoreCode;
    @TableField("source_type")
    private String sourceType;
    @TableField("amount")
    private BigDecimal amount;
    @TableField("discovered_at")
    private OffsetDateTime discoveredAt;
    @TableField("summary")
    private String summary;
    @TableField("created_by")
    private String createdBy;
    @TableField("currency")
    private String currency;
    @TableField("created_at")
    private OffsetDateTime createdAt;
    @TableField("updated_at")
    private OffsetDateTime updatedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getCaseId() { return caseId; }
    public void setCaseId(String caseId) { this.caseId = caseId; }
    public String getLinkedSubjectId() { return linkedSubjectId; }
    public void setLinkedSubjectId(String linkedSubjectId) { this.linkedSubjectId = linkedSubjectId; }
    public String getClueType() { return clueType; }
    public void setClueType(String clueType) { this.clueType = clueType; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getVerificationStatus() { return verificationStatus; }
    public void setVerificationStatus(String verificationStatus) { this.verificationStatus = verificationStatus; }
    public String getEvidenceLevel() { return evidenceLevel; }
    public void setEvidenceLevel(String evidenceLevel) { this.evidenceLevel = evidenceLevel; }
    public String getScoreCode() { return scoreCode; }
    public void setScoreCode(String scoreCode) { this.scoreCode = scoreCode; }
    public String getSourceType() { return sourceType; }
    public void setSourceType(String sourceType) { this.sourceType = sourceType; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public OffsetDateTime getDiscoveredAt() { return discoveredAt; }
    public void setDiscoveredAt(OffsetDateTime discoveredAt) { this.discoveredAt = discoveredAt; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
