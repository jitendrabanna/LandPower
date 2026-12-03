@echo off
setlocal
cd /d "%~dp0"
echo Starting Land Power website, login API and database...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-local.ps1"
if errorlevel 1 (
  echo.
  echo Startup did not complete. Read the message above.
  pause
  exit /b 1
)

