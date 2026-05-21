@echo off
set SSH_ASKPASS=i:\LegalCoop_v6\askpass.bat
set SSH_ASKPASS_REQUIRE=force
set DISPLAY=1

echo [1/3] upload graph fix...
scp -q -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no i:\LegalCoop_v6\remote_fix_subjects_graph.sh root@legalcoop.cn:/tmp/remote_fix_subjects_graph.sh < NUL

echo [2/3] execute graph fix...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "chmod +x /tmp/remote_fix_subjects_graph.sh && bash /tmp/remote_fix_subjects_graph.sh" < NUL

echo [3/3] rerun sweep...
cmd /c i:\LegalCoop_v6\run_continue_sweep.cmd
