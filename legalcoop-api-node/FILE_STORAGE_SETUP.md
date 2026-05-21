# File Storage Integration Guide

## Quick Start: MinIO (Development)

### 1. Start MinIO with Docker

```bash
# Create a directory for MinIO data
mkdir -p ~/minio-data

# Run MinIO container
docker run -p 9000:9000 -p 9001:9001 \
  -e MINIO_ROOT_USER=minioadmin \
  -e MINIO_ROOT_PASSWORD=minioadmin \
  -v ~/minio-data:/minio/data \
  --name minio \
  minio/minio:latest server /minio/data --console-address ":9001"
```

- MinIO Server: http://localhost:9000
- MinIO Console: http://localhost:9001 (credentials: minioadmin/minioadmin)

### 2. Create Bucket

```bash
# Access MinIO Console and create bucket named "legalcoop"
# OR use MinIO CLI:
mc alias set minio http://localhost:9000 minioadmin minioadmin
mc mb minio/legalcoop
mc ilm import minio/legalcoop < life-cycle.json  # Optional: lifecycle rules
```

### 3. Configure LegalCoop API

Edit `.env` or `/etc/legalcoop/legalcoop-node.env`:

```env
FILE_STORAGE=minio
MINIO_ENDPOINT=http://localhost:9000
MINIO_ROOT_USER=minioadmin
MINIO_ROOT_PASSWORD=minioadmin
FILE_BUCKET=legalcoop
```

### 4. Run Migration

```bash
npm run migrate  # Flyway will create tenant_app.files table
```

### 5. Start API

```bash
npm start
```

---

## AWS S3 (Production)

### 1. Create S3 Bucket

```bash
aws s3 mb s3://legalcoop-files --region us-east-1
aws s3api put-bucket-versioning --bucket legalcoop-files --versioning-configuration Status=Enabled
```

### 2. Create IAM User and Policy

```bash
# Create user
aws iam create-user --user-name legalcoop-api

# Create policy for file operations
aws iam put-user-policy --user-name legalcoop-api --policy-name LegalCoopFileStorage --policy-document file://iam-policy.json
```

**iam-policy.json:**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject"
      ],
      "Resource": "arn:aws:s3:::legalcoop-files/*"
    },
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::legalcoop-files"
    }
  ]
}
```

### 3. Configure API

```env
FILE_STORAGE=s3
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your-akid
AWS_SECRET_ACCESS_KEY=your-secret
FILE_BUCKET=legalcoop-files
```

---

## API Usage Examples

### Upload File (Two-Step)

**Step 1: Request Upload Intent**
```bash
curl -X POST http://localhost:3000/api/tenant/files/presign-upload \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileName": "contract.pdf",
    "contentType": "application/pdf",
    "fileType": "DOCUMENT",
    "caseId": "CASE-001"
  }'

# Response:
{
  "code": "OK",
  "data": {
    "fileId": "FILE-abc12345",
    "objectKey": "tenants/T-001/cases/CASE-001/files/FILE-abc12345/contract.pdf",
    "uploadUrl": "https://s3.amazonaws.com/...",
    "expireAt": "2026-04-08T15:00:00Z"
  }
}
```

**Step 2: Upload File Content**
```bash
# Calculate SHA-256 hash of your file
FILE_HASH=$(sha256sum contract.pdf | awk '{print $1}')

# Upload directly to S3/MinIO
curl -X PUT "$UPLOAD_URL" \
  --data-binary @contract.pdf \
  -H "Content-Type: application/pdf"
```

**Step 3: Complete Upload**
```bash
curl -X POST http://localhost:3000/api/tenant/files/complete \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileId": "FILE-abc12345",
    "fileSize": 51234,
    "sha256": "'$FILE_HASH'"
  }'

# Response:
{
  "code": "OK",
  "data": {
    "fileId": "FILE-abc12345",
    "status": "ACTIVE",
    "objectKey": "tenants/T-001/cases/CASE-001/files/FILE-abc12345/contract.pdf"
  }
}
```

### Download File

```bash
curl -X GET http://localhost:3000/api/tenant/files/FILE-abc12345/presign-download \
  -H "Authorization: Bearer $TOKEN"

# Response includes short-lived presigned download URL
{
  "code": "OK",
  "data": {
    "downloadUrl": "https://s3.amazonaws.com/...",
    "expireAt": "2026-04-08T15:05:00Z",
    "fileName": "contract.pdf"
  }
}

# Client downloads directly from S3/MinIO
curl "$DOWNLOAD_URL" -o contract.pdf
```

---

## Tenant Isolation Verification

All object keys follow strict pattern:
```
tenants/{tenantID}/cases/{caseID}/files/{fileID}/{fileName}
```

RLS policies and S3 bucket policies ensure:
- Tenant A cannot access Tenant B's files
- Even with raw S3 credentials, cross-tenant access is blocked
- All file operations logged in audit trail

---

## Lifecycle Management

### File States

```
PENDING          → File upload intent registered
                    ↓
ACTIVE           → Upload completed, ready for use
                    ↓
SCANNED          → Malware scan completed (optional)
                    ↓
VOIDED           → Evidence marked as voided (soft-delete)
                    ↓
ARCHIVED         → Moved to cold storage (cost optimization)
```

### Retention Rules (Set in DB)

```sql
-- Evidence: 7-year retention
UPDATE tenant_app.files 
SET retention_until = NOW() + INTERVAL '7 years'
WHERE file_type = 'EVIDENCE' AND hold_flag = FALSE;

-- Documents: 3-year retention
UPDATE tenant_app.files
SET retention_until = NOW() + INTERVAL '3 years'
WHERE file_type = 'DOCUMENT' AND hold_flag = FALSE;

-- Litigation hold (indefinite)
UPDATE tenant_app.files
SET hold_flag = TRUE
WHERE case_id = $1;
```

---

## Monitoring & Troubleshooting

### Check File Upload Status

```sql
SELECT id, file_name, status, file_size, sha256, created_at
FROM tenant_app.files
WHERE tenant_id = 'T-001'
ORDER BY created_at DESC
LIMIT 10;
```

### Audit Trail

```sql
SELECT action, result_code, actor_user_id, created_at
FROM tenant_app.file_audit_log
WHERE file_id = 'FILE-abc12345'
ORDER BY created_at DESC;
```

### MinIO Troubleshooting

```bash
# Check MinIO health
curl http://localhost:9000/minio/health/live

# View MinIO logs
docker logs minio

# Access MinIO console
# Open http://localhost:9001 in browser
```

---

## Security Checklist

- [ ] JWT tokens enforce tenant context
- [ ] S3 bucket has versioning enabled
- [ ] S3 bucket blocks public access
- [ ] File object keys verified to match tenant
- [ ] Presigned URLs expire within 5-300 seconds
- [ ] All file operations logged to audit table
- [ ] Malware scanning configured (future)
- [ ] Regular backup of audit logs
