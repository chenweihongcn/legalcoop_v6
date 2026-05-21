-- V20260310_3200: Seed fund data + RBAC

-- CASE-DEMO-001: 3 transactions (1 fully allocated RECEIPT, 1 partially allocated RECEIPT, 1 EXPENSE)
INSERT INTO tenant_app.case_fund_transactions (id, tenant_id, case_id, type, status, amount, currency, payer_name, reference_no, occurred_at, note, created_by, created_at)
VALUES
  ('TXN-001', 'T-DEMO-001', 'CASE-DEMO-001', 'RECEIPT', 'CONFIRMED', 500000.00, 'CNY', '张三', 'PAY-2026-001', now() - interval '20 days', '执行款到账', 'U-1001', now() - interval '20 days'),
  ('TXN-002', 'T-DEMO-001', 'CASE-DEMO-001', 'RECEIPT', 'CONFIRMED', 200000.00, 'CNY', '张三（追加）', 'PAY-2026-002', now() - interval '10 days', '追加到账款', 'U-1001', now() - interval '10 days'),
  ('TXN-003', 'T-DEMO-001', 'CASE-DEMO-001', 'EXPENSE', 'CONFIRMED', 5000.00, 'CNY', NULL, 'EXP-2026-001', now() - interval '8 days', '评估费', 'U-1001', now() - interval '8 days')
ON CONFLICT (id) DO NOTHING;

-- CASE-DEMO-002: 1 pending transaction
INSERT INTO tenant_app.case_fund_transactions (id, tenant_id, case_id, type, status, amount, currency, payer_name, reference_no, occurred_at, note, created_by, created_at)
VALUES
  ('TXN-004', 'T-DEMO-001', 'CASE-DEMO-002', 'RECEIPT', 'PENDING', 100000.00, 'CNY', '李四', 'PAY-2026-003', now() - interval '3 days', '待确认到账', 'U-1001', now() - interval '3 days')
ON CONFLICT (id) DO NOTHING;

-- Allocations: TXN-001 fully allocated (500000), TXN-002 partially (80000 of 200000)
INSERT INTO tenant_app.case_fund_allocations (id, tenant_id, case_id, source_transaction_id, allocation_type, amount, currency, receiver_type, receiver_name, note, created_by, created_at)
VALUES
  ('ALLOC-001', 'T-DEMO-001', 'CASE-DEMO-001', 'TXN-001', 'CLIENT_RETURN', 450000.00, 'CNY', 'APPLICANT', '王五（申请人）', '返还申请人', 'U-1001', now() - interval '15 days'),
  ('ALLOC-002', 'T-DEMO-001', 'CASE-DEMO-001', 'TXN-001', 'LAW_FEE', 50000.00, 'CNY', 'LAW_FIRM', '律所服务费', '律师费扣除', 'U-1001', now() - interval '15 days'),
  ('ALLOC-003', 'T-DEMO-001', 'CASE-DEMO-001', 'TXN-002', 'ENFORCEMENT_FEE', 80000.00, 'CNY', 'COURT', '法院执行费', '执行费', 'U-1001', now() - interval '5 days')
ON CONFLICT (id) DO NOTHING;

-- Fund RBAC
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
  ('RP-D70', 'ROLE-DEMO-OPS', 'fund.view'),
  ('RP-D71', 'ROLE-DEMO-OPS', 'fund.transaction.create'),
  ('RP-D72', 'ROLE-DEMO-OPS', 'fund.allocation.create'),
  ('RP-D73', 'ROLE-DEMO-VIEW', 'fund.view'),
  ('RP-O70', 'ROLE-OTHER-OPS', 'fund.view'),
  ('RP-O71', 'ROLE-OTHER-OPS', 'fund.transaction.create'),
  ('RP-O72', 'ROLE-OTHER-OPS', 'fund.allocation.create')
ON CONFLICT (id) DO NOTHING;
