import { NodeSSH } from 'node-ssh'
const ssh = new NodeSSH()
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' })

async function run(cmd) { return (await ssh.execCommand(cmd)).stdout }

// Login
const loginRes = JSON.parse(await run("curl -s -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin.liangjian\",\"password\":\"admin123\"}'"))
const t = loginRes.accessToken
console.log('token:', !!t)

// Get judges from DB
const judges = await run("sudo -u postgres psql -d legalcoop -tAc \"SELECT judge_id,name FROM tenant_app.judge_directory LIMIT 3;\"")
console.log('judges:', judges)

// Get courts from DB
const courts = await run("sudo -u postgres psql -d legalcoop -tAc \"SELECT court_id,name FROM platform_app.court_directory LIMIT 3;\"")
console.log('courts:', courts)

// Test judge profile API
if (judges.trim()) {
  const jid = judges.trim().split('\n')[0].split('|')[0]
  console.log('Testing judge profile for:', jid)
  const raw = await run(`curl -s 'http://localhost:3000/api/tenant/judge-profiles/${jid}' -H 'Authorization: Bearer ${t}'`)
  const jp = JSON.parse(raw)
  console.log('✅ Judge profile:', JSON.stringify(jp).substring(0, 400))
}

// Test court profile API
if (courts.trim()) {
  const cid = courts.trim().split('\n')[0].split('|')[0]
  console.log('Testing court profile for:', cid)
  const raw = await run(`curl -s 'http://localhost:3000/api/tenant/court-profiles/${cid}' -H 'Authorization: Bearer ${t}'`)
  const cp = JSON.parse(raw)
  console.log('✅ Court profile:', JSON.stringify(cp).substring(0, 400))
}

// Test party profile with a subject
const subjRaw = await run("sudo -u postgres psql -d legalcoop -tAc \"SELECT id,name FROM tenant_app.subjects WHERE tenant_id='T-QEQFXC' LIMIT 3;\"")
console.log('subjects:', subjRaw)
if (subjRaw.trim()) {
  const sid = subjRaw.trim().split('\n')[0].split('|')[0]
  console.log('Testing party profile for:', sid)
  const raw = await run(`curl -s 'http://localhost:3000/api/tenant/party-profiles/${sid}' -H 'Authorization: Bearer ${t}'`)
  const pp = JSON.parse(raw)
  console.log('✅ Party profile:', JSON.stringify(pp).substring(0, 400))
}

ssh.dispose()
console.log('\n🎉 Done')
