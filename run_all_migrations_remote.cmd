@echo off
set SSH_ASKPASS=i:\LegalCoop_v6\askpass.bat
set SSH_ASKPASS_REQUIRE=force
set DISPLAY=1

echo [1/2] upload migration runner...
scp -q -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no i:\LegalCoop_v6\remote_run_all_migrations.sh root@legalcoop.cn:/tmp/remote_run_all_migrations.sh < NUL

echo [2/2] execute migration runner...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "chmod +x /tmp/remote_run_all_migrations.sh && bash /tmp/remote_run_all_migrations.sh" < NUL
