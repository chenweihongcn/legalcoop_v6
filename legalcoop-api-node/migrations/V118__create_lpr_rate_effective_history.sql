-- V118: Create platform LPR effective history table
-- 统一以 Tushare shibor_lpr 作为唯一来源，按品种记录真实变动节点。

BEGIN;

CREATE TABLE IF NOT EXISTS platform_app.lpr_rate_effective_history (
    id              VARCHAR(64) PRIMARY KEY,
    product         VARCHAR(8) NOT NULL,
    rate            NUMERIC(10,6) NOT NULL,
    effective_date  DATE NOT NULL,
    source          VARCHAR(32) NOT NULL DEFAULT 'TUSHARE',
    source_date     DATE NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_lpr_rate_product CHECK (product IN ('1Y', '5Y')),
    CONSTRAINT chk_lpr_rate_source CHECK (source = 'TUSHARE')
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_lpr_rate_effective_history_product_date
    ON platform_app.lpr_rate_effective_history(product, effective_date);

CREATE INDEX IF NOT EXISTS idx_lpr_rate_effective_history_lookup
    ON platform_app.lpr_rate_effective_history(product, effective_date DESC);

COMMENT ON TABLE platform_app.lpr_rate_effective_history IS 'LPR 分品种有效利率历史表，仅记录 1Y / 5Y 发生变化时的生效节点';
COMMENT ON COLUMN platform_app.lpr_rate_effective_history.product IS 'LPR 品种：1Y=1年期LPR，5Y=5年期以上LPR';
COMMENT ON COLUMN platform_app.lpr_rate_effective_history.rate IS '年利率小数，如 0.0345 = 3.45%，前后端和计算逻辑统一使用小数';
COMMENT ON COLUMN platform_app.lpr_rate_effective_history.effective_date IS '该品种利率生效日期（来源于 Tushare shibor_lpr.date）';
COMMENT ON COLUMN platform_app.lpr_rate_effective_history.source IS '固定为 TUSHARE';
COMMENT ON COLUMN platform_app.lpr_rate_effective_history.source_date IS '原始数据日期，通常与 effective_date 相同';

CREATE OR REPLACE FUNCTION platform_app.touch_lpr_rate_effective_history()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_touch_lpr_rate_effective_history ON platform_app.lpr_rate_effective_history;
CREATE TRIGGER trg_touch_lpr_rate_effective_history
  BEFORE UPDATE ON platform_app.lpr_rate_effective_history
  FOR EACH ROW
  EXECUTE FUNCTION platform_app.touch_lpr_rate_effective_history();

COMMIT;