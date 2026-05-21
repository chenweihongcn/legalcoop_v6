@echo off
setlocal enabledelayedexpansion

REM ====================================================================
REM LegalCoop 网站快速诊断工具 - 无需额外依赖
REM ====================================================================

set baseUrl=https://legalcoop.cn
set timestamp=%date:~10,4%-%date:~4,2%-%date:~7,2% %time:~0,2%:%time:~3,2%:%time:~6,2%

echo.
echo ====================================================================
echo  LegalCoop 网站诊断工具
echo ====================================================================
echo 目标: %baseUrl%
echo 时间: %timestamp%
echo ====================================================================
echo.

set passed=0
set failed=0

REM 测试 1: 首页
echo [测试 1/10] 首页加载...
powershell -Command "$ProgressPreference='SilentlyContinue'; try { $r = Invoke-WebRequest -Uri '%baseUrl%/' -TimeoutSec 15 -SkipCertificateCheck; Write-Host '  ✅ 状态: '$r.StatusCode; exit 0 } catch { Write-Host '  ❌ 错误: '$_.Exception.Message; exit 1 }"
if %errorlevel% equ 0 (set /a passed+=1) else (set /a failed+=1)

REM 测试 2: 登录页
echo [测试 2/10] 登录页面...
powershell -Command "$ProgressPreference='SilentlyContinue'; try { $r = Invoke-WebRequest -Uri '%baseUrl%/auth/login' -TimeoutSec 15 -SkipCertificateCheck; Write-Host '  ✅ 状态: '$r.StatusCode; exit 0 } catch { Write-Host '  ❌ 错误: '$_.Exception.Message; exit 1 }"
if %errorlevel% equ 0 (set /a passed+=1) else (set /a failed+=1)

REM 测试 3: 工作台
echo [测试 3/10] 工作台路由...
powershell -Command "$ProgressPreference='SilentlyContinue'; try { $r = Invoke-WebRequest -Uri '%baseUrl%/app/workbench' -TimeoutSec 15 -SkipCertificateCheck -AllowRedirect; Write-Host '  ✅ 状态: '$r.StatusCode' (最终URL: '$r.BaseResponse.RequestMessage.RequestUri.AbsoluteUri')'; exit 0 } catch { Write-Host '  ❌ 错误: '$_.Exception.Message; exit 1 }"
if %errorlevel% equ 0 (set /a passed+=1) else (set /a failed+=1)

REM 测试 4: 租户管理页面（之前报错的页面）
echo [测试 4/10] 租户管理页面 (/platform/tenants - 关键页面)...
powershell -Command "$ProgressPreference='SilentlyContinue'; try { $r = Invoke-WebRequest -Uri '%baseUrl%/platform/tenants' -TimeoutSec 15 -SkipCertificateCheck -AllowRedirect; if ($r.StatusCode -ge 500) { Write-Host '  ❌ 500 错误'; exit 1 } else { Write-Host '  ✅ 状态: '$r.StatusCode; exit 0 } } catch { Write-Host '  ❌ 错误: '$_.Exception.Message; exit 1 }"
if %errorlevel% equ 0 (set /a passed+=1) else (set /a failed+=1)

REM 测试 5: API 健康检查
echo [测试 5/10] API 健康检查 /api/health...
powershell -Command "$ProgressPreference='SilentlyContinue'; try { $r = Invoke-WebRequest -Uri '%baseUrl%/api/health' -TimeoutSec 15 -SkipCertificateCheck; Write-Host '  ✅ 状态: '$r.StatusCode; Write-Host '  响应: '($r.Content | Select-Object -ExpandProperty Substring -First 100); exit 0 } catch { Write-Host '  ❌ 错误: '$_.Exception.Message; exit 1 }"
if %errorlevel% equ 0 (set /a passed+=1) else (set /a failed+=1)

