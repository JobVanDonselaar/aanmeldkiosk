@echo off
rem Start de installatiewizard voor de kiosk. Vraagt zelf om beheerdersrechten en laat
rem PowerShell het script draaien met -ExecutionPolicy Bypass (alleen voor dit ene proces).
rem Geen beheerder, of UAC geweigerd? Dan start de stappenmodus: die toont alleen de stappen en past niets aan.
rem Mag je geen scripts draaien? Zie docs/windows-handmatig.md.
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  echo Beheerdersrechten nodig; een moment...
  powershell.exe -NoProfile -Command "try { Start-Process -FilePath $env:ComSpec -ArgumentList '/c','\"%~f0\"' -Verb RunAs -ErrorAction Stop } catch { exit 1 }"
  if errorlevel 1 (
    echo Geen beheerdersrechten: de stappenmodus wordt gestart. Er wordt niets aangepast.
    powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0kiosk-stappen.ps1"
  )
  exit /b
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0kiosk-wizard.ps1" %*
