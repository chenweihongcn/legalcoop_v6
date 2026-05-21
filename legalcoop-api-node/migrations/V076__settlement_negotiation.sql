-- V076: 和解谈判结构化
-- P1-F: 和解从"备注"变为"多轮博弈追踪+履行监控"

-- 1. case_collaborations.category CHECK 新增 SETTLEMENT
DO $$ BEGIN
  -- Drop old CHECK constraint on category
  IF EXISTS (
    SELECT 1 FROM information_schema.constraint_column_usage
    WHERE table_schema='tenant_app' AND table_name='case_collaborations' AND column_name='category'
  ) THEN
    DECLARE
      cname TEXT;
    BEGIN
      SELECT cc.constraint_name INTO cname
      FROM information_schema.constraint_column_usage ccu
      JOIN information_schema.check_constraints cc ON cc.constraint_name = ccu.constraint_name
        AND cc.constraint_schema = ccu.constraint_schema
      WHERE ccu.table_schema='tenant_app' AND ccu.table_name='case_collaborations' AND ccu.column_name='category'
      LIMIT 1;
      IF cname IS NOT NULL THEN
        EXECUTE format('ALTER TABLE tenant_app.case_collaborations DROP CONSTRAINT %I', cname);
      END IF;
    END;
  END IF;
END $$;

ALTER TABLE tenant_app.case_collaborations
  ADD CONSTRAINT case_collaborations_category_check
  CHECK (category IN ('JUDGE','AGENCY','PARTY','SETTLEMENT'));

-- 2. 和解履行计划表
CREATE TABLE IF NOT EXISTS tenant_app.settlement_compliance_plans (
  id             VARCHAR(32) PRIMARY KEY DEFAULT ('SCP-' || upper(substr(md5(random()::text), 1, 8))),
  tenant_id      VARCHAR(64)  NOT NULL,
  case_id        VARCHAR(64)  NOT NULL,
  collab_id      VARCHAR(32)  NOT NULL REFERENCES tenant_app.case_collaborations(id),
  installment_no INTEGER      NOT NULL DEFAULT 1,
  due_date       DATE         NOT NULL,
  amount         NUMERIC(18,2) NOT NULL DEFAULT 0,
  currency       VARCHAR(8)   NOT NULL DEFAULT 'CNY',
  status         VARCHAR(16)  NOT NULL DEFAULT 'PENDING'
                 CHECK (status IN ('PENDING','PAID','OVERDUE','WAIVED','CANCELLED')),
  paid_date      DATE,
  paid_amount    NUMERIC(18,2),
  fund_tx_id     VARCHAR(64),
  note           TEXT,
  alert_task_id  VARCHAR(64),
  created_by     VARCHAR(64)  NOT NULL DEFAULT 'system',
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 3. RLS
ALTER TABLE tenant_app.settlement_compliance_plans ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='settlement_compliance_plans' AND policyname='scp_tenant_isolation') THEN
    CREATE POLICY scp_tenant_isolation ON tenant_app.settlement_compliance_plans
      USING (tenant_id = current_setting('app.current_tenant', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true));
  END IF;
END $$;

-- 4. 索引
CREATE INDEX IF NOT EXISTS idx_scp_case
  ON tenant_app.settlement_compliance_plans (tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_scp_collab
  ON tenant_app.settlement_compliance_plans (collab_id);
CREATE INDEX IF NOT EXISTS idx_scp_due_status
  ON tenant_app.settlement_compliance_plans (tenant_id, due_date, status)
  WHERE status IN ('PENDING','OVERDUE');

-- 5. 协作表索引（SETTLEMENT快速查询）
CREATE INDEX IF NOT EXISTS idx_collab_settlement
  ON tenant_app.case_collaborations (tenant_id, case_id, category)
  WHERE category = 'SETTLEMENT';

-- 6. GRANT
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.settlement_compliance_plans TO legalcoop;
