-- 迟延利息模块法律合规性修正
-- 1. 回款事件增加 settlement_type 字段（清偿方式审计追踪）
-- 2. 注：清偿顺序由代码层修正为法定顺序（一般利息→本金→加倍利息），无 DDL 变更

ALTER TABLE tenant_app.case_delay_payment_events
    ADD COLUMN IF NOT EXISTS settlement_type VARCHAR(32) DEFAULT NULL;

COMMENT ON COLUMN tenant_app.case_delay_payment_events.settlement_type
    IS '清偿类型: VOLUNTARY(自愿履行) / COURT_SEIZURE(法院扣划) / AUCTION(拍卖变卖) / DEBT_OFFSET(以物抵债) / OTHER_REALIZATION(其他)';
