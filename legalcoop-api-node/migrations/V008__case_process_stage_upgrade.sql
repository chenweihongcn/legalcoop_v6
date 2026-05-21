-- V008: 案件进程升级为 "主阶段 + 结案子类型 + 触发文书" 模型
-- 新增字段: process_stage, close_type, trigger_doc_type, trigger_doc_no, trigger_doc_date
-- 新增阶段流转历史表: case_stage_transitions
-- 保留 stage_code 只读兼容

-- ========================================================
-- 1. 新增 process_stage 字段 (新主阶段)
-- ========================================================
ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS process_stage VARCHAR(32);

COMMENT ON COLUMN tenant_app.cases.process_stage IS '新主阶段: PRE_LIT_PREP/PRE_EXEC_REVIEW/APPLY_EXEC/FIRST_EXEC/RESUME_EXEC/CLOSED';

-- ========================================================
-- 2. 新增 close_type 字段 (仅 CLOSED 时必填的结案子类型)
-- ========================================================
ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS close_type VARCHAR(32);

COMMENT ON COLUMN tenant_app.cases.close_type IS '结案子类型: TERMINATED_CLOSE/END_EXEC_CLOSE/NON_EXEC_CLOSE/REJECT_APP_CLOSE/DISMISS_CASE_CLOSE/EXEC_DONE_CLOSE';

-- ========================================================
-- 3. 新增触发凭证字段 (记录最近一次阶段流转的触发文书)
-- ========================================================
ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS trigger_doc_type VARCHAR(64);

ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS trigger_doc_no VARCHAR(128);

ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS trigger_doc_date DATE;

COMMENT ON COLUMN tenant_app.cases.trigger_doc_type IS '最近触发文书类型';
COMMENT ON COLUMN tenant_app.cases.trigger_doc_no IS '最近触发文书编号';
COMMENT ON COLUMN tenant_app.cases.trigger_doc_date IS '最近触发文书日期';

-- ========================================================
-- 4. CHECK 约束: process_stage 只能是6个合法值
-- ========================================================
ALTER TABLE tenant_app.cases
  ADD CONSTRAINT chk_cases_process_stage
  CHECK (process_stage IS NULL OR process_stage IN (
    'PRE_LIT_PREP', 'PRE_EXEC_REVIEW', 'APPLY_EXEC',
    'FIRST_EXEC', 'RESUME_EXEC', 'CLOSED'
  ));

-- ========================================================
-- 5. CHECK 约束: close_type 只有 CLOSED 时才允许有值, 且值在枚举范围
-- ========================================================
ALTER TABLE tenant_app.cases
  ADD CONSTRAINT chk_cases_close_type
  CHECK (
    -- CLOSED 时: close_type 必须非空且在枚举内
    (process_stage = 'CLOSED' AND close_type IN (
      'TERMINATED_CLOSE', 'END_EXEC_CLOSE', 'NON_EXEC_CLOSE',
      'REJECT_APP_CLOSE', 'DISMISS_CASE_CLOSE', 'EXEC_DONE_CLOSE',
      'SETTLED_CLOSE'
    ))
    OR
    -- 非 CLOSED 时: close_type 必须为空
    (process_stage <> 'CLOSED' AND close_type IS NULL)
  );

-- ========================================================
-- 6. 索引: process_stage 查询加速
-- ========================================================
CREATE INDEX IF NOT EXISTS idx_cases_tenant_process_stage
  ON tenant_app.cases(tenant_id, process_stage);

-- ========================================================
-- 7. 阶段流转历史表 (审计级完整记录)
-- ========================================================
CREATE TABLE IF NOT EXISTS tenant_app.case_stage_transitions (
  id              VARCHAR(40) PRIMARY KEY,
  tenant_id       VARCHAR(40) NOT NULL,
  case_id         VARCHAR(40) NOT NULL,
  from_stage      VARCHAR(32),
  to_stage        VARCHAR(32) NOT NULL,
  close_type      VARCHAR(32),
  trigger_doc_type VARCHAR(64) NOT NULL,
  trigger_doc_no  VARCHAR(128) NOT NULL,
  trigger_doc_date DATE NOT NULL,
  operator_id     VARCHAR(40) NOT NULL,
  remark          TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT fk_stage_trans_case FOREIGN KEY (case_id)
    REFERENCES tenant_app.cases(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_stage_trans_tenant_case
  ON tenant_app.case_stage_transitions(tenant_id, case_id);

CREATE INDEX IF NOT EXISTS idx_stage_trans_created
  ON tenant_app.case_stage_transitions(tenant_id, created_at);

COMMENT ON TABLE tenant_app.case_stage_transitions IS '案件阶段流转历史，每次阶段变更记录触发文书';

-- ========================================================
-- 8. 历史数据迁移: 旧 stage_code -> 新 process_stage 映射
-- ========================================================
UPDATE tenant_app.cases SET process_stage = CASE
  WHEN stage_code IN ('INTAKE', 'FILING', 'PRE_FILING', 'REVIEW')
    THEN 'PRE_LIT_PREP'
  WHEN stage_code IN ('INVESTIGATE')
    THEN 'PRE_EXEC_REVIEW'
  WHEN stage_code IN ('EXECUTE')
    THEN 'APPLY_EXEC'
  WHEN stage_code IN ('ENFORCE', 'IN_EXECUTION')
    THEN 'FIRST_EXEC'
  WHEN stage_code IN ('SETTLE', 'SETTLEMENT')
    THEN 'CLOSED'
  WHEN stage_code IN ('RESUMED_EXEC')
    THEN 'RESUME_EXEC'
  WHEN stage_code IN ('EXEC_COMPLETED', 'CLOSED', 'ARCHIVED',
                       'PAUSED', 'SUSPENDED', 'HOLD',
                       'WITHDRAWN', 'TERMINATED_MANDATE', 'CANCELLED_MANDATE')
    THEN 'CLOSED'
  ELSE 'PRE_LIT_PREP'
END
WHERE process_stage IS NULL;

-- 对已映射到 CLOSED 的旧值, 推断 close_type
UPDATE tenant_app.cases SET close_type = CASE
  WHEN stage_code IN ('EXEC_COMPLETED')           THEN 'EXEC_DONE_CLOSE'
  WHEN stage_code IN ('CLOSED', 'ARCHIVED')        THEN 'EXEC_DONE_CLOSE'
  WHEN stage_code IN ('SETTLE', 'SETTLEMENT')
                                                    THEN 'SETTLED_CLOSE'
  WHEN stage_code IN ('WITHDRAWN', 'TERMINATED_MANDATE', 'CANCELLED_MANDATE')
                                                    THEN 'TERMINATED_CLOSE'
  WHEN stage_code IN ('PAUSED', 'SUSPENDED', 'HOLD')
                                                    THEN 'TERMINATED_CLOSE'
  ELSE 'EXEC_DONE_CLOSE'
END
WHERE process_stage = 'CLOSED' AND close_type IS NULL;

-- ========================================================
-- 9. 将 process_stage 设为 NOT NULL (迁移后)
-- ========================================================
ALTER TABLE tenant_app.cases
  ALTER COLUMN process_stage SET NOT NULL;

-- 结束
