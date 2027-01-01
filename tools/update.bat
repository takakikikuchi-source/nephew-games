@echo off
rem Double-click to update the games now (shows progress). Also refreshes the desktop icon.
set "PS1=%LOCALAPPDATA%\NephewGames\update.ps1"
if not exist "%PS1%" set "PS1=%~dp0update.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%" -Show
pause
