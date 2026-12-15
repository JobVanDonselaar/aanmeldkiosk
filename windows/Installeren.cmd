@echo off
rem Start de installatiewizard voor de kiosk. Vraagt zelf om beheerdersrechten en laat
rem PowerShell het script draaien met -ExecutionPolicy Bypass (alleen voor dit ene proces).
rem Mag je geen scripts draaien? Zie docs/windows-handmatig.md.
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  echo Beheerdersrechten nodig; een moment...
  powershell.exe -NoProfile -Command "Start-Process -FilePath $env:ComSpec -ArgumentList '/c','\"%~f0\"' -Verb RunAs"
  exit /b
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0kiosk-wizard.ps1" %*
