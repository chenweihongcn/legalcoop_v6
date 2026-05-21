package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.time.OffsetDateTime;

/**
 * Maps to tenant_app.case_participant_roles table.
 * Used for storing additional case roles (manager, execution_lawyer, co_organizer, litigation_lawyer).
 */
@TableName(value = "case_participant_roles", schema = "tenant_app")
public class CaseParticipantRoleEntity {
    @TableId("id")
    private String id;
    
    @TableField("tenant_id")
    private String tenantId;
    
    @TableField("case_id")
    private String caseId;
    
    @TableField("user_id")
    private String userId;
    
    @TableField("role_code")
    private String roleCode;
    
    @TableField("created_by")
    private String createdBy;
    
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

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    public String getRoleCode() { return roleCode; }
    public void setRoleCode(String roleCode) { this.roleCode = roleCode; }

    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }

    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }

    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
