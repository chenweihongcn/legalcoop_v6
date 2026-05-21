import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

// Run V075 migration
const sql = `
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_collaborations' AND column_name='client_visible')
  THEN
    ALTER TABLE tenant_app.case_collaborations ADD COLUMN client_visible BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_collaborations' AND column_name='client_summary')
  THEN
    ALTER TABLE tenant_app.case_collaborations ADD COLUMN client_summary TEXT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_collab_client_visible
  ON tenant_app.case_collaborations (tenant_id, case_id, client_visible)
  WHERE client_visible = TRUE;

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_collaborations TO legalcoop;
`;

const r = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "${sql.replace(/"/g, '\\"')}"`);
console.log('STDOUT:', r.stdout);
if (r.stderr) console.log('STDERR:', r.stderr);

// Verify columns
const r2 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -c "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_collaborations' AND column_name IN ('client_visible','client_summary');"`);
console.log('Verify:', r2.stdout);

ssh.dispose();
