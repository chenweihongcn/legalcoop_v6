import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

// Check tenant table columns
const r1 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT column_name FROM information_schema.columns WHERE table_schema='platform_app' AND table_name='tenants' ORDER BY ordinal_position LIMIT 10;"`);
console.log('Tenant columns:', r1.stdout.trim());

// Check migration tracking
const r2 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT table_name FROM information_schema.tables WHERE table_schema='platform_app' AND table_name LIKE '%migr%';"`);
console.log('Migration tables:', r2.stdout.trim());

// Also check auto_deploy's migration tracking
const r3 = await ssh.execCommand(`sudo -u postgres psql -d legalcoop -t -c "SELECT table_name FROM information_schema.tables WHERE table_name LIKE '%migr%' OR table_name LIKE '%schema_ver%';"`);
console.log('All migration tables:', r3.stdout.trim());

ssh.dispose();
