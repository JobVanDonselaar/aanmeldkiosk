@echo off
rem Start de verwijderwizard voor de kiosk (vraagt zelf om beheerdersrechten).
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  echo Beheerdersrechten nodig; een moment...
  powershell.exe -NoProfile -Command "Start-Process -FilePath $env:ComSpec -ArgumentList '/c','\"%~f0\"' -Verb RunAs"
  exit /b
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0kiosk-wizard.ps1" -Verwijderen %*
