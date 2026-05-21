import { NodeSSH } from 'node-ssh';

const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

  const loginCmd = "curl -s -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin\",\"password\":\"admin123\"}'";
  const loginRes = await ssh.execCommand(loginCmd);
  const loginRaw = String(loginRes.stdout || '').trim();

  let token = '';
  try {
    const obj = JSON.parse(loginRaw || '{}');
    token = obj.accessToken || obj?.data?.accessToken || '';
  } catch {
    // ignore
  }

  if (!token) {
    console.log('LOGIN_FAILED');
    console.log(loginRaw || loginRes.stderr || '(empty)');
    ssh.dispose();
    process.exit(1);
  }

  const probe = async (caseType) => {
    const cmd = `curl -s 'http://localhost:3000/api/tenant/dicts/matters/main?caseType=${encodeURIComponent(caseType)}&includeGlobal=true' -H 'Authorization: Bearer ${token}'`;
    const res = await ssh.execCommand(cmd);
    const raw = String(res.stdout || '').trim();
    try {
      const obj = JSON.parse(raw || '{}');
      const items = Array.isArray(obj?.data) ? obj.data : [];
      const codes = items.map((x) => x.code).filter(Boolean);
      return { caseType, count: codes.length, codes };
    } catch {
      return { caseType, count: -1, codes: [], raw };
    }
  };

  const overviewCmd = `curl -s 'http://localhost:3000/api/tenant/dicts/overview' -H 'Authorization: Bearer ${token}'`;
  const overviewRes = await ssh.execCommand(overviewCmd);
  let overview = null;
  try {
    const obj = JSON.parse(String(overviewRes.stdout || '{}'));
    overview = obj?.data || null;
  } catch {
    overview = null;
  }

  const a = await probe('SINGLE_MATTER');
  const b = await probe('SINGLE_MATTER_CASE');

  const personTypesCmd = `curl -s 'http://localhost:3000/api/tenant/dicts/person-types' -H 'Authorization: Bearer ${token}'`;
  const personTypesRes = await ssh.execCommand(personTypesCmd);
  let personTypes = [];
  try {
    const obj = JSON.parse(String(personTypesRes.stdout || '{}'));
    personTypes = Array.isArray(obj?.data) ? obj.data : [];
  } catch {
    personTypes = [];
  }

  const procedureRolesCmd = `curl -s 'http://localhost:3000/api/tenant/dicts/case-status?dictType=CASE_PROCEDURE_ROLE' -H 'Authorization: Bearer ${token}'`;
  const procedureRolesRes = await ssh.execCommand(procedureRolesCmd);
  let procedureRoles = [];
  try {
    const obj = JSON.parse(String(procedureRolesRes.stdout || '{}'));
    procedureRoles = Array.isArray(obj?.data) ? obj.data : [];
  } catch {
    procedureRoles = [];
  }

  console.log(JSON.stringify({
    overview,
    a,
    b,
    personTypes: { count: personTypes.length, codes: personTypes.map((x) => x.code).slice(0, 20) },
    caseProcedureRoles: { count: procedureRoles.length, codes: procedureRoles.map((x) => x.code).slice(0, 20) },
  }, null, 2));
  ssh.dispose();
}

run().catch((err) => {
  console.error(err.message || err);
  ssh.dispose();
  process.exit(1);
});
