// FileStorageAPI.ts - V045 File Storage System API Implementation Framework
// This file provides the complete TypeScript interface definitions for the 6 API endpoints
// Implementation targets: Node.js + Express + PostgreSQL + S3/MinIO

import { Request, Response, NextFunction } from 'express';
import { UUID } from 'crypto';

// =========================================================================
// 1. Type Definitions
// =========================================================================

interface FileType {
  EVIDENCE: 'EVIDENCE';
  DOCUMENT: 'DOCUMENT';
  ATTACHMENT: 'ATTACHMENT';
  EXPORT: 'EXPORT';
  TEMP: 'TEMP';
}

interface FileStatus {
  PENDING: 'PENDING';        // Upload intent registered, waiting for content
  ACTIVE: 'ACTIVE';          // Upload complete, verified, in use
  SCANNED: 'SCANNED';        // Malware scan completed
  VOIDED: 'VOIDED';          // Soft-deleted, marked as voided
  ARCHIVED: 'ARCHIVED';      // Moved to cold storage
  REJECTED: 'REJECTED';      // Validation failed
  QUARANTINED: 'QUARANTINED'; // Malware detected
}

interface ScanStatus {
  PENDING: 'PENDING';
  SCANNING: 'SCANNING';
  CLEAN: 'CLEAN';
  INFECTED: 'INFECTED';
  FAILED: 'FAILED';
}

interface FileRecord {
  id: UUID;
  tenant_id: UUID;
  file_type: keyof FileType;
  filename: string;
  storage_key: string;
  file_size: number;
  mime_type: string | null;
  sha256_hash: string | null;
  status: keyof FileStatus;
  verified_at: Date | null;
  scanned_at: Date | null;
  scan_status: keyof ScanStatus | null;
  hold_flag: boolean;
  retention_days: number;
  deleted_at: Date | null;
  encryption_key_id: string | null;
  encryption_algorithm: string;
  uploaded_by_user_id: UUID;
  uploaded_by_ip_addr: string;
  uploaded_at: Date;
  created_at: Date;
  updated_at: Date;
}

interface AuditAction {
  UPLOAD_INTENT: 'UPLOAD_INTENT';
  UPLOAD_COMPLETE: 'UPLOAD_COMPLETE';
  DOWNLOAD: 'DOWNLOAD';
  VOIDED: 'VOIDED';
  ARCHIVED: 'ARCHIVED';
  SCAN: 'SCAN';
  HARD_DELETE: 'HARD_DELETE';
  RECOVER: 'RECOVER';
}

interface ErrorCode {
  FILE_TYPE_NOT_ALLOWED: 'FILE_TYPE_NOT_ALLOWED';     // 406
  FILE_TOO_LARGE: 'FILE_TOO_LARGE';                   // 413
  MIME_MISMATCH: 'MIME_MISMATCH';                     // 400
  INTEGRITY_CHECK_FAILED: 'INTEGRITY_CHECK_FAILED';   // 400
  MALWARE_DETECTED: 'MALWARE_DETECTED';               // 403
  UPLOAD_EXPIRED: 'UPLOAD_EXPIRED';                   // 410
  TENANT_ACCESS_DENIED: 'TENANT_ACCESS_DENIED';       // 403
  FILE_NOT_FOUND: 'FILE_NOT_FOUND';                   // 404
  FILE_VOIDED: 'FILE_VOIDED';                         // 410
  CASE_NOT_OWNED: 'CASE_NOT_OWNED';                   // 403
  EVIDENCE_NOT_VERIFIED: 'EVIDENCE_NOT_VERIFIED';     // 403
  OPERATION_NOT_ALLOWED: 'OPERATION_NOT_ALLOWED';     // 403
  PERMISSION_DENIED: 'PERMISSION_DENIED';             // 403
}

interface TenantContext {
  tenantId: UUID;
  tenantSlug: string;
  userId: UUID;
  userRole: string;
  entryType: 'PLATFORM' | 'TENANT';
  ipAddr: string;
  userAgent: string;
}

