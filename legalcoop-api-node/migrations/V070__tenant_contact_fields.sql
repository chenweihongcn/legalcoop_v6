-- V070: Add optional contact fields for trial-apply
DO $$ BEGIN
  ALTER TABLE platform_app.tenants ADD COLUMN contact_email VARCHAR(255);
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE platform_app.tenants ADD COLUMN contact_city VARCHAR(100);
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
