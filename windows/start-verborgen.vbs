' Start watchdog.ps1 onzichtbaar (normale stand: geplande taak bij aanmelden van Kiosk).
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
map = fso.GetParentFolderName(WScript.ScriptFullName)
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & map & "\watchdog.ps1""", 0, False
