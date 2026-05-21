import axios from 'axios';

const baseURL = 'https://liangjian.legalcoop.cn';

async function main() {
  const login = await axios.post(
    `${baseURL}/api/auth/login`,
    {
      username: 'admin',
      password: 'admin123',
      tenantSlug: 'liangjian',
    },
    { timeout: 15000 }
  );

  const token = login.data?.accessToken;
  if (!token) throw new Error('No accessToken from login');

  const headers = { Authorization: `Bearer ${token}` };
  const statusRes = await axios.get(`${baseURL}/api/tenant/dicts/case-status`, { headers, timeout: 15000 });
  const caseStatus = statusRes.data?.data || [];

  const relationTags = caseStatus
    .filter((x) => x?.dictType === 'SUBJECT_RELATION_TAG')
    .map((x) => ({ code: x.code, name: x.name, mappingCode: x.mappingCode || '' }));

  const emptyCount = relationTags.filter((x) => !x.mappingCode.trim()).length;
  const sample = relationTags.slice(0, 20);

  console.log(
    JSON.stringify(
      {
        ok: true,
        total: relationTags.length,
        emptyMappingCount: emptyCount,
        sample,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err?.response?.status, err?.response?.data || err?.message || err);
  process.exit(1);
});
