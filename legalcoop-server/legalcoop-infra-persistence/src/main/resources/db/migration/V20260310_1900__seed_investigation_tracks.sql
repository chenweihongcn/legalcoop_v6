-- V20260310_1900: Seed investigation tracks + clue status variety
-- Make 2 cases have diverse clue/track data

-- Update existing clues with varied statuses
UPDATE tenant_app.asset_clues SET verification_status = 'NEW', summary = '新发现的银行账户线索，待核验' WHERE id = 'CLUE-002';
UPDATE tenant_app.asset_clues SET verification_status = 'CONFIRMED', summary = '已确认的办公楼产权，法院查封中' WHERE id = 'CLUE-003';
UPDATE tenant_app.asset_clues SET verification_status = 'VERIFYING', summary = '车辆信息核实中' WHERE id = 'CLUE-004';
UPDATE tenant_app.asset_clues SET verification_status = 'CLOSED', summary = '账户余额不足，已关闭' WHERE id = 'CLUE-005';
UPDATE tenant_app.asset_clues SET verification_status = 'CONFIRMED', summary = '子公司股权已冻结' WHERE id = 'CLUE-006';

-- Tracks for CASE-DEMO-002
INSERT INTO tenant_app.investigation_tracks (id, tenant_id, case_id, related_clue_id, type, title, note, status, operator, created_by, created_at, updated_at)
VALUES
  ('TRK-001', 'T-DEMO-001', 'CASE-DEMO-002', 'CLUE-002', 'BANK_QUERY', '工商银行账户余额查询', '向工商银行发起协查函，查询账户余额及交易流水', 'OPEN', 'U-1001', 'U-1001', now(), now()),
  ('TRK-002', 'T-DEMO-001', 'CASE-DEMO-002', 'CLUE-003', 'PROPERTY_CHECK', '不动产登记信息核验', '已前往不动产登记中心调取产权信息，确认产权归属', 'DONE', 'U-1001', 'U-1001', now() - interval '2 days', now())
ON CONFLICT (id) DO NOTHING;

-- Tracks for CASE-DEMO-003
INSERT INTO tenant_app.investigation_tracks (id, tenant_id, case_id, related_clue_id, type, title, note, status, operator, created_by, created_at, updated_at)
VALUES
  ('TRK-003', 'T-DEMO-001', 'CASE-DEMO-003', 'CLUE-004', 'VEHICLE_QUERY', '车辆登记信息查询', '通过车管所系统查询车辆登记及抵押信息', 'OPEN', 'U-1001', 'U-1001', now(), now()),
  ('TRK-004', 'T-DEMO-001', 'CASE-DEMO-003', 'CLUE-006', 'EQUITY_FREEZE', '股权冻结申请', '已向市场监督管理局提交股权冻结申请', 'DONE', 'U-1001', 'U-1001', now() - interval '1 day', now()),
  ('TRK-005', 'T-DEMO-001', 'CASE-DEMO-003', NULL, 'FIELD_VISIT', '现场走访调查', '走访被执行人注册地址，了解经营状况', 'OPEN', 'U-1001', 'U-1001', now(), now())
ON CONFLICT (id) DO NOTHING;

-- Track for T-OTHER-001 case
INSERT INTO tenant_app.investigation_tracks (id, tenant_id, case_id, related_clue_id, type, title, note, status, operator, created_by, created_at, updated_at)
VALUES
  ('TRK-006', 'T-OTHER-001', 'CASE-OTHER-002', 'CLUE-007', 'BANK_QUERY', '交通银行对公账户核查', '核查对公账户余额', 'OPEN', 'U-2001', 'U-2001', now(), now())
ON CONFLICT (id) DO NOTHING;
