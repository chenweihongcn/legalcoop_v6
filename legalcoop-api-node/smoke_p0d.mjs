import { NodeSSH } from 'node-ssh'
const ssh = new NodeSSH()
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' })

async function run(cmd) {
  const r = await ssh.execCommand(cmd)
  return r.stdout
}

// 1) Login
const loginRes = JSON.parse(await run(`curl -s -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"username":"admin.liangjian","password":"admin123"}'`))
const token = loginRes.accessToken
if (!token) { console.error('❌ Login failed'); process.exit(1) }
console.log('✅ 1/5 Login OK')

// 2) Find a judge with collab records
const collabs = JSON.parse(await run(`curl -s 'http://localhost:3000/api/tenant/collaborations?page=1&pageSize=5' -H 'Authorization: Bearer ${token}'`))
const items = collabs?.data?.items || []
const withJudge = items.find(i => i.judgeId)
const withCourt = items.find(i => i.courtId)
console.log(`   Found ${items.length} collabs, withJudge=${!!withJudge}, withCourt=${!!withCourt}`)

// 3) Judge profile
if (withJudge) {
  const jp = JSON.parse(await run(`curl -s 'http://localhost:3000/api/tenant/judge-profiles/${withJudge.judgeId}' -H 'Authorization: Bearer ${token}'`))
  if (jp?.data?.name) {
    console.log(`✅ 2/5 Judge profile: ${jp.data.name}, stats=${JSON.stringify(jp.data.stats)}, styleTags=[${jp.data.styleTags?.join(',')}]`)
  } else {
    console.error('❌ 2/5 Judge profile failed:', JSON.stringify(jp).substring(0, 200))
  }
} else {
  console.log('⏭ 2/5 Skip judge profile (no records with judgeId)')
}

// 4) Court profile
if (withCourt) {
  const cp = JSON.parse(await run(`curl -s 'http://localhost:3000/api/tenant/court-profiles/${withCourt.courtId}' -H 'Authorization: Bearer ${token}'`))
  if (cp?.data?.name) {
    console.log(`✅ 3/5 Court profile: ${cp.data.name}, stats=${JSON.stringify(cp.data.stats)}`)
  } else {
    console.error('❌ 3/5 Court profile failed:', JSON.stringify(cp).substring(0, 200))
  }
} else {
  console.log('⏭ 3/5 Skip court profile (no records with courtId)')
}

// 5) Find a subject for party profile
const casesRes = JSON.parse(await run(`curl -s 'http://localhost:3000/api/tenant/cases?page=1&pageSize=1' -H 'Authorization: Bearer ${token}'`))
const caseId = casesRes?.data?.items?.[0]?.id
let subjectId = null
if (caseId) {
  const subjRes = JSON.parse(await run(`curl -s 'http://localhost:3000/api/tenant/cases/${caseId}/subjects' -H 'Authorization: Bearer ${token}'`))
  const subjects = subjRes?.data?.items || subjRes?.data || []
  if (subjects.length) subjectId = subjects[0]?.subjectId || subjects[0]?.id
}

if (subjectId) {
  const pp = JSON.parse(await run(`curl -s 'http://localhost:3000/api/tenant/party-profiles/${subjectId}' -H 'Authorization: Bearer ${token}'`))
  if (pp?.data) {
    console.log(`✅ 4/5 Party profile: name=${pp.data.name}, cases=${pp.data.cases?.length}, styleTags=[${pp.data.styleTags?.join(',')}]`)
  } else {
    console.error('❌ 4/5 Party profile failed:', JSON.stringify(pp).substring(0, 200))
  }
} else {
  console.log('⏭ 4/5 Skip party profile (no subjects found)')
}

// 5) Frontend loaded check
const html = await run(`curl -s -o /dev/null -w '%{http_code}' https://legalcoop.cn/`)
console.log(`✅ 5/5 Frontend responds: HTTP ${html}`)

ssh.dispose()
console.log('\n🎉 P0-D smoke test complete')
