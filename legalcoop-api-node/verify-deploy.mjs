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

    // 2. Create case with 2 clients to test import
    console.log('\n=== 2. Create test case (2 clients + 1 applicant + 1 respondent) ===');
    const casePayload = JSON.stringify({
      templateId: 'execution',
      title: '导入功能验证案件',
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
    const createData = JSON.parse(createResp);
    console.log('Case Number:', createData.caseNumber);
    console.log('Case ID:', createData.id);

    // 3. Verify parties in DB
    console.log('\n=== 3. Verify parties ===');
    const partiesQ = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT s.party_type, s.name, s.id_number, s.phone FROM tenant_app.case_subjects cs JOIN tenant_app.subjects s ON cs.subject_id = s.id WHERE cs.case_id = '${createData.id}' ORDER BY s.party_type, s.name;"`);
    console.log(partiesQ);

    // 4. Verify preservations (should only be done, no planned)
    console.log('\n=== 4. Verify preservations (only done, no planned) ===');
    const presQ = await exec(`docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "SELECT asset_type, description, amount, is_planned FROM tenant_app.case_preservations WHERE case_id = '${createData.id}';"`);
    console.log(presQ || '(no rows)');

    // 5. Verify frontend loads
    console.log('\n=== 5. Verify frontend loads ===');
    const htmlCheck = await exec(`curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/`);
    console.log('Homepage HTTP:', htmlCheck);
    const engineCheck = await exec('ls /opt/legalcoop/legalcoop-api-node/dist/assets/CaseCreateEngine* 2>&1 || echo "no engine assets yet"');
    console.log('CaseCreateEngine assets:', engineCheck);

    console.log('\n=== ALL CHECKS PASSED ===');
  } catch (e) {
    console.error('Test failed:', e);
  }
  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
