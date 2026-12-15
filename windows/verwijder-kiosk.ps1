<#
.SYNOPSIS
  Zet een kiosktablet terug: haalt beleid, watchdog en beperkingen weg (ook een oude native host uit versie 1.0.1).
.DESCRIPTION
  Draai als Beheer in PowerShell:  .\verwijder-kiosk.ps1  [-AccountsVerwijderen] [-DryRun]
  Laat Chrome, Windows-updates en de accounts zelf staan (tenzij -AccountsVerwijderen: dan verdwijnt het Kiosk-account met profiel).
  Automatisch aanmelden wordt uitgezet; het opgeslagen LSA-geheim verdwijnt pas als je Autologon.exe opnieuw draait en het wachtwoord leegmaakt of het account verwijdert.
  Energie-instellingen worden niet teruggezet (Instellingen > Systeem > Energie en slaapstand).
#>
[CmdletBinding()]
param([switch]$AccountsVerwijderen, [switch]$DryRun, [string]$KioskUser = 'Kiosk')

$ErrorActionPreference = 'Continue'
$InstallDir = Join-Path $env:ProgramData 'Aanmeldkiosk'
$ChromePol  = 'HKLM:\SOFTWARE\Policies\Google\Chrome'
function Stap([string]$tekst, [scriptblock]$actie) {
  if ($DryRun) { Write-Host "[droogloop] $tekst" -ForegroundColor Yellow; return }
  Write-Host "- $tekst"; try { & $actie } catch { Write-Warning $_.Exception.Message }
}
if (-not $DryRun) {
  if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Start PowerShell als administrator en draai het script opnieuw.'
  }
}

Stap 'processen stoppen (watchdog, oude host)' {
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -match 'watchdog\.ps1|kioskhost\.ps1' -and $_.ProcessId -ne $PID } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}
Stap 'geplande taak verwijderen' { Unregister-ScheduledTask -TaskName 'Aanmeldkiosk watchdog' -Confirm:$false -ErrorAction SilentlyContinue }

Stap 'Chrome-beleid van Aanmeldkiosk verwijderen' {
  foreach ($n in 'IncognitoModeAvailability','BrowserGuestModeEnabled','BrowserAddPersonEnabled','PasswordManagerEnabled','AutofillAddressEnabled',
                 'AutofillCreditCardEnabled','TranslateEnabled','DeveloperToolsAvailability','PrintingEnabled','DownloadRestrictions',
                 'AllowFileSelectionDialogs','BackgroundModeEnabled','BrowserSignin','SyncDisabled','MetricsReportingEnabled',
                 'DefaultBrowserSettingEnabled','PromotionalTabsEnabled','ShowHomeButton','HideWebStoreIcon') {
    Remove-ItemProperty -Path $ChromePol -Name $n -ErrorAction SilentlyContinue
  }
  foreach ($k in 'ExtensionInstallForcelist','ExtensionInstallBlocklist','ExtensionInstallAllowlist','VideoCaptureAllowedUrls','AudioCaptureAllowedUrls') {
    Remove-Item -Path "$ChromePol\$k" -Recurse -Force -ErrorAction SilentlyContinue
  }
}
Stap 'oude native host en instellingen uit het register' {
  Remove-Item -Path 'HKLM:\SOFTWARE\Google\Chrome\NativeMessagingHosts\nl.aanmeldkiosk.host' -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -Path 'HKLM:\SOFTWARE\Aanmeldkiosk' -Recurse -Force -ErrorAction SilentlyContinue
}
Stap 'machinebrede beperkingen terugzetten' {
  Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name HideFastUserSwitching -ErrorAction SilentlyContinue
  Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\EdgeUI' -Name AllowEdgeSwipe -ErrorAction SilentlyContinue
  Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Explorer' -Name DisableNotificationCenter -ErrorAction SilentlyContinue
}
Stap 'automatisch aanmelden uitzetten' {
  $wl = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'
  Set-ItemProperty -Path $wl -Name AutoAdminLogon -Value '0' -ErrorAction SilentlyContinue
  foreach ($n in 'ForceAutoLogon','DefaultPassword') { Remove-ItemProperty -Path $wl -Name $n -ErrorAction SilentlyContinue }
}

Stap "instellingen van $KioskUser uit zijn register halen" {
  $u = Get-LocalUser -Name $KioskUser -ErrorAction SilentlyContinue
  if (-not $u) { return }
  $sid = $u.SID.Value
  $profiel = (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$sid" -ErrorAction SilentlyContinue).ProfileImagePath
  if (-not $profiel) { return }
  $geladen = Test-Path "Registry::HKEY_USERS\$sid"; $root = "Registry::HKEY_USERS\$sid"
  if (-not $geladen) { & reg.exe load HKU\AanmeldkioskTmp "$profiel\NTUSER.DAT" | Out-Null; $root = 'Registry::HKEY_USERS\AanmeldkioskTmp' }
  try {
    $pol = "$root\Software\Microsoft\Windows\CurrentVersion\Policies"
    Remove-ItemProperty -Path "$pol\Explorer" -Name NoWinKeys -ErrorAction SilentlyContinue
    foreach ($n in 'DisableTaskMgr','DisableLockWorkstation','DisableChangePassword') { Remove-ItemProperty -Path "$pol\System" -Name $n -ErrorAction SilentlyContinue }
    Remove-ItemProperty -Path "$root\Software\Policies\Microsoft\Windows\Explorer" -Name DisableNotificationCenter -ErrorAction SilentlyContinue
    Remove-ItemProperty -Path "$root\Software\Microsoft\Windows NT\CurrentVersion\Winlogon" -Name Shell -ErrorAction SilentlyContinue
  } finally {
    if (-not $geladen) { [gc]::Collect(); Start-Sleep -Milliseconds 500; & reg.exe unload HKU\AanmeldkioskTmp | Out-Null }
  }
}

Stap 'snelkoppeling en programmamap verwijderen' {
  Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'Kiosk starten.lnk') -Force -ErrorAction SilentlyContinue
  if (Test-Path $InstallDir) { & icacls.exe $InstallDir /reset /t | Out-Null; Remove-Item -LiteralPath $InstallDir -Recurse -Force -ErrorAction SilentlyContinue }
}
if ($AccountsVerwijderen) {
  Stap "account $KioskUser verwijderen (met profiel)" {
    $u = Get-LocalUser -Name $KioskUser -ErrorAction SilentlyContinue
    if ($u) {
      $p = Get-CimInstance Win32_UserProfile | Where-Object { $_.SID -eq $u.SID.Value }
      if ($p) { Remove-CimInstance -InputObject $p }
      Remove-LocalUser -Name $KioskUser
    }
  }
}
Write-Host 'Klaar. Start de tablet opnieuw op. De extensie zelf haal je weg in Chrome (of via het beleid van de organisatie).' -ForegroundColor Green
