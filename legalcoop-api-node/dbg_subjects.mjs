import { NodeSSH } from 'node-ssh'
const ssh = new NodeSSH()
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' })
async function run(cmd) { return (await ssh.execCommand(cmd)).stdout }

// Check subjects and RLS context
const r1 = await run("sudo -u postgres psql -d legalcoop -tAc \"SELECT id,name,subject_kind,tenant_id FROM tenant_app.subjects LIMIT 5;\"")
console.log('subjects:', r1)

// Check if tenant_id column exists
const r2 = await run("sudo -u postgres psql -d legalcoop -tAc \"SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='subjects' ORDER BY ordinal_position;\"")
console.log('subjects columns:', r2)

ssh.dispose()
