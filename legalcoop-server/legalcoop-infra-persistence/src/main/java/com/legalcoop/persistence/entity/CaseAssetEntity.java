package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@TableName(value = "case_assets", schema = "tenant_app")
public class CaseAssetEntity {
    @TableId("id")
    private String id;
    @TableField("tenant_id")
    private String tenantId;
    @TableField("case_id")
    private String caseId;
    @TableField("subject_id")
    private String subjectId;
    @TableField("asset_name")
    private String assetName;

    @TableField("level1_code")
    private String level1Code;
    @TableField("level2_code")
    private String level2Code;
    @TableField("level3_code")
    private String level3Code;

    @TableField("ownership_status")
    private String ownershipStatus;
    @TableField("control_status")
    private String controlStatus;
    @TableField("clue_reliability")
    private String clueReliability;
    @TableField("liquidity_level")
    private String liquidityLevel;
    @TableField("disposal_priority")
    private String disposalPriority;

    @TableField("estimated_value")
    private BigDecimal estimatedValue;
    @TableField("currency")
    private String currency;

    @TableField("source_channel")
    private String sourceChannel;
    @TableField("source_note")
    private String sourceNote;
    @TableField("property_description")
    private String propertyDescription;
    @TableField("rights_basis")
    private String rightsBasis;

    @TableField("holder_name")
    private String holderName;
    @TableField("holder_id_no")
    private String holderIdNo;
    @TableField("related_platform_name")
    private String relatedPlatformName;
    @TableField("related_account_identifier")
    private String relatedAccountIdentifier;

    @TableField("status")
    private String status;
    @TableField("is_deleted")
    private Boolean isDeleted;
    @TableField("created_by")
    private String createdBy;
    @TableField("updated_by")
    private String updatedBy;
    @TableField("created_at")
    private OffsetDateTime createdAt;
    @TableField("updated_at")
    private OffsetDateTime updatedAt;

    // --- getters / setters ---
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getCaseId() { return caseId; }
    public void setCaseId(String caseId) { this.caseId = caseId; }
    public String getSubjectId() { return subjectId; }
    public void setSubjectId(String subjectId) { this.subjectId = subjectId; }
    public String getAssetName() { return assetName; }
    public void setAssetName(String assetName) { this.assetName = assetName; }
    public String getLevel1Code() { return level1Code; }
    public void setLevel1Code(String level1Code) { this.level1Code = level1Code; }
    public String getLevel2Code() { return level2Code; }
    public void setLevel2Code(String level2Code) { this.level2Code = level2Code; }
    public String getLevel3Code() { return level3Code; }
    public void setLevel3Code(String level3Code) { this.level3Code = level3Code; }
    public String getOwnershipStatus() { return ownershipStatus; }
    public void setOwnershipStatus(String ownershipStatus) { this.ownershipStatus = ownershipStatus; }
    public String getControlStatus() { return controlStatus; }
    public void setControlStatus(String controlStatus) { this.controlStatus = controlStatus; }
    public String getClueReliability() { return clueReliability; }
    public void setClueReliability(String clueReliability) { this.clueReliability = clueReliability; }
    public String getLiquidityLevel() { return liquidityLevel; }
    public void setLiquidityLevel(String liquidityLevel) { this.liquidityLevel = liquidityLevel; }
    public String getDisposalPriority() { return disposalPriority; }
    public void setDisposalPriority(String disposalPriority) { this.disposalPriority = disposalPriority; }
    public BigDecimal getEstimatedValue() { return estimatedValue; }
    public void setEstimatedValue(BigDecimal estimatedValue) { this.estimatedValue = estimatedValue; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getSourceChannel() { return sourceChannel; }
    public void setSourceChannel(String sourceChannel) { this.sourceChannel = sourceChannel; }
    public String getSourceNote() { return sourceNote; }
    public void setSourceNote(String sourceNote) { this.sourceNote = sourceNote; }
    public String getPropertyDescription() { return propertyDescription; }
    public void setPropertyDescription(String propertyDescription) { this.propertyDescription = propertyDescription; }
    public String getRightsBasis() { return rightsBasis; }
    public void setRightsBasis(String rightsBasis) { this.rightsBasis = rightsBasis; }
    public String getHolderName() { return holderName; }
    public void setHolderName(String holderName) { this.holderName = holderName; }
    public String getHolderIdNo() { return holderIdNo; }
    public void setHolderIdNo(String holderIdNo) { this.holderIdNo = holderIdNo; }
    public String getRelatedPlatformName() { return relatedPlatformName; }
    public void setRelatedPlatformName(String relatedPlatformName) { this.relatedPlatformName = relatedPlatformName; }
    public String getRelatedAccountIdentifier() { return relatedAccountIdentifier; }
    public void setRelatedAccountIdentifier(String relatedAccountIdentifier) { this.relatedAccountIdentifier = relatedAccountIdentifier; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Boolean getIsDeleted() { return isDeleted; }
    public void setIsDeleted(Boolean isDeleted) { this.isDeleted = isDeleted; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
