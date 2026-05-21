-- V049: Fix stage transition rules — enforce strictly linear forward-only 1→2→3→4→5→6→7→8
-- Removes two invalid rules seeded by V040:
--   RESTORED_ENFORCEMENT → POST_TERMINATION_THIS_TIME_MANAGING  (7→6, backward — INVALID)
--   FIRST_ENFORCEMENT    → POST_TERMINATED_EXECUTION             (5→8, skip    — INVALID)

DELETE FROM tenant_app.case_stage_transition_rule
WHERE from_main_status_code = 'RESTORED_ENFORCEMENT'
  AND to_main_status_code   = 'POST_TERMINATION_THIS_TIME_MANAGING';

DELETE FROM tenant_app.case_stage_transition_rule
WHERE from_main_status_code = 'FIRST_ENFORCEMENT'
  AND to_main_status_code   = 'POST_TERMINATED_EXECUTION';
