# 文件存储中心 - 生产部署指南

## 📋 部署状态

✅ **代码已就绪**：
- 数据库迁移（V045）
- FileStorageClient（S3/MinIO 双后端）
- FileAuditLog（审计系统）
- API 端点（presign-upload, complete, presign-download）
- 环境配置（.env.example）
- 部署脚本（migrations, MinIO setup）

## 🚀 快速开始（本地开发）

### 前置条件
- Node.js 18+
- Docker（用于 PostgreSQL 和 MinIO）
- npm 9+

### 步骤 1：启动开发环境

```powershell
# Windows PowerShell
cd i:\LegalCoop_v6\legalcoop-api-node
.\scripts\start-dev-env.ps1 --Cleanup

# 或者手动启动（如果 PowerShell 不可用）：
# PostgreSQL
docker run -d --name legalcoop-postgres \
  -e POSTGRES_DB=legalcoop \
  -e POSTGRES_USER=legalcoop \
  -e POSTGRES_PASSWORD=legalcoop \
  -p 5432:5432 \
  postgres:15-alpine

# MinIO
docker run -d --name legalcoop-minio \
  -e MINIO_ROOT_USER=minioadmin \
  -e MINIO_ROOT_PASSWORD=minioadmin \
  -p 9000:9000 -p 9001:9001 \
  minio/minio:latest server /data
```

**验证服务**:
```bash
# PostgreSQL
psql -h localhost -U legalcoop -d legalcoop -c "SELECT version();"

# MinIO Console
open http://localhost:9001
# 用户名: minioadmin
# 密码: minioadmin
```

### 本地页面联调补充（2026-05-09 已验证）

如果目标只是启动本地前后端并访问 `http://127.0.0.1:4173/login`，当前仓库建议使用以下后端启动方式：

```powershell
cd I:\LegalCoop_v6\legalcoop-api-node
npm.cmd install
$env:JWT_SECRET='LocalPreviewJwtSecret_20260509_1234567890abcd'
node .\server.mjs
```

说明：
- 本地后端要求 `JWT_SECRET` 至少 32 位，否则会直接 fail-fast。
- `npm.cmd start` 会先执行 `prestart` 门禁；若只是本地 UI 联调，直接运行 `node .\server.mjs` 更适合当前仓库状态。
- 页面侧预览请配合同一 `JWT_SECRET` 在前端执行 `npm.cmd run preview -- --host 127.0.0.1 --port 4173`。

### 步骤 2：配置环境变量

```bash
cd legalcoop-api-node

# 从模板创建 .env
cp .env.example .env

# 确保以下配置正确：
# FILE_STORAGE=minio
# MINIO_ENDPOINT=http://localhost:9000
# MINIO_ROOT_USER=minioadmin
# MINIO_ROOT_PASSWORD=minioadmin
# DB_HOST=localhost
# DB_PORT=5432
# DB_USER=legalcoop
# DB_PASSWORD=legalcoop
```

### 步骤 3：安装依赖

```bash
npm install

# 验证 AWS SDK 已安装
npm list @aws-sdk/client-s3
```

### 步骤 4：执行数据库迁移

```bash
# 查看迁移计划（不执行）
node scripts/run-migrations.mjs

# 执行所有迁移
node scripts/run-migrations.mjs --force

# 验证表已创建
psql -h localhost -U legalcoop -d legalcoop \
  -c "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app';"
```

预期输出:
```
        tablename         
─────────────────────────
 files
 file_audit_log
(2 rows)
```

### 步骤 5：初始化 MinIO

```bash
node scripts/init-minio.mjs

# 验证 bucket 已创建
mc ls minio/legalcoop
# 或使用 MinIO Console: http://localhost:9001
```

### 步骤 6：启动 API

```bash
npm start

# 验证服务启动
curl http://localhost:3000/health 2>&1 | grep -i "ok"
```

### 步骤 7：运行集成测试

```bash
# 获取有效的 JWT token（需要先登录）
# 假设 token 如下：
export JWT_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

# 运行端到端测试
node test-file-storage.mjs http://localhost:3000 "$JWT_TOKEN"

# 预期输出：
# ✅ Upload intent success
# ✅ File upload success
# ✅ Complete upload success
# ✅ Download intent success
# ✅ File SHA256 verification PASS
```

