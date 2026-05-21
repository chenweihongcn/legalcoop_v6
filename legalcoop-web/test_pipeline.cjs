const http = require('http');
const data = JSON.stringify({
  username: 'admin',
  password: 'admin123',
  tenantSlug: 'liangjian'
});
const options = {
  hostname: '::1',
  port: 5173,
  path: '/api/auth/login',
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), 'Host': 'liangjian.localhost' }
};
const req = http.request(options, (res) => {
  let body = '';
  res.on('data', c => body += c);
  res.on('end', () => {
    const result = JSON.parse(body);
    if (result.accessToken) {
      console.log('TOKEN=' + result.accessToken);
      // Now test case creation
      const caseData = JSON.stringify({
        caseType: 'FULL_PROCESS',
        intakeMode: 'STANDARD',
        submitIntent: 'RETURN_LIST',
        baseInfo: { caseName: 'E2E-Pipeline-Test', amountValueType: 'EXACT' },
        clientInfo: { clientName: 'TestClient' },
        roleAssignments: { principalId: result.userId || 'admin', assistantIds: [] },
        parties: [],
        businessData: {},
        claimItems: [],
        clues: [],
        assets: [],
        attachments: [],
        fullProcessProfile: { entryStage: 'CONSULTATION_ASSESSMENT' }
      });
      const caseOpts = {
        hostname: '::1',
        port: 5173,
        path: '/api/tenant/cases',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(caseData),
          'Authorization': 'Bearer ' + result.accessToken,
          'Host': 'liangjian.localhost'
        }
      };
      const caseReq = http.request(caseOpts, (caseRes) => {
        let caseBody = '';
        caseRes.on('data', c => caseBody += c);
        caseRes.on('end', () => {
          console.log('STATUS=' + caseRes.statusCode);
          console.log('RESPONSE=' + caseBody);
        });
      });
      caseReq.write(caseData);
      caseReq.end();
    } else {
      console.log('LOGIN_FAILED=' + body);
    }
  });
});
req.write(data);
req.end();
