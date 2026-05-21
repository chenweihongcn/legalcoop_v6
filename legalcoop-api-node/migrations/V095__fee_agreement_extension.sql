-- V095: Extend case_fee_agreements for §3.1 structured fee types + §3.5 settlement
-- fee_type: RISK (风险代理), FIXED (固定费), HYBRID (混合收费), HOURLY

-- Add base_fee for HYBRID type
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_fee_agreements' AND column_name='base_fee') THEN
    ALTER TABLE tenant_app.case_fee_agreements ADD COLUMN base_fee NUMERIC(19,4);
  END IF;
END $$;

-- Add minimum_fee for RISK type (保底费用)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_fee_agreements' AND column_name='minimum_fee') THEN
    ALTER TABLE tenant_app.case_fee_agreements ADD COLUMN minimum_fee NUMERIC(19,4);
  END IF;
END $$;

-- Add has_minimum_fee flag
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_fee_agreements' AND column_name='has_minimum_fee') THEN
    ALTER TABLE tenant_app.case_fee_agreements ADD COLUMN has_minimum_fee BOOLEAN DEFAULT FALSE;
  END IF;
END $$;

-- Add payment_schedule JSONB for FIXED type (分期支付计划)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_fee_agreements' AND column_name='payment_schedule') THEN
    ALTER TABLE tenant_app.case_fee_agreements ADD COLUMN payment_schedule JSONB;
  END IF;
END $$;

-- Add formula_template to record which formula template was used
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_fee_agreements' AND column_name='formula_template') THEN
    ALTER TABLE tenant_app.case_fee_agreements ADD COLUMN formula_template VARCHAR(64);
  END IF;
END $$;

COMMENT ON COLUMN tenant_app.case_fee_agreements.base_fee IS '基础费(HYBRID混合收费)';
COMMENT ON COLUMN tenant_app.case_fee_agreements.minimum_fee IS '保底费用(RISK风险代理)';
COMMENT ON COLUMN tenant_app.case_fee_agreements.has_minimum_fee IS '是否有保底(RISK风险代理)';
COMMENT ON COLUMN tenant_app.case_fee_agreements.payment_schedule IS '分期计划JSON(FIXED固定费)';
COMMENT ON COLUMN tenant_app.case_fee_agreements.formula_template IS '收费公式模板标识';
