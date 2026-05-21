-- V20260326_9801: Delay interest hardening (idempotency and query performance)

CREATE UNIQUE INDEX IF NOT EXISTS uq_delay_payment_event_idem
ON tenant_app.case_delay_payment_events(
  tenant_id,
  case_id,
  (extra_json ->> 'idempotencyKey')
)
WHERE enabled = TRUE AND (extra_json ? 'idempotencyKey');

CREATE INDEX IF NOT EXISTS idx_delay_calc_runs_case_status
ON tenant_app.case_delay_calc_runs(tenant_id, case_id, status, created_at DESC);
