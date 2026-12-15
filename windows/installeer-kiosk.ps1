<#
.SYNOPSIS
  Richt een Windows 10 Home-tablet in als kiosk voor de Chrome-extensie Aanmeldkiosk.
.DESCRIPTION
  Draai dit als Beheer (administrator), in PowerShell, vanuit de map windows\ van het pakket:
    .\installeer-kiosk.ps1 -AutologonPath C:\tools\Autologon.exe
  Wat het doet (zie docs/chrome-extensie.md en docs/chrome-extensie-plan.md par. 2a):
    1. lokale accounts Beheer (administrator) en Kiosk (standaardgebruiker), met automatisch aanmelden (Sysinternals Autologon)
    2. Chrome-beleid in het register (extensie geforceerd, camera voor de aanmeldsite, geen incognito/gast, geen bestandskiezer, ...)
    3. kioskbestanden naar C:\ProgramData\Aanmeldkiosk (watchdog); een oude native host uit versie 1.0.1 wordt opgeruimd
    4. beperkingen voor het Kiosk-account (sneltoetsen, Taakbeheer, ...); Ctrl+Alt+Del met Afmelden en Gebruiker wisselen blijft werken
    5. Streng: de watchdog is de shell van Kiosk (geen Verkenner). Normaal: Verkenner blijft, watchdog start bij aanmelden.
    6. energie-instellingen (scherm aan, geen slaapstand, aan/uit-knop doet niets)
  Met -DryRun wordt niets gewijzigd: het script toont alleen wat het zou doen.
