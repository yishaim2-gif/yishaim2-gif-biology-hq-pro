@echo off
title Biology HQ PRO - Command Center
cd /d "%~dp0"

echo ========================================================
echo   Biology HQ PRO - Quick Launcher (Exam 043381)
echo ========================================================
echo.

if not exist "node_modules" (
  echo [1/3] Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo ERROR: npm install failed. Make sure Node.js 18+ is installed.
    pause
    exit /b 1
  )
)

echo [2/3] Starting local server at http://localhost:3000 ...
start "" cmd /c "timeout /t 4 /nobreak >nul && start http://localhost:3000"

echo [3/3] Server is running. Close this window to stop.
call npm run dev
pause
