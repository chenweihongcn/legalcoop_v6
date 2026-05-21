@echo off
set SSH_ASKPASS=i:\LegalCoop_v6\askpass.bat
set SSH_ASKPASS_REQUIRE=force
set DISPLAY=1

echo [1/3] start api by pm2...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "cd /opt/legalcoop/legalcoop-api-node && npm install --silent && pm2 delete legalcoop-api 2>/dev/null; pm2 start ecosystem.config.cjs --name legalcoop-api; pm2 save; pm2 list" < NUL

echo [2/3] check docker + db file tables...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "docker ps; sudo -u postgres psql -d legalcoop -c \"select schemaname,tablename from pg_tables where schemaname='tenant_app' and tablename in ('files','file_audit_log') order by tablename;\"" < NUL

echo [3/3] check http reachability...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "wget -S -O- http://127.0.0.1:3000/ 2>&1" < NUL