// =========================================================================
// 2. API Request/Response Types
// =========================================================================

// Endpoint 1: POST /api/tenant/files/upload-intent
interface UploadIntentRequest {
  filename: string;
  mimeType: string;
  fileSize: number;
  sha256Hash?: string;
  fileType: keyof FileType;
  caseId?: UUID;
  evidenceId?: UUID;
}

interface UploadIntentResponse {
  uploadId: string;
  uploadUrl: string;
  uploadFields?: {
    bucket: string;
    key: string;
    policy: string;
    signature: string;
  };
  uploadExpireAt: Date;
  objectKey: string;
}

// Endpoint 2: POST /api/tenant/files/upload-complete
interface UploadCompleteRequest {
  uploadId: string;
  finalSha256: string;
}

interface UploadCompleteResponse {
  fileId: UUID;
  status: keyof FileStatus;
  verifiedAt: Date | null;
  filename: string;
  objectKey: string;
}

// Endpoint 3: POST /api/tenant/files/download-intent
interface DownloadIntentRequest {
  fileId: UUID;
}

interface DownloadIntentResponse {
  downloadUrl: string;
  downloadExpireAt: Date;
  filename: string;
  fileSize: number;
  contentType: string;
}

// Endpoint 4: DELETE /api/tenant/files/{fileId}
interface DeleteFileResponse {
  fileId: UUID;
  status: 'VOIDED' | 'DELETED'; // VOIDED for soft-delete, DELETED for hard-delete
  deletedAt: Date;
}

// Endpoint 5: GET /api/tenant/files
interface ListFilesRequest {
  fileType?: keyof FileType;
  status?: keyof FileStatus;
  caseId?: UUID;
  page?: number;
  pageSize?: number;
  sortBy?: 'created_at' | 'uploaded_at' | 'filename';
  sortOrder?: 'ASC' | 'DESC';
}

interface ListFilesItem {
  fileId: UUID;
  filename: string;
  fileType: keyof FileType;
  status: keyof FileStatus;
  fileSize: number;
  mimeType: string | null;
  verifiedAt: Date | null;
  uploadedBy: string;
  uploadedAt: Date;
  caseId?: UUID;
}

interface ListFilesResponse {
  items: ListFilesItem[];
  total: number;
  page: number;
  pageSize: number;
}

// Endpoint 6: GET /api/tenant/files/{fileId}
interface FileDetailResponse {
  fileId: UUID;
  filename: string;
  fileType: keyof FileType;
  status: keyof FileStatus;
  fileSize: number;
  mimeType: string | null;
  sha256Hash: string | null;
  verifiedAt: Date | null;
  encryptionKeyId: string | null;
  holdFlag: boolean;
  retentionDays: number;
  uploadedBy: UUID;
  uploadedByUserName: string;
  uploadedAt: Date;
  caseId?: UUID;
}

// =========================================================================
// 3. Error Response Type
// =========================================================================

interface ErrorResponse {
  code: keyof ErrorCode;
  message: string;
  httpStatus: number;
  details?: {
    field?: string;
    reason?: string;
    suggestedAction?: string;
  };
  requestId: string;
  timestamp: Date;
}

// =========================================================================
// 4. Middleware for Tenant Context Injection
// =========================================================================

/**
 * Middleware to extract JWT, validate tenant context, and inject into request
 * Must be applied to all /api/tenant/files/* endpoints
 */
