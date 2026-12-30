@echo off
setlocal
cd /d "%~dp0"
node "%~dp0cli.cjs" scan --tr
pause
