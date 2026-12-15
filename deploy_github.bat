@echo off
REM ==========================================================
REM  Publish lottery-site to GitHub Pages
REM  Usage: double-click, or run with arguments:
REM    deploy_github.bat <github-username> <repo-name>
REM ==========================================================
setlocal

set "NODE=C:\Users\Administrator\AppData\Roaming\xiaoyiwork\runtime\node-win\node.exe"
set "GIT=C:\Users\Administrator\AppData\Roaming\xiaoyiwork\runtime\git-win\cmd\git.exe"

cd /d "%~dp0"

if not exist "%NODE%" (
  echo [ERROR] node.exe not found: %NODE%
  echo         Edit this file and fix the NODE path.
  pause & exit /b 1
)
if not exist "%GIT%" (
  echo [ERROR] git.exe not found: %GIT%
  echo         Edit this file and fix the GIT path.
  pause & exit /b 1
)

REM ---------- args ----------
if not "%~1"=="" set "GH_USER=%~1"
if not "%~2"=="" set "GH_REPO=%~2"

if "%GH_USER%"=="" (
  echo.
  echo  ============================================
  echo   Deploy to GitHub Pages
  echo  ============================================
  echo.
  set /p GH_USER="  GitHub username: "
)
if "%GH_REPO%"=="" set "GH_REPO=lottery-lab"

if "%GH_USER%"=="" (
  echo [ERROR] username is required.
  pause & exit /b 1
)

echo.
echo  Target: https://%GH_USER%.github.io/%GH_REPO%/
echo.

REM ---------- 1. rebuild ----------
echo [1/5] Rebuilding mobile.html ...
"%NODE%" tools\build_mobile.js
if errorlevel 1 (
  echo [ERROR] build_mobile.js failed.
  pause & exit /b 1
)

REM ---------- 2. git init ----------
if not exist ".git" (
  echo [2/5] Initializing git repo ...
  "%GIT%" init -q
  "%GIT%" branch -M main
  "%GIT%" config user.name "%GH_USER%"
  "%GIT%" config user.email "%GH_USER%@users.noreply.github.com"
) else (
  echo [2/5] git repo already exists.
)

if not exist ".nojekyll" type nul > .nojekyll

REM ---------- 3. commit ----------
echo [3/5] Staging files ...
"%GIT%" add -A
"%GIT%" commit -q -m "update %DATE% %TIME%" 2>nul
if errorlevel 1 echo        (nothing to commit, or already up to date)

REM ---------- 4. remote ----------
"%GIT%" remote get-url origin >nul 2>&1
if errorlevel 1 (
  echo [4/5] Adding remote origin ...
  "%GIT%" remote add origin https://github.com/%GH_USER%/%GH_REPO%.git
) else (
  echo [4/5] Remote already configured.
)

REM ---------- 5. push ----------
echo [5/5] Pushing to GitHub ...
echo.
echo  If this is the first push, a browser window will open asking you
echo  to sign in to GitHub. Please complete that.
echo.
"%GIT%" push -u origin main
if errorlevel 1 (
  echo.
  echo [ERROR] Push failed. Common causes:
  echo   - The repository does not exist yet on GitHub.
  echo     Create it first: https://github.com/new
  echo     Name it exactly: %GH_REPO%   ^(Public, no README^)
  echo   - Authentication was cancelled.
  echo.
  pause & exit /b 1
)

echo.
echo  ============================================
echo   Push succeeded.
echo  ============================================
echo.
echo  Now enable GitHub Pages ^(one time only^):
echo.
echo   1. Open  https://github.com/%GH_USER%/%GH_REPO%/settings/pages
echo   2. Source:  Deploy from a branch
echo   3. Branch:  main  /  /^(root^)   then Save
echo.
echo  Wait about 1-2 minutes, then open on your phone:
echo.
echo   https://%GH_USER%.github.io/%GH_REPO%/mobile.html
echo.
echo  Then tap the browser menu and choose "Add to Home screen".
echo.

start "" "https://github.com/%GH_USER%/%GH_REPO%/settings/pages"
pause