.PARAMETER StartUrl         Adres van de aanmeldfunctie; standaard https://aanmeldfunctie.exquise.nl/ (de extensie werkt alleen daar). Komt op de opdrachtregel van Chrome.
.PARAMETER ExtensionId      Id van de extensie (standaard: het Web Store-id jaifgeppkfmefpojffmgnkamobaebkbj).
.PARAMETER MetTestId        Laat naast het Web Store-id ook het test-id (uitgepakte extensie, pkjddnmbfigellnjbcgnklnebobolefg) toe in het beleid.
.PARAMETER Mode             streng (standaard) of normaal.
.PARAMETER AutologonPath    Pad naar Autologon.exe (Sysinternals, zelf gedownload). Zonder dit pad wordt automatisch aanmelden overgeslagen.
.PARAMETER KioskPassword    Wachtwoord voor Kiosk (SecureString). Zonder: er wordt een willekeurig wachtwoord gemaakt (niet getoond, wel door Autologon opgeslagen).
.PARAMETER AdminPassword    Wachtwoord voor Beheer (SecureString). Zonder: het script vraagt erom als het account nog niet bestaat.
.PARAMETER UpdateUrl        Update-adres voor de geforceerde extensie (standaard: Chrome Web Store).
#>
[CmdletBinding()]
param(
  [string]$StartUrl = 'https://aanmeldfunctie.exquise.nl/',
  [ValidatePattern('^[a-p]{32}$')][string]$ExtensionId = 'jaifgeppkfmefpojffmgnkamobaebkbj',
  [switch]$MetTestId,
  [ValidateSet('streng','normaal')][string]$Mode = 'streng',
  [string]$AutologonPath,
  [string]$AdminUser = 'Beheer',
  [string]$KioskUser = 'Kiosk',
  [securestring]$AdminPassword,
  [securestring]$KioskPassword,
  [string]$UpdateUrl = 'https://clients2.google.com/service/update2/crx',
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$InstallDir = Join-Path $env:ProgramData 'Aanmeldkiosk'
$OudeHost   = 'nl.aanmeldkiosk.host'   # native host uit 1.0.1, alleen nog om op te ruimen
$ChromePol  = 'HKLM:\SOFTWARE\Policies\Google\Chrome'
$AppKey     = 'HKLM:\SOFTWARE\Aanmeldkiosk'
$TaskName   = 'Aanmeldkiosk watchdog'

function Stap([string]$tekst, [scriptblock]$actie) {
  if ($DryRun) { Write-Host "[droogloop] $tekst" -ForegroundColor Yellow; return }
  Write-Host "- $tekst"
  & $actie
}
function Zet-Reg([string]$pad, [string]$naam, $waarde, [string]$type = 'DWord') {
  Stap "register $pad  $naam = $waarde" {
    if (-not (Test-Path -LiteralPath $pad)) { New-Item -Path $pad -Force | Out-Null }
    if ($naam -eq '(default)') { Set-Item -LiteralPath $pad -Value $waarde }
    else { New-ItemProperty -LiteralPath $pad -Name $naam -Value $waarde -PropertyType $type -Force | Out-Null }
  }
}

# --- controles ---------------------------------------------------------------
if (-not $DryRun) {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  if (-not ([Security.Principal.WindowsPrincipal]$id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Start PowerShell als administrator (rechtsklik > Als administrator uitvoeren) en draai het script opnieuw.'
  }
}
if ($StartUrl -notmatch '^https://[^\s/]+') { throw 'StartUrl moet met https:// beginnen.' }
if (-not (Test-Path (Join-Path $PSScriptRoot 'watchdog.ps1'))) {
  throw 'Draai dit script vanuit de map windows\ (met watchdog.ps1 en host\ ernaast).'
}
if ((Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' -ErrorAction SilentlyContinue).SkuPolicyRequired -eq 1) {
  Write-Warning 'Deze tablet draait in S-modus: daar werkt Chrome niet. Schakel eerst uit S-modus (Microsoft Store).'
}
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe") |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) {
  if ($DryRun) { $chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" }
  else { throw 'Chrome is niet gevonden (alleen de systeembrede installatie wordt ondersteund). Installeer eerst Chrome voor alle gebruikers.' }
}
$TestId = 'pkjddnmbfigellnjbcgnklnebobolefg'
$Ids = @($ExtensionId); if ($MetTestId -and $TestId -ne $ExtensionId) { $Ids += $TestId }
$origin = ([uri]$StartUrl).GetLeftPart([UriPartial]::Authority)
Write-Host "Stand: $Mode | startadres: $StartUrl | extensie: $($Ids -join ', ')" -ForegroundColor Cyan
if ($DryRun) { Write-Host 'DROOGLOOP: er wordt niets gewijzigd.' -ForegroundColor Yellow }

# --- 1. accounts ---------------------------------------------------------------
function Nieuw-WachtwoordTekst { -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ }) }
function Zorg-Account([string]$naam, [securestring]$ww, [string]$groep, [string]$omschrijving) {
  if (Get-LocalUser -Name $naam -ErrorAction SilentlyContinue) { Write-Host "- account $naam bestaat al (ongewijzigd)"; return $ww }
  if (-not $ww) {
    if ($DryRun) { $ww = ConvertTo-SecureString 'droogloop' -AsPlainText -Force }
    elseif ($groep -eq 'Administrators') { $ww = Read-Host "Kies een wachtwoord voor het account $naam (schrijf het op)" -AsSecureString }
    else { $ww = ConvertTo-SecureString (Nieuw-WachtwoordTekst) -AsPlainText -Force }
  }
  $groepSid = if ($groep -eq 'Administrators') { 'S-1-5-32-544' } else { 'S-1-5-32-545' }
  Stap "account $naam aanmaken (groep $groep)" {
    New-LocalUser -Name $naam -Password $ww -PasswordNeverExpires -UserMayNotChangePassword:($groep -ne 'Administrators') -Description $omschrijving | Out-Null
    Add-LocalGroupMember -SID $groepSid -Member $naam
  }
  return $ww
}
$AdminPassword = Zorg-Account $AdminUser $AdminPassword 'Administrators' 'Beheer van de kiosktablet'
$KioskPassword = Zorg-Account $KioskUser $KioskPassword 'Users' 'Kioskaccount (aanmeldscherm)'

# --- 2. Chrome-beleid -----------------------------------------------------------------
Write-Host 'Chrome-beleid' -ForegroundColor Cyan
$beleid = [ordered]@{
  IncognitoModeAvailability = 1; BrowserGuestModeEnabled = 0; BrowserAddPersonEnabled = 0
  PasswordManagerEnabled = 0; AutofillAddressEnabled = 0; AutofillCreditCardEnabled = 0; TranslateEnabled = 0
  DeveloperToolsAvailability = 2; PrintingEnabled = 0; DownloadRestrictions = 3; AllowFileSelectionDialogs = 0
  BackgroundModeEnabled = 0; BrowserSignin = 0; SyncDisabled = 1; MetricsReportingEnabled = 0
  DefaultBrowserSettingEnabled = 0; PromotionalTabsEnabled = 0; ShowHomeButton = 0; HideWebStoreIcon = 1
}
foreach ($k in $beleid.Keys) { Zet-Reg $ChromePol $k $beleid[$k] }
Zet-Reg "$ChromePol\ExtensionInstallForcelist" '1' "$ExtensionId;$UpdateUrl" 'String'
if ($MetTestId) { Write-Warning 'Test-id toegestaan: laad de uitgepakte extensie zelf (die wordt niet geforceerd).' }
# Camera: sinds extensie 1.0.2 staat die alleen via dit beleid toe (de extensie heeft geen contentSettings-recht meer).
Zet-Reg "$ChromePol\VideoCaptureAllowedUrls" '1' $origin 'String'
Zet-Reg "$ChromePol\AudioCaptureAllowedUrls" '1' $origin 'String'   # niet nodig, maar voorkomt een vraag
# Geen andere extensies: blokkeerlijst * met alleen deze extensie op de toegestane lijst.
Zet-Reg "$ChromePol\ExtensionInstallBlocklist" '1' '*' 'String'
for ($i = 0; $i -lt $Ids.Count; $i++) { Zet-Reg "$ChromePol\ExtensionInstallAllowlist" "$($i + 1)" $Ids[$i] 'String' }

# --- 3. bestanden en native host ----------------------------------------------------------
Write-Host 'Bestanden' -ForegroundColor Cyan
Stap 'oude native host (versie 1.0.1), pauzehulp en snelkoppeling opruimen' {
  Remove-Item -Path "HKLM:\SOFTWARE\Google\Chrome\NativeMessagingHosts\$OudeHost" -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath "$InstallDir\host", "$InstallDir\kiosk-starten.cmd" -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'Kiosk starten.lnk') -Force -ErrorAction SilentlyContinue
}
Stap "kopieer watchdog en vbs naar $InstallDir" {
  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  Copy-Item (Join-Path $PSScriptRoot 'watchdog.ps1'), (Join-Path $PSScriptRoot 'start-verborgen.vbs') $InstallDir -Force
  # De map is alleen schrijfbaar voor Beheer/SYSTEM: Kiosk mag lezen en uitvoeren.
  & icacls.exe $InstallDir /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX' | Out-Null
}
Zet-Reg $AppKey 'StartUrl' $StartUrl 'String'
Zet-Reg $AppKey 'Mode' $Mode 'String'
Zet-Reg $AppKey 'ChromePath' $chrome 'String'
Zet-Reg $AppKey 'InstallDir' $InstallDir 'String'
Zet-Reg $AppKey 'KioskUser' $KioskUser 'String'

