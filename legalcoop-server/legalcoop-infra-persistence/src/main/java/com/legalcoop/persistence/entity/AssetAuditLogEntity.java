package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.time.OffsetDateTime;

@TableName(value = "asset_audit_logs", schema = "tenant_app")
public class AssetAuditLogEntity {
    @TableId("id")
    private String id;
    @TableField("tenant_id")
    private String tenantId;
    @TableField("asset_id")
    private String assetId;
    @TableField("action_type")
    private String actionType;   // CREATE, UPDATE, DELETE, CLASSIFY_CHANGE, STATUS_CHANGE
    @TableField("old_values")
    private String oldValues;    // JSONB as String
    @TableField("new_values")
    private String newValues;    // JSONB as String
    @TableField("reason")
    private String reason;
    @TableField("operator_id")
    private String operatorId;
    @TableField("created_at")
    private OffsetDateTime createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getAssetId() { return assetId; }
    public void setAssetId(String assetId) { this.assetId = assetId; }
    public String getActionType() { return actionType; }
    public void setActionType(String actionType) { this.actionType = actionType; }
    public String getOldValues() { return oldValues; }
    public void setOldValues(String oldValues) { this.oldValues = oldValues; }
    public String getNewValues() { return newValues; }
    public void setNewValues(String newValues) { this.newValues = newValues; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getOperatorId() { return operatorId; }
    public void setOperatorId(String operatorId) { this.operatorId = operatorId; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
}
