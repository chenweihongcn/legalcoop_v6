-- V20260324_8800: P0 补丁 — 修复 case_lifecycle_transitions RLS 策略
-- 问题: V20260324_8700 误用 app.current_tenant_id，项目统一使用 app.current_tenant
-- 修复: 1) 重建 policy 指向 app.current_tenant  2) FORCE RLS

BEGIN;

-- 1. 幂等删除旧策略
DROP POLICY IF EXISTS tenant_isolation_lifecycle_trans
  ON tenant_app.case_lifecycle_transitions;

-- 2. 创建正确的 RLS 策略（对齐 app.current_tenant）
CREATE POLICY tenant_isolation_lifecycle_trans
  ON tenant_app.case_lifecycle_transitions
  USING  (tenant_id = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true));

-- 3. FORCE RLS（表所有者也受策略约束）
ALTER TABLE tenant_app.case_lifecycle_transitions FORCE ROW LEVEL SECURITY;

COMMIT;