# --- 4. Windows-beperkingen (machinebreed) --------------------------------------------------
Write-Host 'Windows-beperkingen' -ForegroundColor Cyan
# Geen HideFastUserSwitching: die haalt Gebruiker wisselen weg uit het Ctrl+Alt+Del-scherm, waar de beheerder het nodig heeft.
Stap 'oude instelling HideFastUserSwitching weghalen (Gebruiker wisselen moet werken)' {
  Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name HideFastUserSwitching -ErrorAction SilentlyContinue
}
Zet-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\EdgeUI' 'AllowEdgeSwipe' 0
Zet-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Explorer' 'DisableNotificationCenter' 1

# --- 5. per-gebruiker instellingen van Kiosk (hive laden) --------------------------------------------
Write-Host "Instellingen voor het account $KioskUser" -ForegroundColor Cyan
$shellWaarde = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$InstallDir\watchdog.ps1`" -AlsShell"
function Zet-KioskGebruiker {
  $sid = (Get-LocalUser -Name $KioskUser).SID.Value
  $profiel = (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$sid" -ErrorAction SilentlyContinue).ProfileImagePath
  if (-not $profiel) {
    Write-Host '  profiel bestaat nog niet; wordt aangemaakt'
    $cred = New-Object pscredential(".\$KioskUser", $KioskPassword)
    Start-Process cmd.exe -ArgumentList '/c exit' -Credential $cred -LoadUserProfile -WindowStyle Hidden -Wait
    $profiel = (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$sid" -ErrorAction SilentlyContinue).ProfileImagePath
  }
  if (-not $profiel) { throw "Profiel van $KioskUser niet gevonden. Meld $KioskUser eenmaal aan, meld af, en draai dit script opnieuw." }
  $geladen = Test-Path "Registry::HKEY_USERS\$sid"
  $root = "Registry::HKEY_USERS\$sid"
  if (-not $geladen) {
    & reg.exe load HKU\AanmeldkioskTmp "$profiel\NTUSER.DAT" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Kan het register van Kiosk niet laden (is het account nu aangemeld?).' }
    $root = 'Registry::HKEY_USERS\AanmeldkioskTmp'
  }
  try {
    $pol = "$root\Software\Microsoft\Windows\CurrentVersion\Policies"
    foreach ($p in @(@("$pol\Explorer", 'NoWinKeys', 1), @("$pol\System", 'DisableTaskMgr', 1), @("$pol\System", 'DisableLockWorkstation', 1),
                     @("$pol\System", 'DisableChangePassword', 1), @("$root\Software\Policies\Microsoft\Windows\Explorer", 'DisableNotificationCenter', 1),
                     @("$root\Software\Microsoft\TabletTip\1.7", 'EnableDesktopModeAutoInvoke', 1))) {
      if (-not (Test-Path $p[0])) { New-Item -Path $p[0] -Force | Out-Null }
      New-ItemProperty -LiteralPath $p[0] -Name $p[1] -Value $p[2] -PropertyType DWord -Force | Out-Null
    }
    $wl = "$root\Software\Microsoft\Windows NT\CurrentVersion\Winlogon"
    if (-not (Test-Path $wl)) { New-Item -Path $wl -Force | Out-Null }
    if ($Mode -eq 'streng') { New-ItemProperty -LiteralPath $wl -Name Shell -Value $shellWaarde -PropertyType String -Force | Out-Null }
    else { Remove-ItemProperty -LiteralPath $wl -Name Shell -ErrorAction SilentlyContinue }
  } finally {
    if (-not $geladen) { [gc]::Collect(); Start-Sleep -Milliseconds 500; & reg.exe unload HKU\AanmeldkioskTmp | Out-Null }
  }
}
if ($DryRun) {
  Write-Host "[droogloop] HKCU van ${KioskUser}: NoWinKeys=1, DisableTaskMgr=1, DisableLockWorkstation=1, DisableChangePassword=1, DisableNotificationCenter=1, aanraaktoetsenbord altijd"
  if ($Mode -eq 'streng') { Write-Host "[droogloop] Winlogon\Shell van $KioskUser = $shellWaarde" -ForegroundColor Yellow }
} else { Zet-KioskGebruiker }

# --- 6. opstarttaak (alleen normale stand) ---------------------------------------------------
if ($Mode -eq 'normaal') {
  Stap "geplande taak '$TaskName' (bij aanmelden van $KioskUser)" {
    $actie = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$InstallDir\start-verborgen.vbs`""
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $KioskUser
    $principal = New-ScheduledTaskPrincipal -UserId $KioskUser -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $TaskName -Action $actie -Trigger $trigger -Principal $principal -Force | Out-Null
  }
} else {
  Stap "geplande taak '$TaskName' verwijderen (streng: de watchdog is de shell)" {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  }
}

