@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. See README.md for the supported version.
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  echo Dependencies are missing. Run npm ci in this folder, then try again.
  pause
  exit /b 1
)
echo Radiant Terra D13-R02 - http://127.0.0.1:5183/
echo Keep this window open while reviewing. Press Ctrl+C to stop.
echo If port 5183 is already in use, open the existing application URL.
call npm run dev
if errorlevel 1 pause

