/**
 * DB Migration: Create doc_templates, doc_template_suites, doc_template_favorites tables
 *               + Add content_html, template_id to documents table
 * Run: node _migrate_doc_templates.cjs
 */
const { Client: SshClient } = require('ssh2');

const statements = [
  // 1. doc_templates
  `CREATE TABLE IF NOT EXISTS tenant_app.doc_templates (
    id VARCHAR(40) PRIMARY KEY, tenant_id VARCHAR(40), scope VARCHAR(10) NOT NULL DEFAULT 'system',
    team_id VARCHAR(40), owner_id VARCHAR(40), name VARCHAR(200) NOT NULL, description TEXT,
    category VARCHAR(50), tags TEXT[], content_html TEXT NOT NULL DEFAULT '',
    variables JSONB DEFAULT '[]'::jsonb, print_config JSONB DEFAULT '{}'::jsonb,
    usage_count INT DEFAULT 0, avg_edit_ratio DECIMAL(5,2) DEFAULT 0, suite_id VARCHAR(40),
    is_active BOOLEAN DEFAULT TRUE, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW(), created_by VARCHAR(40))`,
  // 2. doc_template_suites
  `CREATE TABLE IF NOT EXISTS tenant_app.doc_template_suites (
    id VARCHAR(40) PRIMARY KEY, tenant_id VARCHAR(40), name VARCHAR(200) NOT NULL,
    description TEXT, category VARCHAR(50), template_ids VARCHAR(40)[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(), created_by VARCHAR(40))`,
  // 3. doc_template_favorites
  `CREATE TABLE IF NOT EXISTS tenant_app.doc_template_favorites (
    id VARCHAR(40) PRIMARY KEY, tenant_id VARCHAR(40) NOT NULL, user_id VARCHAR(40) NOT NULL,
    template_id VARCHAR(40) NOT NULL, folder VARCHAR(100) DEFAULT '默认',
    created_at TIMESTAMPTZ DEFAULT NOW(), UNIQUE(user_id, template_id))`,
  // 4. documents add columns
  `ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS content_html TEXT DEFAULT ''`,
  `ALTER TABLE tenant_app.documents ADD COLUMN IF NOT EXISTS template_id VARCHAR(40)`,
  // 5. RLS
  `ALTER TABLE tenant_app.doc_templates ENABLE ROW LEVEL SECURITY`,
  // 6. Verify
  `SELECT 'doc_templates' AS tbl, count(*) FROM tenant_app.doc_templates UNION ALL SELECT 'doc_template_suites', count(*) FROM tenant_app.doc_template_suites UNION ALL SELECT 'doc_template_favorites', count(*) FROM tenant_app.doc_template_favorites`,
  `SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='documents' AND column_name IN ('content_html','template_id') ORDER BY column_name`,
];

const conn = new SshClient();
conn.on('ready', () => {
  console.log('[SSH] Connected');
  let idx = 0;
  function runNext() {
    if (idx >= statements.length) { console.log('[DONE] All migrations complete'); conn.end(); return; }
    const sql = statements[idx++];
    const label = sql.substring(0, 60).replace(/\n/g, ' ');
    console.log(`\n[${idx}/${statements.length}] ${label}...`);
    const escaped = sql.replace(/'/g, "'\\''");
    conn.exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c '${escaped}'`, (err, stream) => {
      if (err) { console.error('SSH exec error:', err); conn.end(); return; }
      stream.on('data', d => process.stdout.write(String(d)));
      stream.stderr.on('data', d => process.stderr.write(String(d)));
      stream.on('close', () => runNext());
    });
  }
  runNext();
});
conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
