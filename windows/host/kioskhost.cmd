@echo off
rem Native messaging host van Aanmeldkiosk: Chrome roept dit aan met de extensie-origin als eerste argument.
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0kioskhost.ps1" %*
