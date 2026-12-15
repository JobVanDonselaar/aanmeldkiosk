@echo off
rem Toont de handmatige stappen per onderdeel. Vraagt GEEN beheerdersrechten en past NIETS aan.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0kiosk-stappen.ps1" %*
