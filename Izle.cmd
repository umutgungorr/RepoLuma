@echo off
setlocal
cd /d "%~dp0"
node "%~dp0cli.cjs" watch --tr
if errorlevel 1 pause