REM 测试 6: 案件详情 API
echo [测试 6/10] 案件详情 API...
powershell -Command "$ProgressPreference='SilentlyContinue'; try { $r = Invoke-WebRequest -Uri '%baseUrl%/api/tenant/cases/TEST-001' -TimeoutSec 15 -SkipCertificateCheck; Write-Host '  ✅ 状态: '$r.StatusCode; exit 0 } catch { if ($_.Exception.Response.StatusCode -eq 'Unauthorized' -or $_.Exception.Response.StatusCode -eq 'NotFound') { Write-Host '  ⚠️  预期: 401/404 (未认证)'; exit 0 } else { Write-Host '  ❌ 错误: '$_.Exception.Message; exit 1 } }"
if %errorlevel% equ 0 (set /a passed+=1) else (set /a failed+=1)

REM 测试 7: SSL/TLS
echo [测试 7/10] SSL/TLS 证书检查...
powershell -Command "$ProgressPreference='SilentlyContinue'; try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; $r = Invoke-WebRequest -Uri '%baseUrl%/' -TimeoutSec 10; $cert = $r.BaseResponse.ResponseUri; Write-Host '  ✅ SSL 有效'; exit 0 } catch { Write-Host '  ❌ 证书错误: '$_.Exception.Message; exit 1 }"
if %errorlevel% equ 0 (set /a passed+=1) else (set /a failed+=1)

REM 测试 8: 响应时间
echo [测试 8/10] 响应时间测试...
powershell -Command "$ProgressPreference='SilentlyContinue'; $sw = [System.Diagnostics.Stopwatch]::StartNew(); try { $r = Invoke-WebRequest -Uri '%baseUrl%/' -TimeoutSec 15 -SkipCertificateCheck; $sw.Stop(); Write-Host '  ✅ 响应时间: '$sw.ElapsedMilliseconds'ms'; if ($sw.ElapsedMilliseconds -gt 10000) { Write-Host '  ⚠️  警告: 响应较慢' }; exit 0 } catch { Write-Host '  ❌ 错误: '$_.Exception.Message; exit 1 }"
if %errorlevel% equ 0 (set /a passed+=1) else (set /a failed+=1)

REM 测试 9: 案件列表 API
echo [测试 9/10] 案件列表 API...
powershell -Command "$ProgressPreference='SilentlyContinue'; try { $h = @{'Authorization'='Bearer test-token'} ; $r = Invoke-WebRequest -Uri '%baseUrl%/api/tenant/cases' -Headers $h -TimeoutSec 15 -SkipCertificateCheck; Write-Host '  ✅ 状态: '$r.StatusCode; exit 0 } catch { if ($_.Exception.Response.StatusCode -eq 'Unauthorized') { Write-Host '  ⚠️  预期: 401 (需要认证)'; exit 0 } else { Write-Host '  ❌ 错误: '$_.Exception.Message; exit 1 } }"
if %errorlevel% equ 0 (set /a passed+=1) else (set /a failed+=1)

REM 测试 10: 首页加载完整性
echo [测试 10/10] 首页 DOM 加载完整性...
powershell -Command "$ProgressPreference='SilentlyContinue'; try { $r = Invoke-WebRequest -Uri '%baseUrl%/' -TimeoutSec 15 -SkipCertificateCheck; $content = $r.Content; if ($content -match '<html' -and $content.Length -gt 1000) { Write-Host '  ✅ 页面有效 (大小: '$content.Length' bytes)'; exit 0 } else { Write-Host '  ❌ 页面内容异常'; exit 1 } } catch { Write-Host '  ❌ 错误: '$_.Exception.Message; exit 1 }"
if %errorlevel% equ 0 (set /a passed+=1) else (set /a failed+=1)

REM 输出汇总
echo.
echo ====================================================================
echo  测试结果汇总
echo ====================================================================
echo ✅ 通过: %passed%/10
echo ❌ 失败: %failed%/10

if %passed% equ 10 (
    echo 🎉 所有测试通过！网站运行正常
    set exit_code=0
) else if %failed% equ 0 (
    echo 🎉 所有测试通过！网站运行正常
    set exit_code=0
) else (
    echo ⚠️  有些测试失败，请检查问题
    set exit_code=1
)

echo.
echo 诊断完成: %timestamp%
echo ====================================================================
echo.

exit /b %exit_code%
