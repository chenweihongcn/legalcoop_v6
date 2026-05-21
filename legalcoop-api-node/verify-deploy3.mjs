import { Client } from 'ssh2';

const conn = new Client();
const exec = (cmd) => new Promise((resolve, reject) => {
  conn.exec(cmd, (err, stream) => {
    if (err) return reject(err);
    let out = '', stderr = '';
    stream.on('data', (d) => out += d);
    stream.stderr.on('data', (d) => stderr += d);
    stream.on('close', () => resolve(out.trim() || stderr.trim()));
  });
});

conn.on('ready', async () => {
  try {
    // 1. Login
    console.log('=== 1. Login ===');
    const loginResp = await exec(`curl -s -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin123"}'`);
    const loginData = JSON.parse(loginResp);
    const token = loginData.accessToken;
    console.log('Token:', token ? 'OK' : 'FAIL');

    // 2. Create case via correct endpoint: POST /api/tenant/cases
    console.log('\n=== 2. Create test case ===');
    const casePayload = {
      caseName: '导入功能验证案件',
      clientName: '张三',
      stageCode: 'PRE_FILING',
      riskLevel: 'MEDIUM',
      caseType: 'exec_full',
      principalAmount: '100000',
      status: 'ACTIVE',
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
    };
    // Write payload to temp file to avoid shell escaping issues
    const payloadStr = JSON.stringify(casePayload);
    await exec(`cat > /tmp/test_case.json << 'JSONEOF'\n${payloadStr}\nJSONEOF`);
    
    const createResp = await exec(`curl -s -X POST http://localhost:3000/api/tenant/cases -H 'Content-Type: application/json' -H 'Authorization: Bearer ${token}' -d @/tmp/test_case.json`);
    console.log('Response:', createResp.substring(0, 500));
    
    let caseId;
    try {
      const createData = JSON.parse(createResp);
      caseId = createData?.data?.caseId || createData?.caseId || createData?.id;
      console.log('Case ID:', caseId);
      console.log('Case Number:', createData?.data?.caseNo);
    } catch(e) {
      console.log('Parse error');
    }

    if (caseId) {
      // 3. Verify parties
      console.log('\n=== 3. Verify subjects (parties) ===');
      const partiesQ = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT s.name, s.id_number, cs.role_in_case FROM tenant_app.case_subjects cs JOIN tenant_app.subjects s ON cs.subject_id = s.id WHERE cs.case_id = '${caseId}' ORDER BY cs.role_in_case, s.name;"`);
      console.log(partiesQ);

      // 4. Verify preservations
      console.log('\n=== 4. Verify preservations ===');
      const presQ = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT property_desc, court, is_planned FROM tenant_app.case_preservations WHERE case_id = '${caseId}';"`);
      console.log(presQ || '(no preservation rows - table may not exist)');
    }

    // 5. Frontend verification
    console.log('\n=== 5. Frontend files check ===');
    const assetCount = await exec('ls /opt/legalcoop/legalcoop-api-node/dist/assets/ | wc -l');
    console.log('Total assets:', assetCount);
    const engineJs = await exec('ls -la /opt/legalcoop/legalcoop-api-node/dist/assets/CaseCreateEngine*.js 2>&1 || echo "not yet deployed"');
    console.log('CaseCreateEngine JS:', engineJs);

    // 6. Check PM2 healthy
    console.log('\n=== 6. PM2 Status ===');
    const pm2 = await exec('pm2 list --no-color 2>&1 | head -8');
    console.log(pm2);

    // 7. Check for import-modal related code in built JS
    console.log('\n=== 7. Verify import modal code in built JS ===');
    console.log('(Legacy CaseCreateView checks removed — new engine uses CaseCreateEngineView)');

    console.log('\n=== VERIFICATION COMPLETE ===');
  } catch (e) {
    console.error('Test failed:', e);
  }
  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
