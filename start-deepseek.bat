@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python preview.py --deepseek --open
) else (
  py -3 preview.py --deepseek --open
)
pause
