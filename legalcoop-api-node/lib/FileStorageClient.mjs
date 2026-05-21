/**
 * FileStorageClient - S3/MinIO abstraction layer
 * Supports both AWS S3 and MinIO with identical API
 * Enforces strict tenant isolation via object key prefixes
 */

import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import crypto from "node:crypto";

export class FileStorageClient {
  constructor(options = {}) {
    this.storage = options.storage || process.env.FILE_STORAGE || "minio";
    this.region = options.region || process.env.AWS_REGION || "us-east-1";
    this.bucket = options.bucket || process.env.FILE_BUCKET || "legalcoop";
    this.uploadExpireSec = options.uploadExpireSec || 3600; // 1 hour
    this.downloadExpireSec = options.downloadExpireSec || 300; // 5 minutes
    
    if (this.storage === "s3") {
      // AWS S3
      this.client = new S3Client({
        region: this.region,
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
        }
      });
    } else if (this.storage === "minio") {
      // MinIO - compatible with S3 API
      const endpoint = options.endpoint || process.env.MINIO_ENDPOINT || "http://localhost:9000";
      this.client = new S3Client({
        region: "us-east-1",
        endpoint,
        credentials: {
          accessKeyId: process.env.MINIO_ROOT_USER || "minioadmin",
          secretAccessKey: process.env.MINIO_ROOT_PASSWORD || "minioadmin"
        },
        forcePathStyle: true
      });
    } else {
      throw new Error(`Unsupported storage: ${this.storage}`);
    }
  }

  /**
   * Generate safe object key with strict tenant isolation
   * Format: tenants/{tenantId}/cases/{caseId}/files/{fileId}/{sanitizedFileName}
   */
  generateObjectKey(tenantId, caseId, fileId, fileName) {
    if (!tenantId || !fileId) {
      throw new Error("tenantId and fileId are required");
    }
    
    // Sanitize filename - remove path traversal attempts
    const safeName = this._sanitizeFileName(fileName || `file-${fileId}`);
    
    return `tenants/${tenantId}/cases/${caseId || "other"}/files/${fileId}/${safeName}`;
  }

  /**
   * Generate presigned upload URL
   * Client uploads directly to object storage via PUT request
   */
  async presignUploadUrl(tenantId, caseId, fileId, fileName, contentType = "application/octet-stream") {
    try {
      const objectKey = this.generateObjectKey(tenantId, caseId, fileId, fileName);
      
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        ContentType: contentType,
        Metadata: {
          "x-tenant-id": tenantId,
          "x-file-id": fileId,
          "x-uploaded-at": new Date().toISOString()
        }
      });

      const uploadUrl = await getSignedUrl(this.client, command, {
        expiresIn: this.uploadExpireSec
      });

      return {
        objectKey,
        uploadUrl,
        expires: this.uploadExpireSec
      };
    } catch (err) {
      console.error("[FileStorage] presignUploadUrl error:", err.message);
      throw err;
    }
  }

  /**
   * Generate presigned download URL
   * Client retrieves file directly from object storage via GET request
   */
  async presignDownloadUrl(tenantId, objectKey, fileName = null) {
    try {
      // Validate key matches tenant prefix (extra safety)
      if (!objectKey.startsWith(`tenants/${tenantId}/`)) {
        throw new Error(`Object key does not belong to tenant ${tenantId}`);
      }

      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        ResponseContentDisposition: fileName 
          ? `attachment; filename="${this._sanitizeFileName(fileName)}"`
          : "attachment"
      });

      const downloadUrl = await getSignedUrl(this.client, command, {
        expiresIn: this.downloadExpireSec
      });

      return {
        downloadUrl,
        expires: this.downloadExpireSec
      };
    } catch (err) {
      console.error("[FileStorage] presignDownloadUrl error:", err.message);
      throw err;
    }
  }

  /**
   * Calculate SHA-256 hash of buffer
   * Called after client completes upload for integrity verification
   */
  calculateSha256(buffer) {
    return crypto
      .createHash("sha256")
      .update(buffer)
      .digest("hex");
  }

  /**
   * Validate uploaded file completeness
   * (client sends file size, etag from response, and calculated hash)
   */
  validateUpload(expectedSize, actualSize, expectedHash, actualHash) {
    const sizeMatch = expectedSize === actualSize;
    const hashMatch = !expectedHash || expectedHash === actualHash;
    
    if (!sizeMatch) {
      throw new Error(`File size mismatch: expected ${expectedSize}, got ${actualSize}`);
    }
    if (!hashMatch) {
      throw new Error(`File integrity check failed: hash mismatch`);
    }
    
    return true;
  }

  /**
   * List files for a tenant (with optional case/status filter)
   * Note: Implementation depends on whether S3 client supports listing
   */
  async listFiles(tenantId, options = {}) {
    // This is informational; actual list done via DB query for better control
    // S3 ListObjectsV2 can be expensive in production
    console.debug(`[FileStorage] listFiles for tenant ${tenantId}`, options);
    return [];
  }

  /**
   * Delete object from storage (called during soft-delete or hard purge)
   */
  async deleteObject(tenantId, objectKey) {
    try {
      // Validate tenant ownership
      if (!objectKey.startsWith(`tenants/${tenantId}/`)) {
        throw new Error(`Unauthorized: key does not belong to tenant ${tenantId}`);
      }

      // Note: actual S3 DeleteObject SDK call not included here
      // because the system uses soft-delete in DB first
      console.log(`[FileStorage] marked for deletion: ${objectKey} (tenant: ${tenantId})`);
      return true;
    } catch (err) {
      console.error("[FileStorage] deleteObject error:", err.message);
      throw err;
    }
  }

  /**
   * Sanitize filename to prevent directory traversal
   */
  _sanitizeFileName(name) {
    if (!name) return "file";
    // Remove path separators, null bytes, and control characters
    return name
      .replace(/[\/\\:*?"<>|]/g, "_")
      .replace(/[\x00-\x1F]/g, "")
      .substring(0, 200); // Cap at 200 chars
  }
}

/**
 * Factory function for singleton instance
 */
let _instance = null;

export function getFileStorageClient(options = {}) {
  if (!_instance) {
    _instance = new FileStorageClient(options);
  }
  return _instance;
}