---

## 🏭 生产部署（AWS S3）

### 步骤 1：创建 AWS S3 桶

```bash
# 1. 创建 bucket
aws s3 mb s3://legalcoop-files --region us-east-1

# 2. 启用版本管理
aws s3api put-bucket-versioning \
  --bucket legalcoop-files \
  --versioning-configuration Status=Enabled

# 3. 启用 ServerSide 加密
aws s3api put-bucket-encryption \
  --bucket legalcoop-files \
  --server-side-encryption-configuration '{
    "Rules": [{
      "ApplyServerSideEncryptionByDefault": {
        "SSEAlgorithm": "AES256"
      }
    }]
  }'

# 4. 启用不可变对象锁（可选但推荐用于备份）
aws s3api put-object-lock-configuration \
  --bucket legalcoop-files \
  --object-lock-configuration 'ObjectLockEnabled=Enabled,Rule={DefaultRetention={Mode=GOVERNANCE,Days=2555}}'
```

### 步骤 2：创建 IAM 用户和策略

```bash
# 1. 创建专用 IAM 用户
aws iam create-user --user-name legalcoop-api

# 2. 创建访问密钥
aws iam create-access-key --user-name legalcoop-api

# 记录输出的 AccessKeyId 和 SecretAccessKey

# 3. 附加策略
cat > /tmp/legalcoop-s3-policy.json << 'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ListBucket",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::legalcoop-files"
    },
    {
      "Sid": "GetPutDeleteObject",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject",
        "s3:GetObjectVersion"
      ],
      "Resource": "arn:aws:s3:::legalcoop-files/*"
    },
    {
      "Sid": "GetObjectTagging",
      "Effect": "Allow",
      "Action": "s3:GetObjectTagging",
      "Resource": "arn:aws:s3:::legalcoop-files/*"
    }
  ]
}
EOF

aws iam put-user-policy \
  --user-name legalcoop-api \
  --policy-name LegalCoopFileStorageAccess \
  --policy-document file:///tmp/legalcoop-s3-policy.json
```

### 步骤 3：配置应用环境

编辑 `/etc/legalcoop/legalcoop-node.env` 或部署配置：

```env
# 文件存储
FILE_STORAGE=s3
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=<your-access-key-id>
AWS_SECRET_ACCESS_KEY=<your-secret-access-key>
FILE_BUCKET=legalcoop-files

# 数据库
DB_HOST=<prod-postgres-host>
DB_PORT=5432
DB_NAME=legalcoop
DB_USER=<prod-db-user>
DB_PASSWORD=<prod-db-password>

# JWT
JWT_SECRET=<32+ character secret>

# 日志
LOG_LEVEL=info
```

### 步骤 4：执行迁移和启动

```bash
# 1. 在生产环境执行迁移（一次性）
node scripts/run-migrations.mjs --force

# 2. 启动 PM2 或 systemd 服务
pm2 start ecosystem.config.cjs --name legalcoop-api
# 或
systemctl restart legalcoop-api

# 3. 验证服务
curl https://api.legalcoop.cn/health

# 4. 监控日志
pm2 logs legalcoop-api --lines 50
```

---

## ✅ 部署检查清单

### 前置条件
- [ ] PostgreSQL 5.0 运行且可连接
- [ ] S3 或 MinIO 可用
- [ ] Node.js 18+ 已安装
- [ ] npm 依赖已安装

### 数据库
- [ ] 执行了 `node scripts/run-migrations.mjs --force`
- [ ] 表 `tenant_app.files` 存在
- [ ] 表 `tenant_app.file_audit_log` 存在
- [ ] RLS 策略已启用
- [ ] 索引已创建

### 文件存储
- [ ] S3 bucket 或 MinIO bucket 已创建
- [ ] 访问密钥已配置（AWS IAM 或 MinIO）
- [ ] 环境变量 `FILE_STORAGE` 正确设置
- [ ] Bucket policy 或 IAM policy 限制了租户隔离
- [ ] 版本管理（versioning）已启用

