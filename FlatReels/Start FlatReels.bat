@echo off
title FlatReels
cd /d "%~dp0"
node bin\ui.js
if errorlevel 1 pause