# --- 7. automatisch aanmelden --------------------------------------------------------------------
Write-Host 'Automatisch aanmelden' -ForegroundColor Cyan
if ($AutologonPath -and ($DryRun -or (Test-Path $AutologonPath))) {
  Stap "Autologon voor $KioskUser (wachtwoord als LSA-geheim, niet leesbaar in het register)" {
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($KioskPassword))
    & $AutologonPath $KioskUser $env:COMPUTERNAME $plain /accepteula | Out-Null
    $plain = $null
  }
  # Geen ForceAutoLogon: na Afmelden (Ctrl+Alt+Del) moet het aanmeldscherm komen, zodat de beheerder zich als Beheer aanmeldt.
  # Na opnieuw opstarten meldt Autologon Kiosk weer vanzelf aan.
  Stap 'oude instelling ForceAutoLogon weghalen' { Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon' -Name ForceAutoLogon -ErrorAction SilentlyContinue }
} else {
  Write-Warning 'Automatisch aanmelden is niet ingesteld: geef -AutologonPath op (Autologon.exe van Sysinternals, zelf downloaden) of stel het later in met Autologon.exe.'
}

# --- 8. energie ------------------------------------------------------------------------------------
Write-Host 'Energie' -ForegroundColor Cyan
Stap 'scherm en slaapstand nooit (netstroom en accu), aan/uit-knop = niets doen' {
  foreach ($a in @('monitor-timeout-ac','monitor-timeout-dc','standby-timeout-ac','standby-timeout-dc','hibernate-timeout-ac','hibernate-timeout-dc')) { & powercfg.exe /change $a 0 | Out-Null }
  & powercfg.exe /hibernate off | Out-Null
  foreach ($c in 'setacvalueindex','setdcvalueindex') {
    & powercfg.exe /$c SCHEME_CURRENT SUB_BUTTONS PBUTTONACTION 0 | Out-Null
    & powercfg.exe /$c SCHEME_CURRENT SUB_BUTTONS LIDACTION 0 | Out-Null
  }
  & powercfg.exe /setactive SCHEME_CURRENT | Out-Null
}

Write-Host ''
Write-Host 'Klaar. Handmatig nog: draaivergrendeling aan (Instellingen > Systeem > Beeldscherm), actieve uren voor Windows Update,' -ForegroundColor Green
Write-Host 'tabletmodus uit. Start daarna de tablet opnieuw op. Handleiding: docs/chrome-extensie.md' -ForegroundColor Green
