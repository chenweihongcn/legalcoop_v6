@echo off
setlocal
cd /d i:\LegalCoop_v6
node run-identity-role-regression.mjs
exit /b %errorlevel%
