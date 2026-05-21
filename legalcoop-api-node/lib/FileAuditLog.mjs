/**
 * File Audit Log helper
 * Records all file operations for compliance and investigation
 */

import crypto from "node:crypto";

export async function logFileAudit(pool, auditEntry) {
  const {
    tenantId,
    fileId,
    action,        // UPLOAD_INTENT | UPLOAD_COMPLETE | DOWNLOAD | DELETE | ARCHIVE | SCAN | VOIDED
    actorUserId,
    actorIpAddr,
    resultCode,    // SUCCESS | FAIL | REJECTED | SCANNED_CLEAN | SCANNED_INFECTED
    resultReason,
    extra = {}
  } = auditEntry;

  if (!tenantId || !fileId || !action) {
    throw new Error("tenantId, fileId, action are required");
  }

  const auditId = "AUD-" + crypto.randomBytes(8).toString("hex").toUpperCase();
  const timestamp = new Date().toISOString();

  try {
    await pool.query(
      `INSERT INTO tenant_app.file_audit_log
       (id, tenant_id, file_id, action, actor_user_id, actor_ip_addr, result_code, result_reason, extra_json, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())`,
      [
        auditId,
        tenantId,
        fileId,
        action,
        actorUserId || null,
        actorIpAddr || null,
        resultCode || "SUCCESS",
        resultReason || null,
        JSON.stringify(extra)
      ]
    );
    
    console.log(`[Audit] ${action}: ${fileId} (tenant: ${tenantId}, result: ${resultCode})`);
    return auditId;
  } catch (err) {
    console.error("[Audit] Error logging file audit:", err.message);
    // Don't throw - audit failure should not block main operation
    return null;
  }
}

/**
 * Extract client IP from request
 */
export function extractClientIp(req) {
  return (
    req.headers["x-forwarded-for"]?.split(",")[0] ||
    req.headers["x-real-ip"] ||
    req.socket?.remoteAddress ||
    "unknown"
  );
}

/**
 * Build extra metadata for audit log
 */
export function buildAuditExtra(metadata = {}) {
  return {
    fileName: metadata.fileName || null,
    fileSize: metadata.fileSize || 0,
    contentType: metadata.contentType || null,
    sha256: metadata.sha256 || null,
    caseId: metadata.caseId || null,
    ...metadata
  };
}
