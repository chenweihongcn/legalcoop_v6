-- V094: 尽调备忘录 + 标的结构化字段（§3.2 of 02_业务工作流.md）
-- 新增列：利息金额、违约金金额、执行依据文号、尽调备忘录

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='interest_amount')
  THEN
    ALTER TABLE tenant_app.cases ADD COLUMN interest_amount NUMERIC;
    COMMENT ON COLUMN tenant_app.cases.interest_amount IS '利息金额（标的拆分）';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='penalty_amount')
  THEN
    ALTER TABLE tenant_app.cases ADD COLUMN penalty_amount NUMERIC;
    COMMENT ON COLUMN tenant_app.cases.penalty_amount IS '违约金金额（标的拆分）';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='execution_basis_no')
  THEN
    ALTER TABLE tenant_app.cases ADD COLUMN execution_basis_no VARCHAR(255);
    COMMENT ON COLUMN tenant_app.cases.execution_basis_no IS '执行依据文号（如判决书案号）';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='due_diligence_memo')
  THEN
    ALTER TABLE tenant_app.cases ADD COLUMN due_diligence_memo TEXT;
    COMMENT ON COLUMN tenant_app.cases.due_diligence_memo IS '尽调备忘录（自由文本）';
  END IF;
END $$;