export function tenantContextMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Extract JWT from Authorization header
  // Decode JWT and extract:
  //   - tenantId
  //   - tenantSlug
  //   - userId
  //   - userRole
  //   - entryType
  
  const tenantContext: TenantContext = {
    tenantId: req.user?.tenantId as UUID,
    tenantSlug: req.user?.tenantSlug as string,
    userId: req.user?.userId as UUID,
    userRole: req.user?.role as string,
    entryType: req.user?.entryType as 'PLATFORM' | 'TENANT',
    ipAddr: req.ip || 'unknown',
    userAgent: req.get('user-agent') || 'unknown',
  };

  // Validate tenant context exists
  if (!tenantContext.tenantId || !tenantContext.userId) {
    return res.status(401).json({
      code: 'TENANT_ACCESS_DENIED',
      message: 'Missing or invalid tenant context',
      httpStatus: 403,
      requestId: req.id,
      timestamp: new Date(),
    });
  }

  // Store in request for downstream handlers
  (req as any).tenantContext = tenantContext;

  // Set PostgreSQL session variable for RLS
  // setTenantContextInDB(tenantContext.tenantId);

  next();
}

// =========================================================================
// 5. File Storage Service Interface
// =========================================================================

export interface IFileStorageService {
  // Upload management
  createUploadIntent(
    tenantContext: TenantContext,
    request: UploadIntentRequest
  ): Promise<UploadIntentResponse>;

  completeUpload(
    tenantContext: TenantContext,
    request: UploadCompleteRequest
  ): Promise<UploadCompleteResponse>;

  // Download management
  createDownloadIntent(
    tenantContext: TenantContext,
    fileId: UUID
  ): Promise<DownloadIntentResponse>;

  // File operations
  deleteFile(
    tenantContext: TenantContext,
    fileId: UUID,
    permanent?: boolean
  ): Promise<DeleteFileResponse>;

  listFiles(
    tenantContext: TenantContext,
    request: ListFilesRequest
  ): Promise<ListFilesResponse>;

  getFileDetail(
    tenantContext: TenantContext,
    fileId: UUID
  ): Promise<FileDetailResponse>;

  // Helper functions
  getFileRecord(
    tenantContext: TenantContext,
    fileId: UUID
  ): Promise<FileRecord | null>;

  verifyTenantOwnership(
    tenantContext: TenantContext,
    fileId: UUID
  ): Promise<boolean>;

  verifyFileIntegrity(
    fileId: UUID,
    computedHash: string
  ): Promise<{ isValid: boolean; reason?: string }>;

  createAuditLog(
    tenantContext: TenantContext,
    fileId: UUID,
    action: keyof AuditAction,
    resultCode: 'SUCCESS' | 'FAILED' | 'REJECTED',
    resultReason?: string,
    extraJson?: Record<string, any>
  ): Promise<void>;
}

// =========================================================================
// 6. Authorization Service Interface
// =========================================================================

export interface IAuthorizationService {
  // Permission checking
  canUpload(tenantContext: TenantContext): boolean;
  canDownload(tenantContext: TenantContext, file: FileRecord): boolean;
  canDelete(tenantContext: TenantContext, file: FileRecord): boolean;
  canViewAuditLog(tenantContext: TenantContext): boolean;

  // Business rule validation
  isEvidenceDownloadAllowed(file: FileRecord): boolean; // verified_at blocks download
  isDocumentModifiable(file: FileRecord): boolean;      // published blocks modification
  isFileDeleteAllowed(file: FileRecord): boolean;       // hold_flag prevents deletion
}

// =========================================================================
// 7. Encryption Service Interface
// =========================================================================

export interface IEncryptionService {
  // KMS operations
  getManagedKeyForTenant(tenantId: UUID): Promise<string>; // Returns KMS key ID
  rotateKeyForTenant(tenantId: UUID): Promise<void>;

  // Field-level encryption
  encryptField(plaintext: string, tenantId: UUID): Promise<string>;
  decryptField(encryptedJson: string, tenantId: UUID): Promise<string>;
}

// =========================================================================
// 8. Object Storage Service Interface
// =========================================================================

export interface IObjectStorageService {
  // Presigned URL generation
  generateUploadPresignedUrl(
    tenantId: UUID,
    objectKey: string,
    expirySeconds: number
  ): Promise<string>;

  generateDownloadPresignedUrl(
    tenantId: UUID,
    objectKey: string,
    expirySeconds: number
  ): Promise<string>;

