@echo off
chcp 65001 >nul
cd /d "%~dp0"

if "%~1"=="" (
    echo ❌ 用法：rollback.bat ^<commit_id^>
    echo.
    echo 可用版本：
    git log --oneline -10
    echo.
    pause
    exit /b 1
)

echo ⚠ 警告：即将回退到版本 %~1
echo    当前未保存的改动将会丢失！
echo.
set /p CONFIRM=确认回退？输入 yes 继续：

if /i "%CONFIRM%"=="yes" (
    git checkout %~1 .
    echo ✅ 已回退到版本 %~1
) else (
    echo 已取消
)

pause
