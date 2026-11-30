@echo off
title TopMark Studios - setup
cd /d "%~dp0"
echo.
echo   TopMark Studios: FlatReels + BlockReels
echo   This sets everything up once. It downloads about 1 GB, so it can take a while.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed first. Windows will now ask to install it.
  winget install -e --id OpenJS.NodeJS.LTS
  echo.
  echo When Node.js has finished installing, close this window and double-click Install.bat again.
  pause
  exit /b
)

echo [1/4] Installing FlatReels...
cd /d "%~dp0FlatReels"
call npm ci --no-audit --no-fund
if errorlevel 1 goto fail

echo [2/4] Downloading the free voice (one time)...
node bin\flatreels.js setup
if errorlevel 1 goto fail

echo [3/4] Installing BlockReels...
cd /d "%~dp0BlockReels"
call npm ci --no-audit --no-fund
if errorlevel 1 goto fail
if not exist models\kokoro\model.onnx robocopy "%~dp0FlatReels\models\kokoro" "%~dp0BlockReels\models\kokoro" /E /NFL /NDL /NJH /NJS >nul
node bin\blockreels.js setup
if errorlevel 1 goto fail

echo [4/4] Adding FlatReels and BlockReels to your desktop...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0make-shortcuts.ps1"

echo.
echo   All done. Open FlatReels or BlockReels from your desktop.
echo.
pause
exit /b

:fail
echo.
echo   Something went wrong (see the messages above). Check your internet connection and run Install.bat again.
pause
