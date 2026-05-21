-- Preserve immutable file audit history during tenant/team purge.
-- Append-only audit rows must not be updated or deleted by FK actions.

DO $$
BEGIN
  IF to_regclass('tenant_app.file_audit_log') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE tenant_app.file_audit_log DROP CONSTRAINT IF EXISTS fk_file_audit_tenant';
    EXECUTE 'ALTER TABLE tenant_app.file_audit_log DROP CONSTRAINT IF EXISTS fk_file_audit_file';

    EXECUTE $sql$
      ALTER TABLE tenant_app.file_audit_log
      ADD CONSTRAINT fk_file_audit_tenant
      FOREIGN KEY (tenant_id)
      REFERENCES public.tenants(id)
      ON DELETE RESTRICT
    $sql$;

    EXECUTE $sql$
      ALTER TABLE tenant_app.file_audit_log
      ADD CONSTRAINT fk_file_audit_file
      FOREIGN KEY (file_id)
      REFERENCES tenant_app.files(id)
      ON DELETE RESTRICT
    $sql$;
  END IF;
END
$$;