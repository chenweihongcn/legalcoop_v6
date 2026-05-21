-- V078: 执行措施增强 - 法定时限引擎 + 金额三段式 + 续期/驳回/中止状态 + 措施链 + 附件
-- 依赖: V072__execution_measures.sql

-- ── 1. 新增金额三段式列 ──
ALTER TABLE tenant_app.case_execution_measures
  ADD COLUMN IF NOT EXISTS amount_applied    NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS amount_actual     NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS amount_recovered  NUMERIC(18,2) DEFAULT 0;

COMMENT ON COLUMN tenant_app.case_execution_measures.amount_applied   IS '申请金额';
COMMENT ON COLUMN tenant_app.case_execution_measures.amount_actual    IS '实际冻结/查封金额';
COMMENT ON COLUMN tenant_app.case_execution_measures.amount_recovered IS '已回款金额';

-- ── 2. 新增法定时限列 ──
ALTER TABLE tenant_app.case_execution_measures
  ADD COLUMN IF NOT EXISTS legal_deadline_days    INT,
  ADD COLUMN IF NOT EXISTS auto_effective_until   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS renewal_count          INT DEFAULT 0;

COMMENT ON COLUMN tenant_app.case_execution_measures.legal_deadline_days  IS '法定期限天数（按措施类型自动填充）';
COMMENT ON COLUMN tenant_app.case_execution_measures.auto_effective_until IS '系统自动计算的法定到期时间';
COMMENT ON COLUMN tenant_app.case_execution_measures.renewal_count        IS '续期次数';

-- ── 3. 措施链: 自引用外键 ──
ALTER TABLE tenant_app.case_execution_measures
  ADD COLUMN IF NOT EXISTS parent_measure_id TEXT;

-- FK with ON DELETE SET NULL (删除父措施时解除关联，不级联删除)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'fk_exec_measure_parent' AND table_schema = 'tenant_app'
  ) THEN
    ALTER TABLE tenant_app.case_execution_measures
      ADD CONSTRAINT fk_exec_measure_parent
      FOREIGN KEY (parent_measure_id) REFERENCES tenant_app.case_execution_measures(measure_id)
      ON DELETE SET NULL;
  END IF;
END $$;

COMMENT ON COLUMN tenant_app.case_execution_measures.parent_measure_id IS '父措施ID（措施链: 查封→评估→拍卖）';

-- ── 4. 附件支持 ──
ALTER TABLE tenant_app.case_execution_measures
  ADD COLUMN IF NOT EXISTS attachment_ids JSONB DEFAULT '[]'::jsonb;

COMMENT ON COLUMN tenant_app.case_execution_measures.attachment_ids IS '关联附件文件ID列表';

-- ── 5. 扩展状态 CHECK 约束: 增加 REJECTED / SUSPENDED / RENEWAL_APPLIED ──
-- 必须先 DROP 旧约束再 ADD 新约束（参照 V060 经验）
ALTER TABLE tenant_app.case_execution_measures
  DROP CONSTRAINT IF EXISTS chk_execution_measure_status;

ALTER TABLE tenant_app.case_execution_measures
  ADD CONSTRAINT chk_execution_measure_status
  CHECK (status IN (
    'DRAFTED', 'APPLIED', 'APPROVED', 'EXECUTED', 'EFFECTIVE',
    'EXPIRED', 'DISPOSED', 'FAILED',
    'REJECTED', 'SUSPENDED', 'RENEWAL_APPLIED'
  ));

-- ── 6. 索引优化 ──
CREATE INDEX IF NOT EXISTS idx_exec_measures_parent
  ON tenant_app.case_execution_measures(parent_measure_id)
  WHERE parent_measure_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_exec_measures_expiring_30d
  ON tenant_app.case_execution_measures(effective_until)
  WHERE effective_until IS NOT NULL AND status IN ('EFFECTIVE', 'RENEWAL_APPLIED');
