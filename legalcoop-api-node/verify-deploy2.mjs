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

    // 2. Raw response from case creation
    console.log('\n=== 2. Create test case ===');
    const casePayload = JSON.stringify({
      templateId: 'execution',
      title: '导入功能验证案件V2',
      parties: [
        { type:'client', name:'张三', idNumber:'110101199001012345', phone:'13800001111', address:'北京市朝阳区' },
        { type:'client', name:'李四', idNumber:'310101199205054321', phone:'13900002222', address:'上海市浦东新区' },
        { type:'applicant', name:'王五', idNumber:'440101199303031234', phone:'13700003333', address:'广州市天河区' },
        { type:'respondent', name:'赵六', idNumber:'500101199404045678', phone:'13600004444', address:'重庆市渝北区' }
      ],
      claimItems: [
        { category:'PRINCIPAL', label:'借款本金', amount:100000 }
      ],
      preservationsDone: [
        { assetType:'bank_account', description:'工商银行账户冻结', amount:50000, courtName:'北京市朝阳区法院', preservationDate:'2025-01-15', expirationDate:'2025-07-15', status:'frozen' }
      ]
    });
    const createResp = await exec(`curl -s -X POST http://localhost:3000/api/cases -H 'Content-Type: application/json' -H 'Authorization: Bearer ${token}' -d '${casePayload.replace(/'/g, "'\\''")}'`);
    console.log('Raw response (first 500 chars):', createResp.substring(0, 500));

    // Parse the response to get case id
    let caseId;
    try {
      const createData = JSON.parse(createResp);
      caseId = createData.id || createData.caseId || createData.case_id;
      console.log('Found case ID:', caseId);
      console.log('Found case number:', createData.caseNumber || createData.case_number);
    } catch(e) {
      console.log('Parse error, checking response format');
    }

    // 3. Check subjects schema
    console.log('\n=== 3. Check DB schema ===');
    const subjectCols = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='subjects' ORDER BY ordinal_position;"`);
    console.log('subjects columns:', subjectCols);

    const caseSubjectCols = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_subjects' ORDER BY ordinal_position;"`);
    console.log('\ncase_subjects columns:', caseSubjectCols);

    // Check preservation-related tables
    const presTables = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT table_name FROM information_schema.tables WHERE table_schema='tenant_app' AND table_name LIKE '%preserv%';"`);
    console.log('\nPreservation tables:', presTables || '(none)');

    // Check all case-related tables
    const caseTables = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT table_name FROM information_schema.tables WHERE table_schema='tenant_app' AND table_name LIKE 'case%' ORDER BY table_name;"`);
    console.log('\nAll case_* tables:', caseTables);

    // 4. Verify frontend assets deployed
    console.log('\n=== 4. Verify frontend assets ===');
    const assetCount = await exec('ls /opt/legalcoop/legalcoop-api-node/dist/assets/ | wc -l');
    console.log('Asset files count:', assetCount);
    const hasEngine = await exec('ls /opt/legalcoop/legalcoop-api-node/dist/assets/CaseCreateEngine* 2>&1 || echo "no engine assets yet"');
    console.log('CaseCreateEngine files:', hasEngine);

    // 5. Check PM2 status
    console.log('\n=== 5. PM2 Status ===');
    const pm2 = await exec('pm2 list --no-color');
    console.log(pm2);

    // 6. Check recent PM2 logs (ensure no crash)
    console.log('\n=== 6. PM2 logs (last 5 lines) ===');
    const logs = await exec('pm2 logs legalcoop-api --nostream --lines 5 --no-color 2>&1');
    console.log(logs);

  } catch (e) {
    console.error('Test failed:', e);
  }
  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
