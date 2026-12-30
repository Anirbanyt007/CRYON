@echo off
setlocal
cd /d "%~dp0"
node scripts/build-local.mjs
if errorlevel 1 (
 echo Build failed. Check the first error above. No release was uploaded.
 pause
 exit /b 1
)
echo Build complete. Nothing was published automatically.
pause
