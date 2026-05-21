BEGIN;

ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS emergency_contact varchar(256);
ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS emergency_phone varchar(64);

COMMIT;