### API 和应用
- [ ] 环境变量 `.env` 已配置
- [ ] npm install 已执行
- [ ] API 服务能启动（npm start）
- [ ] 健康检查端点响应（/health）
- [ ] 文件 API 端点可访问

### 安全和合规
- [ ] JWT_SECRET 至少 32 个字符
- [ ] S3/MinIO 访问密钥已妥善保管
- [ ] RLS 政策已验证租户隔离
- [ ] 审计日志表已确认记录所有操作
- [ ] 备份策略已配置

### 监控和告警
- [ ] 应用日志可访问
- [ ] 数据库监控已设置
- [ ] 异常访问告警已配置（可选）
- [ ] 存储配额监控已设置

---

## 🔍 验证和测试

### 1. 数据库验证

```bash
psql -h localhost -U legalcoop -d legalcoop << EOF
-- 检查表结构
\d tenant_app.files
\d tenant_app.file_audit_log

-- 检查 RLS 策略
SELECT * FROM pg_policies WHERE tablename = 'files';

-- 检查索引
SELECT indexname FROM pg_indexes WHERE tablename = 'files';
EOF
```

### 2. API 端点验证

```bash
# 获取 JWT token（示例）
TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

# 测试上传意图
curl -X POST http://localhost:3000/api/tenant/files/presign-upload \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileName": "test.pdf",
    "contentType": "application/pdf",
    "fileType": "DOCUMENT",
    "caseId": "CASE-001"
  }' | jq .

# 预期响应：
# {
#   "code": "OK",
#   "data": {
#     "fileId": "FILE-...",
#     "objectKey": "tenants/...",
#     "uploadUrl": "...",
#     "expireAt": "..."
#   }
# }
```

### 3. 端到端测试

```bash
# 完整流程测试
node test-file-storage.mjs http://localhost:3000 "$TOKEN"

# 输出结果
# ✅ presign-upload success
# ✅ upload complete success
# ✅ presign-download success
# ✅ file integrity verified
```

### 4. 审计日志验证

```bash
psql -h localhost -U legalcoop -d legalcoop << EOF
-- 检查最近的审计记录
SELECT file_id, action, result_code, actor_user_id, created_at
FROM tenant_app.file_audit_log
ORDER BY created_at DESC
LIMIT 10;
EOF
```

---

## 🐛 故障排查

### 问题：连接被数据库拒绝

```
Error: connect ECONNREFUSED 127.0.0.1:5432
```

**解决**:
1. 检查 PostgreSQL 是否运行：`docker ps | grep postgres`
2. 检查环境变量：`echo $DB_HOST $DB_PORT`
3. 手动测试连接：`psql -h localhost -U legalcoop`

### 问题：Object storage 凭证错误

```
Error: The access key id you provided does not exist in our records
```

**解决**:
1. 检查环境变量 `MINIO_ROOT_USER` 或 `AWS_ACCESS_KEY_ID`
2. 对于 MinIO：确认用户已创建 `mc admin user list minio`
3. 对于 AWS S3：验证访问密钥未禁用 `aws iam get-user --user-name legalcoop-api`

### 问题：迁移失败 - 权限不足

```
Error: permission denied for schema tenant_app
```

**解决**:
1. 确认用户权限：
```sql
GRANT ALL PRIVILEGES ON SCHEMA tenant_app TO legalcoop;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA tenant_app TO legalcoop;
```

### 问题：租户隔离违反

```
Error: new row violates row-level security policy
```

**解决**:
1. 确认 JWT token 中包含 `tenant_id`
2. 检查应用是否正确调用 `setTenantContext()`
3. 验证 RLS 策略配置

---

## 📞 支持

如有部署问题，请参考：
- [FILE_STORAGE_SETUP.md](FILE_STORAGE_SETUP.md) - 详细集成指南
- [FILE_STORAGE_IMPLEMENTATION.md](FILE_STORAGE_IMPLEMENTATION.md) - 实现细节
- 规范文档：[6.3.1 文件存储中心硬约束](../LegalCoop_登录与多租户身份体系规范_v1.1_硬约束增强版.md#631-文件存储中心硬约束增强版v2)

---

**最后更新**: 2026-04-08  
**版本**: v1.0（正式发布）
