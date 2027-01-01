@echo off
rem Runs hidden when the child account signs in (copied to the Startup folder as NephewGamesUpdate.bat).
start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%LOCALAPPDATA%\NephewGames\update.ps1"
