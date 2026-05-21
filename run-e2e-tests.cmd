@echo off
setlocal enabledelayedexpansion

REM 设置颜色
for /f %%A in ('copy /Z "%~f0" nul') do set "BS=%%A"

echo.
echo ========================================
echo  LegalCoop Playwright E2E 检测工具
echo ========================================
echo.

cd /d i:\LegalCoop_v6

REM 检查 Node.js
echo [1/4] 检查 Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ 错误: 未找到 Node.js，请先安装 Node.js
    exit /b 1
)
for /f %%i in ('node --version') do echo ✅ Node.js: %%i

REM 复制 package.json
echo.
echo [2/4] 准备依赖...
copy /Y test-package.json package.json >nul 2>&1
if errorlevel 1 (
    echo ❌ 错误: 无法复制 package.json
    exit /b 1
)
echo ✅ 已准备 package.json

REM 安装依赖
echo.
echo [3/4] 安装 Playwright...
echo ⏳ 这可能需要 2-5 分钟...
call npm install --silent
if errorlevel 1 (
    echo ❌ 错误: npm install 失败
    echo 💡 尝试手动执行: npm install playwright
    exit /b 1
)
echo ✅ Playwright 已安装

REM 运行测试
echo.
echo [4/4] 运行 E2E 测试...
echo ⏳ 测试开始，请稍候...
echo.

node test-legalcoop-e2e.mjs
set test_exit_code=%errorlevel%

echo.
echo ========================================
if %test_exit_code% equ 0 (
    echo ✅ 检测完成 - 所有测试通过!
) else (
    echo ❌ 检测完成 - 有测试失败
)
echo ========================================
echo.
echo 📄 查看报告: test-reports 文件夹
echo.

exit /b %test_exit_code%
