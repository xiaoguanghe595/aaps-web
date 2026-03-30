@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================
echo   AAPS Web 版本历史
echo ========================================
git log --oneline --graph --all
echo.
echo ========================================
echo   操作说明：
echo   - 查看某版本改动：git show ^<commit_id^>
echo   - 回退到某版本  ：git checkout ^<commit_id^> .
echo   - 回到最新版本  ：git checkout master .
echo ========================================

pause