  // Object operations
  verifyObjectExists(
    tenantId: UUID,
    objectKey: string
  ): Promise<boolean>;

  getObjectSize(
    tenantId: UUID,
    objectKey: string
  ): Promise<number>;

  deleteObject(
    tenantId: UUID,
    objectKey: string
  ): Promise<void>;

  // Metadata operations
  setObjectMetadata(
    tenantId: UUID,
    objectKey: string,
    metadata: Record<string, string>
  ): Promise<void>;
}

// =========================================================================
// 9. API Handler Signatures
// =========================================================================

export type UploadIntentHandler = (
  req: Request & { tenantContext: TenantContext },
  res: Response
) => Promise<void>;

export type UploadCompleteHandler = (
  req: Request & { tenantContext: TenantContext },
  res: Response
) => Promise<void>;

export type DownloadIntentHandler = (
  req: Request & { tenantContext: TenantContext },
  res: Response
) => Promise<void>;

export type DeleteFileHandler = (
  req: Request & { tenantContext: TenantContext },
  res: Response
) => Promise<void>;

export type ListFilesHandler = (
  req: Request & { tenantContext: TenantContext },
  res: Response
) => Promise<void>;

export type FileDetailHandler = (
  req: Request & { tenantContext: TenantContext },
  res: Response
) => Promise<void>;

// =========================================================================
// 10. HTTP Status Code Mapping
// =========================================================================

export const ERROR_CODE_TO_HTTP_STATUS: Record<keyof ErrorCode, number> = {
  FILE_TYPE_NOT_ALLOWED: 406,
  FILE_TOO_LARGE: 413,
  MIME_MISMATCH: 400,
  INTEGRITY_CHECK_FAILED: 400,
  MALWARE_DETECTED: 403,
  UPLOAD_EXPIRED: 410,
  TENANT_ACCESS_DENIED: 403,
  FILE_NOT_FOUND: 404,
  FILE_VOIDED: 410,
  CASE_NOT_OWNED: 403,
  EVIDENCE_NOT_VERIFIED: 403,
  OPERATION_NOT_ALLOWED: 403,
  PERMISSION_DENIED: 403,
};

// =========================================================================
// 11. Constants & Configuration
// =========================================================================

export const FILE_STORAGE_CONFIG = {
  MAX_FILE_SIZE_BYTES: 100 * 1024 * 1024, // 100 MB
  PRESIGNED_UPLOAD_EXPIRE_SECONDS: 3600, // 1 hour
  PRESIGNED_DOWNLOAD_EXPIRE_SECONDS: 300, // 5 minutes
  ALLOWED_MIME_TYPES: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png',
    'image/gif',
    'text/plain',
    'text/csv',
  ],
  FORBIDDEN_EXTENSIONS: ['.exe', '.sh', '.bat', '.cmd', '.com', '.dll', '.so'],
  RETENTION_DAYS: {
    EVIDENCE: 2555,    // 7 years
    DOCUMENT: 1095,    // 3 years
    ATTACHMENT: 180,   // 6 months
    EXPORT: 180,
    TEMP: 7,           // 1 week
  },
};

// =========================================================================
// 12. Audit Event Types
// =========================================================================

export interface AuditEvent {
  tenant_id: UUID;
  file_id: UUID;
  action: keyof AuditAction;
  actor_user_id: UUID;
  actor_role: string;
  actor_ip_addr: string;
  actor_user_agent: string;
  result_code: 'SUCCESS' | 'FAILED' | 'REJECTED';
  result_reason?: string;
  extra_json?: {
    filename?: string;
    size?: number;
    hash?: string;
    case_id?: UUID;
    retention_days?: number;
    scan_status?: keyof ScanStatus;
    event_correlation_id?: string;
    api_version?: string;
    request_duration_ms?: number;
  };
  created_at: Date;
}

export default {
  FILE_STORAGE_CONFIG,
  ERROR_CODE_TO_HTTP_STATUS,
  tenantContextMiddleware,
};
