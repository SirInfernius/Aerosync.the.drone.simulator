@echo off
title AeroSync Pro - Download & Install Dependencies
echo ========================================================================
echo  AEROSYNC PRO - SIMULATOR DEPENDENCY INSTALLER
echo ========================================================================
echo.

node -v >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed or not in PATH!
    echo Please install Node.js from https://nodejs.org/ and run this again.
    echo.
    pause
    exit /b 1
)

echo [1/2] Checking npm packages...
if exist "package.json" (
    call npm install --no-audit --no-fund
)

echo.
echo [2/2] Downloading and verifying 3D engine and simulator runtime libraries...
node scripts/download_dependencies.js

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Dependency download encountered an error.
    pause
    exit /b 1
)

echo.
echo ========================================================================
echo  SETUP COMPLETE - All simulator dependencies are installed!
echo  Double-click START_SERVER.bat to launch your flight simulator.
echo ========================================================================
echo.
pause

