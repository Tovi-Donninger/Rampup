@echo off
setlocal
cd /d "%~dp0"
echo.
echo === Rampup: syncing changes to GitHub ===
echo.
git add -A
git diff --cached --quiet
if %errorlevel%==0 (
  echo Nothing new to upload. Everything is already on GitHub.
  pause
  exit /b 0
)
git -c user.name="Tovi Donninger" -c user.email="tovidonninger@gmail.com" commit -m "Update from Claude"
git pull --rebase origin main
git push origin main
if errorlevel 1 (
  echo.
  echo SYNC FAILED. Take a screenshot of this window and send it to Claude.
  pause
  exit /b 1
)
echo.
echo DONE. Your changes are on GitHub.
pause
