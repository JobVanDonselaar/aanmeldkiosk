@echo off
rem Startpunt voor Aanmeldkiosk op Windows. Start in de VOORBEELDMODUS: zonder beheerdersrechten, zonder UAC-vraag.
rem Die toont suggesties voor wat een systeembeheerder kan aanpassen en wijzigt niets op de pc.
rem Daarin staat een (niet prominente) knop om met beheerdersrechten de installatiewizard te starten.
rem PowerShell draait met -ExecutionPolicy Bypass, alleen voor dit ene proces. Mag je geen scripts draaien? Zie docs/windows-handmatig.md.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0kiosk-stappen.ps1" %*
