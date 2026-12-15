@echo off
title Lottery Site - Update Data
cd /d "%~dp0"

set "NODE=C:\Users\Administrator\AppData\Roaming\xiaoyiwork\runtime\node-win\node.exe"

echo ============================================
echo   Lottery Site - Update Draw Data
echo ============================================
echo.

if not exist "%NODE%" goto NONODE

echo [1/3] Downloading latest data from data.17500.cn ...
"%NODE%" tools\sync_real_data.js
if errorlevel 1 goto SYNCFAIL

echo.
echo [2/3] Rebuilding mobile version ...
"%NODE%" tools\build_mobile.js

echo.
echo [3/3] Opening the site ...
start "" "index.html"

echo.
echo ============================================
echo   Done. Mobile file: %~dp0mobile.html
echo ============================================
echo.
echo This window closes in 8 seconds ...
timeout /t 8 >nul
exit /b 0

:NONODE
echo [ERROR] node.exe not found:
echo %NODE%
echo.
echo XiaoYi Work may have been reinstalled or upgraded.
echo Please ask the agent to fix the NODE path in this script.
pause
exit /b 1

:SYNCFAIL
echo.
echo [FAILED] Data sync failed. Check network and try again.
pause
exit /b 1
