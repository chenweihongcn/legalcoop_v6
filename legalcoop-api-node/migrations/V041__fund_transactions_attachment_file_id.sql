-- Ensure legacy production schemas have attachment_file_id for fund transactions.
DO $$
BEGIN
  ALTER TABLE IF EXISTS tenant_app.case_fund_transactions  
    ADD COLUMN IF NOT EXISTS attachment_file_id TEXT;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V041__fund_transactions_attachment_file_id.sql] ALTER TABLE IF EXISTS tenant_app.case_fund_transactions: %', SQLERRM;
END $$;
