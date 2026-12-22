@echo off
REM ==========================================================
REM  Publish lottery-site to GitHub Pages
REM
REM  First run : deploy_github.bat          (asks for username)
REM  Later runs: deploy_github.bat          (pushes updates)
REM
REM  Optional   : deploy_github.bat --auto  (no prompts; used by
REM               the scheduled task to push automatically)
REM ==========================================================
setlocal EnableDelayedExpansion

set "NODE=C:\Users\Administrator\AppData\Roaming\xiaoyiwork\runtime\node-win\node.exe"
set "GIT=C:\Users\Administrator\AppData\Roaming\xiaoyiwork\runtime\git-win\cmd\git.exe"
set "AUTO=0"
if /i "%~1"=="--auto" set "AUTO=1"

cd /d "%~dp0"

if not exist "%NODE%" (
  echo [ERROR] node.exe not found: %NODE%
  if "%AUTO%"=="0" pause
  exit /b 1
)
if not exist "%GIT%" (
  echo [ERROR] git.exe not found: %GIT%
  if "%AUTO%"=="0" pause
  exit /b 1
)

REM ---------- read saved config ----------
set "CFG=%~dp0.deploy.cfg"
set "GH_USER="
set "GH_REPO=lottery-lab"
if exist "%CFG%" (
  for /f "usebackq tokens=1,* delims==" %%a in ("%CFG%") do (
    if /i "%%a"=="user" set "GH_USER=%%b"
    if /i "%%a"=="repo" set "GH_REPO=%%b"
  )
)

REM ---------- ask if missing ----------
if "%GH_USER%"=="" (
  if "%AUTO%"=="1" (
    echo [SKIP] no saved username. Run deploy_github.bat manually once first.
    exit /b 0
  )
  echo.
  echo  ============================================
  echo   Deploy to GitHub Pages
  echo  ============================================
  echo.
  set /p GH_USER="  GitHub username: "
  if "!GH_USER!"=="" (
    echo [ERROR] username is required.
    pause & exit /b 1
  )
  > "%CFG%" echo user=!GH_USER!
  >> "%CFG%" echo repo=%GH_REPO%
)

echo.
echo  Target: https://%GH_USER%.github.io/%GH_REPO%/
echo.

REM ---------- 1. rebuild ----------
if "%AUTO%"=="0" (
  echo [1/4] Rebuilding mobile.html ...
  "%NODE%" tools\build_mobile.js
  if errorlevel 1 (
    echo [ERROR] build_mobile.js failed.
    pause & exit /b 1
  )
) else (
  echo [1/4] Auto mode: using files as-is.
)

REM ---------- 2. git init ----------
if not exist ".git" (
  echo [2/4] Initializing git repo ...
  "%GIT%" init -q
  "%GIT%" branch -M main
  "%GIT%" config user.name "%GH_USER%"
  "%GIT%" config user.email "%GH_USER%@users.noreply.github.com"
) else (
  echo [2/4] git repo ready.
)
if not exist ".nojekyll" type nul > .nojekyll

REM ---------- 3. commit ----------
"%GIT%" add -A
"%GIT%" diff --cached --quiet
if errorlevel 1 (
  echo [3/4] Committing changes ...
  "%GIT%" commit -q -m "auto update %DATE% %TIME%"
) else (
  echo [3/4] Nothing to commit.
)

REM ---------- 4. remote + push ----------
"%GIT%" remote get-url origin >nul 2>&1
if errorlevel 1 (
  echo [4/4] Adding remote origin ...
  "%GIT%" remote add origin https://github.com/%GH_USER%/%GH_REPO%.git
) else (
  echo [4/4] Remote configured.
)

echo.
echo  Pushing to GitHub ...
echo  ^(First time only: a browser window may open asking you to sign in.^)
echo.
"%GIT%" push origin main
if errorlevel 1 (
  echo.
  echo [ERROR] Push failed. Common causes:
  echo   - The repository does not exist yet on GitHub.
  echo     Create it first: https://github.com/new
  echo     Name it exactly: %GH_REPO%   ^(Public, no README^)
  echo   - Sign-in was cancelled, or credentials expired.
  echo.
  if "%AUTO%"=="0" pause
  exit /b 1
)

echo.
echo  ============================================
echo   Push succeeded.
echo  ============================================
echo.
if "%AUTO%"=="0" (
  echo  If this was the FIRST push, enable GitHub Pages ^(one time only^):
  echo.
  echo   1. Open  https://github.com/%GH_USER%/%GH_REPO%/settings/pages
  echo   2. Source:  Deploy from a branch
  echo   3. Branch:  main  /  /^(root^)   then Save
  echo.
  echo  Wait 1-2 minutes, then open on your phone:
  echo.
  echo   https://%GH_USER%.github.io/%GH_REPO%/mobile.html
  echo.
  echo  Then tap the browser menu and choose "Add to Home screen".
  echo.
  start "" "https://github.com/%GH_USER%/%GH_REPO%/settings/pages"
  pause
) else (
  echo  Site updated: https://%GH_USER%.github.io/%GH_REPO%/mobile.html
)
exit /b 0
