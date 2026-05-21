import { Client } from 'ssh2';

const conn = new Client();
const exec = (cmd) => new Promise((resolve, reject) => {
  conn.exec(cmd, (err, stream) => {
    if (err) return reject(err);
    let out = '', stderr = '';
    stream.on('data', (d) => out += d);
    stream.stderr.on('data', (d) => stderr += d);
    stream.on('close', (code) => resolve({ out: out.trim(), err: stderr.trim(), code }));
  });
});

conn.on('ready', async () => {
  try {
    // 1. Create case_preservations table
    console.log('=== Creating case_preservations table ===');
    const createTableSQL = `
CREATE TABLE IF NOT EXISTS tenant_app.case_preservations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  case_id TEXT NOT NULL REFERENCES tenant_app.cases(id),
  property_desc TEXT,
  method TEXT,
  priority TEXT,
  court TEXT,
  doc_no TEXT,
  start_date DATE,
  end_date DATE,
  is_planned BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_case_preservations_case ON tenant_app.case_preservations(case_id);
CREATE INDEX IF NOT EXISTS idx_case_preservations_tenant ON tenant_app.case_preservations(tenant_id);
ALTER TABLE tenant_app.case_preservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS case_preservations_tenant_isolation ON tenant_app.case_preservations
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
`;
    const r1 = await exec(`docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop << 'SQLEOF'\n${createTableSQL}\nSQLEOF`);
    console.log('Result:', r1.out || r1.err);

    // 2. Verify table exists
    console.log('\n=== Verify table creation ===');
    const r2 = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_preservations' ORDER BY ordinal_position;"`);
    console.log('Columns:', r2.out || r2.err);

    // 3. Now re-test case creation
    console.log('\n=== Re-test case creation ===');
    const loginResp = await exec(`curl -s -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin123"}'`);
    const token = JSON.parse(loginResp.out).accessToken;

    const casePayload = JSON.stringify({
      caseName: '导入功能验证案件',
      clientName: '张三',
      stageCode: 'PRE_FILING',
      riskLevel: 'MEDIUM',
      caseType: 'exec_full',
      principalAmount: '100000',
      status: 'ACTIVE',
      causeOfAction: '民间借贷纠纷',
      subjects: [
        { type:'client', name:'张三', idNumber:'110101199001012345', phone:'13800001111', address:'北京市朝阳区' },
        { type:'client', name:'李四', idNumber:'310101199205054321', phone:'13900002222', address:'上海市浦东新区' },
        { type:'applicant', name:'王五', idNumber:'440101199303031234', phone:'13700003333', address:'广州市天河区' },
        { type:'respondent', name:'赵六', idNumber:'500101199404045678', phone:'13600004444', address:'重庆市渝北区' }
      ],
      claimItems: [
        { category:'PRINCIPAL', label:'借款本金', amount:100000 }
      ],
      preservationsDone: [
        { propertyDesc:'工商银行6222账户', method:'冻结', priority:'HIGH', court:'北京市朝阳区法院', docNo:'(2025)京0105执保100号', startDate:'2025-01-15', endDate:'2025-07-15' }
      ]
    });

    await exec(`echo '${casePayload.replace(/'/g, "'\\''")}' > /tmp/test_case.json`);
    const createResp = await exec(`curl -s -X POST http://localhost:3000/api/tenant/cases -H 'Content-Type: application/json' -H 'Authorization: Bearer ${token}' -d @/tmp/test_case.json`);
    console.log('Create response:', createResp.out.substring(0, 600));

    let caseId;
    try {
      const d = JSON.parse(createResp.out);
      caseId = d?.data?.caseId;
      console.log('Case ID:', caseId);
      console.log('Case No:', d?.data?.caseNo);
    } catch(e) {}

    if (caseId) {
      // 4. Verify subjects
      console.log('\n=== Verify subjects ===');
      const r3 = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT s.name, s.id_number, cs.role_in_case FROM tenant_app.case_subjects cs JOIN tenant_app.subjects s ON cs.subject_id = s.id WHERE cs.case_id = '${caseId}' ORDER BY cs.role_in_case, s.name;"`);
      console.log(r3.out);

      // 5. Verify preservations (only done)
      console.log('\n=== Verify preservations (only done, no planned) ===');
      const r4 = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT property_desc, court, is_planned FROM tenant_app.case_preservations WHERE case_id = '${caseId}';"`);
      console.log(r4.out || '(no rows)');
    }

    console.log('\n=== ALL DONE ===');
  } catch (e) {
    console.error('Failed:', e);
  }
  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
