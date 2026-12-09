@echo off
title AeroSync Pro - FPV Drone Flight Simulator
echo ========================================================================
echo  AEROSYNC PRO - FPV DRONE FLIGHT SIMULATOR
echo ========================================================================
echo.
echo Starting Node.js Simulator Server...
cd /d "%~dp0"
start "" http://localhost:3000/
node server.js
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Server exited with error code %ERRORLEVEL%.
    pause
)
