@echo off
set SSH_ASKPASS=i:\LegalCoop_v6\askpass.bat
set SSH_ASKPASS_REQUIRE=force
set DISPLAY=1

echo [1/2] upload rebuild script...
scp -q -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no i:\LegalCoop_v6\remote_rebuild_all.sh root@legalcoop.cn:/tmp/remote_rebuild_all.sh < NUL

echo [2/2] execute rebuild script...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "chmod +x /tmp/remote_rebuild_all.sh && bash /tmp/remote_rebuild_all.sh" < NUL
