@echo off
chcp 65001 >nul
cd /d "%~dp0"

:: 获取当前时间作为提交信息
set DATETIME=%date:~0,4%-%date:~5,2%-%date:~8,2% %time:~0,8%

:: 如果有参数，用参数作为提交信息；否则用时间戳
if "%~1"=="" (
    set MSG=保存进度 %DATETIME%
) else (
    set MSG=%~1
)

git add .
git commit -m "%MSG%"

if %errorlevel% == 0 (
    echo.
    echo ✅ 已保存！提交信息：%MSG%
    echo.
    git log --oneline -5
) else (
    echo.
    echo ℹ 没有新的改动需要保存
)

pause
