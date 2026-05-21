-- V009: 修复 close_type 约束 + SETTLE/SETTLEMENT 历史映射错误
--
-- 问题 1: close_type 约束只校验了 "close_type 非空时必须在枚举内"
--         缺失: process_stage='CLOSED' 时 close_type 不可为空
-- 问题 2: SETTLE/SETTLEMENT 被映射到 FIRST_EXEC（首次执行），
--         应映射到 CLOSED + SETTLED_CLOSE

-- ========================================================
-- 1. 先修复映射错误（在更严格约束生效前）
-- ========================================================

-- 1a. SETTLE/SETTLEMENT 数据被错误地映射到 FIRST_EXEC，修正为 CLOSED + SETTLED_CLOSE
UPDATE tenant_app.cases
SET process_stage = 'CLOSED',
    close_type    = 'SETTLED_CLOSE'
WHERE stage_code IN ('SETTLE', 'SETTLEMENT')
  AND process_stage = 'FIRST_EXEC';

-- 1b. 确保所有 process_stage='CLOSED' 的行都有 close_type
--     （兜底: 如果有遗漏的 CLOSED 行没分配 close_type）
UPDATE tenant_app.cases
SET close_type = 'EXEC_DONE_CLOSE'
WHERE process_stage = 'CLOSED'
  AND close_type IS NULL;

-- ========================================================
-- 2. 替换原有 close_type 约束为双向强约束
-- ========================================================
ALTER TABLE tenant_app.cases DROP CONSTRAINT IF EXISTS chk_cases_close_type;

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

-- 结束
