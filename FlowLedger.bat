@echo off
cd /d "%~dp0"
start "" /B node server/index.js
timeout /t 2 /nobreak >nul
start "" "http://localhost:3001"
