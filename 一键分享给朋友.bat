@echo off
title Lottery Site - Share Link
cd /d "%~dp0"

set "NODE=C:\Users\Administrator\AppData\Roaming\xiaoyiwork\runtime\node-win\node.exe"
if not exist "%NODE%" set "NODE=node"

echo.
echo   ==========================================
echo   Lottery Site - Temporary Share Link
echo   ------------------------------------------
echo   Starting local server + tunnel...
echo   Wait 10-25 seconds.
echo   Keep this window OPEN. Link dies when closed.
echo   ==========================================
echo.
"%NODE%" tools\share_temp.js --open
pause
