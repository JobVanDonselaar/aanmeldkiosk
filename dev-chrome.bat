@echo off
rem Ontwikkel-Chrome voor dit project: eigen profiel (inlog blijft bewaard) en remote debugging op poort 9339,
rem zodat Claude hem kan bedienen. Draait hij al, dan opent dit alleen een nieuw venster.
set "PROFIEL=%~dp0.dev-chrome-profile"
set "CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
start "" "%CHROME%" --remote-debugging-port=9339 --user-data-dir="%PROFIEL%" --enable-unsafe-extension-debugging --no-first-run --no-default-browser-check %*
