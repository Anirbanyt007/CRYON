@echo off
setlocal
cd /d "%~dp0"
if exist "%ProgramFiles%\GitHub CLI\gh.exe" set "PATH=%ProgramFiles%\GitHub CLI;%PATH%"
echo CRYON CLIENT - Anirbanyt007/CRYON
echo Uses your existing updater keys and configures GitHub Actions.
echo Missing keys will not be regenerated. Existing secrets will not be replaced.
node scripts/register-existing-updater.mjs
if errorlevel 1 (
 echo Setup incomplete. Check the message above.
 pause
 exit /b 1
)
echo Done. Run CRYON CLIENT - Publish auto-update on main.
pause
exit /b 0
