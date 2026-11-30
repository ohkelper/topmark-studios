@echo off
title BlockReels
cd /d "%~dp0"
node bin\ui.js
if errorlevel 1 pause
