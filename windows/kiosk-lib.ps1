# Gedeelde logica van de kiosk-installatie (wizard via Aanmeldkiosk-Windows.cmd, installeer-kiosk.ps1 en verwijder-kiosk.ps1).
# Wordt met  . .\kiosk-lib.ps1  ingelezen; niet los te draaien. Alleen ASCII (Windows PowerShell 5.1 leest UTF-8 zonder BOM verkeerd).
#
# Een onderdeel = een functie Installeer-<Naam> en Verwijder-<Naam>. De instellingen staan in $script:Cfg (zie Nieuw-KioskConfig).
# Met Cfg.DryRun wordt niets gewijzigd: alle stappen worden alleen getoond.

$script:KioskVersie = '2.0'
$script:InstallDir  = Join-Path $env:ProgramData 'Aanmeldkiosk'
$script:ChromePol   = 'HKLM:\SOFTWARE\Policies\Google\Chrome'
$script:AppKey      = 'HKLM:\SOFTWARE\Aanmeldkiosk'
$script:RecKey      = 'HKLM:\SOFTWARE\Aanmeldkiosk\Geinstalleerd'   # een waarde per geinstalleerd onderdeel
$script:TaskName    = 'Aanmeldkiosk watchdog'
$script:OudeHost    = 'nl.aanmeldkiosk.host'                        # native host uit 1.0.1, alleen nog om op te ruimen
$script:TestId      = 'pkjddnmbfigellnjbcgnklnebobolefg'
$script:Cfg         = $null
$script:KioskLog    = $null   # optioneel: scriptblock { param($tekst, $soort) } (de wizard toont de regels zelf)
$script:KioskVoortgang = $null # optioneel: scriptblock { param($nummer, $totaal, $naam) }

# Volgorde van installeren. Verwijderen gaat in omgekeerde volgorde.
$script:KioskOnderdelen = @(
  [pscustomobject]@{ Naam = 'Accounts'; Titel = 'Accounts Beheer en Kiosk'; Aanbevolen = $true; Vereist = ''
    Wat = 'Maakt de lokale accounts Beheer (administrator) en Kiosk (standaardgebruiker) aan als ze nog niet bestaan. Bestaande accounts blijven ongemoeid.'
    Zelf = 'Instellingen > Accounts > Gezin en andere gebruikers, of in een opdrachtprompt met net user.' }
  [pscustomobject]@{ Naam = 'Autologon'; Titel = 'Automatisch aanmelden'; Aanbevolen = $true; Vereist = 'Kiosk-account'
    Wat = 'Kiosk meldt zich na het opstarten vanzelf aan, met Autologon van Sysinternals (het wachtwoord staat versleuteld als LSA-geheim, niet leesbaar in het register).'
    Zelf = 'Autologon.exe zelf draaien, of netplwiz (minder veilig: wachtwoord staat dan in het register).' }
  [pscustomobject]@{ Naam = 'ChromeBeleid'; Titel = 'Chrome-beleid'; Aanbevolen = $true; Vereist = ''
    Wat = 'Chrome-beleid in het register: de extensie wordt geforceerd (en is de enige), camera voor de aanmeldsite, geen incognito, gast, bestandskiezer, downloads of ontwikkelaarstools.'
    Zelf = 'Groepsbeleid (ADMX), Intune, of het bestand chrome-beleid.reg. Dit is het minimum voor een werkende kiosk.' }
  [pscustomobject]@{ Naam = 'Bewaker'; Titel = 'Bewaker (watchdog)'; Aanbevolen = $true; Vereist = 'Kiosk-account'
    Wat = 'Houdt Chrome in kioskstand draaiend en start het binnen enkele seconden opnieuw als het stopt. Streng: de bewaker is de shell van Kiosk (geen Bureaublad of Verkenner). Normaal: Verkenner blijft, de bewaker start bij het aanmelden.'
    Zelf = 'Taakplanner met chrome.exe --kiosk, opnieuw starten bij stoppen (zie docs/windows-handmatig.md; minder robuust).' }
  [pscustomobject]@{ Naam = 'Beperkingen'; Titel = 'Beperkingen van het Kiosk-account'; Aanbevolen = $true; Vereist = 'Kiosk-account'
    Wat = 'Zet Windows-sneltoetsen, Taakbeheer, vergrendelen, wachtwoord wijzigen, meldingencentrum en schermrandvegen uit voor Kiosk. Ctrl+Alt+Del met Afmelden blijft werken.'
    Zelf = 'Lokaal groepsbeleid (gpedit) of de registerwaarden in docs/windows-handmatig.md.' }
  [pscustomobject]@{ Naam = 'Energie'; Titel = 'Energie-instellingen'; Aanbevolen = $true; Vereist = ''
    Wat = 'Scherm en slaapstand nooit, geen sluimerstand, aan/uit-knop en tabletklep doen niets.'
    Zelf = 'Instellingen > Systeem > Energie en slaapstand, of powercfg.' }
)
$script:KioskNamen = @($script:KioskOnderdelen | ForEach-Object { $_.Naam })

function Nieuw-KioskConfig {
  @{
    StartUrl = 'https://aanmeldfunctie.exquise.nl/'; ExtensionId = 'jaifgeppkfmefpojffmgnkamobaebkbj'; MetTestId = $false
    UpdateUrl = 'https://clients2.google.com/service/update2/crx'; Mode = 'streng'; AutologonPath = $null
    AdminUser = 'Beheer'; KioskUser = 'Kiosk'; AdminPassword = $null; KioskPassword = $null
    DryRun = $false; Stil = $false; AccountsVerwijderen = $false
  }
}

# --- uitvoer ---------------------------------------------------------------------------------
function Schrijf([string]$tekst, [string]$soort = 'info') {
  if ($script:KioskLog) { & $script:KioskLog $tekst $soort; return }
  switch ($soort) {
    'kop'  { Write-Host $tekst -ForegroundColor Cyan }
    'dry'  { Write-Host $tekst -ForegroundColor Yellow }
    'warn' { Write-Host "WAARSCHUWING: $tekst" -ForegroundColor Yellow }
    'ok'   { Write-Host $tekst -ForegroundColor Green }
    'fout' { Write-Host $tekst -ForegroundColor Red }
    default { Write-Host $tekst }
  }
}
function Stap([string]$tekst, [scriptblock]$actie) {
  if ($script:Cfg.DryRun) { Schrijf "[proefdraai] $tekst" 'dry'; return }
  Schrijf "- $tekst"
  & $actie
}
function Zet-Reg([string]$pad, [string]$naam, $waarde, [string]$type = 'DWord') {
  Stap "register $pad  $naam = $waarde" {
    if (-not (Test-Path -LiteralPath $pad)) { New-Item -Path $pad -Force | Out-Null }
    New-ItemProperty -LiteralPath $pad -Name $naam -Value $waarde -PropertyType $type -Force | Out-Null
  }
}

# --- hulpfuncties ----------------------------------------------------------------------------
function Test-Beheerder {
  ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}
function Get-ChromePad {
  @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
}
function Test-Account([string]$naam) { [bool](Get-LocalUser -Name $naam -ErrorAction SilentlyContinue) }
function Get-Geinstalleerd {
  $k = Get-Item -LiteralPath $script:RecKey -ErrorAction SilentlyContinue
  if ($k) { @($k.Property | Where-Object { $script:KioskNamen -contains $_ }) } else { @() }
}
function Markeer-Geinstalleerd([string]$naam) { Zet-Reg $script:RecKey $naam ((Get-Date).ToString('s')) 'String' }
function Wis-Markering([string]$naam) {
  Stap "markering $naam weghalen" { Remove-ItemProperty -LiteralPath $script:RecKey -Name $naam -ErrorAction SilentlyContinue }
}
function Ruim-RecordOp {
  if ($script:Cfg.DryRun) { return }
  $k = Get-Item -LiteralPath $script:AppKey -ErrorAction SilentlyContinue
  if (-not $k) { return }
  $rec = Get-Item -LiteralPath $script:RecKey -ErrorAction SilentlyContinue
  if ((@($k.Property).Count -eq 0) -and (-not $rec -or @($rec.Property).Count -eq 0)) {
    Remove-Item -LiteralPath $script:AppKey -Recurse -Force -ErrorAction SilentlyContinue
  }
}
function Nieuw-WachtwoordTekst {
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $tekens = [char[]]((48..57) + (65..90) + (97..122))
  $b = New-Object byte[] 24; $rng.GetBytes($b)
  -join ($b | ForEach-Object { $tekens[$_ % $tekens.Length] })
}

# Controle van de keuze: geeft een lijst met problemen terug (leeg = in orde).
function Controleer-Keuze([string[]]$lijst, [bool]$verwijderen = $false) {
  $p = New-Object Collections.Generic.List[string]
  $c = $script:Cfg
  if ($c.StartUrl -notmatch '^https://[^\s/]+') { $p.Add('Het startadres moet met https:// beginnen.') }
  foreach ($u in @($c.AdminUser, $c.KioskUser)) { if ($u -notmatch '^[A-Za-z0-9_.-]{1,20}$') { $p.Add("Ongeldige accountnaam: '$u' (gebruik letters, cijfers, punt, streepje; maximaal 20 tekens).") } }
  if ($c.AdminUser -eq $c.KioskUser) { $p.Add('Beheer en Kiosk moeten verschillende accounts zijn.') }
  if ($verwijderen) { return $p.ToArray() }
  $kioskNodig = @('Autologon', 'Bewaker', 'Beperkingen') | Where-Object { $lijst -contains $_ }
  if ($kioskNodig -and ($lijst -notcontains 'Accounts') -and -not (Test-Account $c.KioskUser)) {
    $p.Add("Het account $($c.KioskUser) bestaat niet. Kies ook 'Accounts', of maak het account zelf aan ($($kioskNodig -join ', ') heeft het nodig).")
  }
  if ($lijst -contains 'Accounts' -and -not (Test-Account $c.AdminUser) -and -not $c.AdminPassword -and $c.Stil -and -not $c.DryRun) {
    $p.Add("Het account $($c.AdminUser) bestaat niet en er is geen -AdminPassword opgegeven (stille modus vraagt niets).")
  }
  if ($lijst -contains 'Autologon') {
    if (-not $c.AutologonPath) { $p.Add('Automatisch aanmelden heeft het pad naar Autologon.exe nodig (download van Sysinternals).') }
    elseif (-not $c.DryRun -and -not (Test-Path -LiteralPath $c.AutologonPath)) { $p.Add("Autologon.exe niet gevonden: $($c.AutologonPath)") }
    if (-not $c.KioskPassword -and -not ($lijst -contains 'Accounts' -and -not (Test-Account $c.KioskUser))) {
      $p.Add("Voor automatisch aanmelden is het wachtwoord van $($c.KioskUser) nodig (het account bestaat al): geef het op.")
    }
  }
  if ($lijst -contains 'Bewaker' -and -not $c.DryRun -and -not (Get-ChromePad)) {
    $p.Add('Chrome is niet gevonden (alleen de systeembrede installatie wordt ondersteund). Installeer eerst Chrome voor alle gebruikers.')
  }
  if (-not $c.DryRun -and -not (Test-Beheerder)) { $p.Add('Start als beheerder (rechtsklik > Als administrator uitvoeren), of kies alleen tonen (proefdraai).') }
  $p.ToArray()
}

# Voert onderdelen uit. $actie: 'Installeer' of 'Verwijder'. Geeft het aantal fouten terug.
function Invoke-Onderdelen([string[]]$lijst, [string]$actie) {
  $volgorde = @($script:KioskNamen | Where-Object { $lijst -contains $_ })
  if ($actie -eq 'Verwijder') { [array]::Reverse($volgorde) }
  $fouten = 0; $nr = 0
  foreach ($naam in $volgorde) {
    $nr++
    $titel = ($script:KioskOnderdelen | Where-Object { $_.Naam -eq $naam }).Titel
    if ($script:KioskVoortgang) { & $script:KioskVoortgang $nr $volgorde.Count $titel }
    Schrijf "== $titel" 'kop'
    try { & "$actie-$naam"; Schrijf "   klaar: $titel" 'ok' }
    catch { $fouten++; Schrijf "   FOUT bij $titel : $($_.Exception.Message)" 'fout' }
  }
  if ($actie -eq 'Verwijder') { Ruim-RecordOp }
  $fouten
}

# --- hive van het Kiosk-account -----------------------------------------------------------------
function Met-KioskHive([scriptblock]$actie, [bool]$aanmaken) {
  $c = $script:Cfg
  $u = Get-LocalUser -Name $c.KioskUser -ErrorAction SilentlyContinue
  if (-not $u) { if ($aanmaken) { throw "Het account $($c.KioskUser) bestaat niet." }; Schrijf "  account $($c.KioskUser) bestaat niet; overgeslagen"; return }
  $sid = $u.SID.Value
  $lijstKey = "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$sid"
  $profiel = (Get-ItemProperty $lijstKey -ErrorAction SilentlyContinue).ProfileImagePath
  if (-not $profiel) {
    if (-not $aanmaken) { Schrijf '  profiel bestaat niet; overgeslagen'; return }
    if (-not $c.KioskPassword) { throw "Het profiel van $($c.KioskUser) bestaat nog niet en het wachtwoord is onbekend. Meld $($c.KioskUser) eenmaal aan, meld af en probeer opnieuw." }
    Schrijf '  profiel bestaat nog niet; wordt aangemaakt'
    $cred = New-Object pscredential(".\$($c.KioskUser)", $c.KioskPassword)
    Start-Process cmd.exe -ArgumentList '/c exit' -Credential $cred -LoadUserProfile -WindowStyle Hidden -Wait
    $profiel = (Get-ItemProperty $lijstKey -ErrorAction SilentlyContinue).ProfileImagePath
  }
  if (-not $profiel) { throw "Profiel van $($c.KioskUser) niet gevonden. Meld $($c.KioskUser) eenmaal aan, meld af, en probeer opnieuw." }
  $geladen = Test-Path "Registry::HKEY_USERS\$sid"
  $root = "Registry::HKEY_USERS\$sid"
  if (-not $geladen) {
    & reg.exe load HKU\AanmeldkioskTmp "$profiel\NTUSER.DAT" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Kan het register van $($c.KioskUser) niet laden (is het account nu aangemeld?)." }
    $root = 'Registry::HKEY_USERS\AanmeldkioskTmp'
  }
  try { & $actie $root }
  finally { if (-not $geladen) { [gc]::Collect(); Start-Sleep -Milliseconds 500; & reg.exe unload HKU\AanmeldkioskTmp | Out-Null } }
}
function Zet-HiveWaarde([string]$pad, [string]$naam, $waarde, [string]$type = 'DWord') {
  if (-not (Test-Path -LiteralPath $pad)) { New-Item -Path $pad -Force | Out-Null }
  New-ItemProperty -LiteralPath $pad -Name $naam -Value $waarde -PropertyType $type -Force | Out-Null
}

# --- 1. accounts ---------------------------------------------------------------------------------------
function Zorg-Account([string]$naam, [securestring]$ww, [string]$groep, [string]$omschrijving) {
  $c = $script:Cfg
  if (Test-Account $naam) { Schrijf "- account $naam bestaat al (ongewijzigd)"; return $ww }
  if (-not $ww) {
    if ($c.DryRun) { $ww = ConvertTo-SecureString 'proefdraai' -AsPlainText -Force }
    elseif ($groep -eq 'Administrators') {
      if ($c.Stil) { throw "Geen wachtwoord voor het nieuwe account $naam (geef -AdminPassword op)." }
      $ww = Read-Host "Kies een wachtwoord voor het account $naam (schrijf het op)" -AsSecureString
    } else { $ww = ConvertTo-SecureString (Nieuw-WachtwoordTekst) -AsPlainText -Force }
  }
  $groepSid = if ($groep -eq 'Administrators') { 'S-1-5-32-544' } else { 'S-1-5-32-545' }
  Stap "account $naam aanmaken (groep $groep)" {
    New-LocalUser -Name $naam -Password $ww -PasswordNeverExpires -UserMayNotChangePassword:($groep -ne 'Administrators') -Description $omschrijving | Out-Null
    Add-LocalGroupMember -SID $groepSid -Member $naam
  }
  $ww
}
function Installeer-Accounts {
  $c = $script:Cfg
  $c.AdminPassword = Zorg-Account $c.AdminUser $c.AdminPassword 'Administrators' 'Beheer van de kiosktablet'
  $c.KioskPassword = Zorg-Account $c.KioskUser $c.KioskPassword 'Users' 'Kioskaccount (aanmeldscherm)'
  Markeer-Geinstalleerd 'Accounts'
}
function Verwijder-Accounts {
  $c = $script:Cfg
  if (-not (Test-Account $c.KioskUser)) { Schrijf "- account $($c.KioskUser) bestaat niet"; Wis-Markering 'Accounts'; return }
  Stap "account $($c.KioskUser) verwijderen (met profiel); $($c.AdminUser) blijft staan" {
    $u = Get-LocalUser -Name $c.KioskUser
    $p = Get-CimInstance Win32_UserProfile | Where-Object { $_.SID -eq $u.SID.Value }
    if ($p) { Remove-CimInstance -InputObject $p }
    Remove-LocalUser -Name $c.KioskUser
  }
  Wis-Markering 'Accounts'
}

# --- 2. automatisch aanmelden -----------------------------------------------------------------------------
function Installeer-Autologon {
  $c = $script:Cfg
  if (-not $c.AutologonPath -or (-not $c.DryRun -and -not (Test-Path -LiteralPath $c.AutologonPath))) {
    Schrijf 'Automatisch aanmelden is niet ingesteld: geef het pad naar Autologon.exe (Sysinternals, zelf downloaden) of stel het later in met Autologon.exe.' 'warn'
    return
  }
  if (-not $c.KioskPassword -and -not $c.DryRun) { throw "Wachtwoord van $($c.KioskUser) onbekend: geef het op." }
  Stap "Autologon voor $($c.KioskUser) (wachtwoord als LSA-geheim, niet leesbaar in het register)" {
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($c.KioskPassword))
    & $c.AutologonPath $c.KioskUser $env:COMPUTERNAME $plain /accepteula | Out-Null
    $plain = $null
  }
  # Geen ForceAutoLogon: na Afmelden (Ctrl+Alt+Del) moet het aanmeldscherm komen, zodat de beheerder zich als Beheer aanmeldt.
  Stap 'oude instelling ForceAutoLogon weghalen' { Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon' -Name ForceAutoLogon -ErrorAction SilentlyContinue }
  Markeer-Geinstalleerd 'Autologon'
}
function Verwijder-Autologon {
  Stap 'automatisch aanmelden uitzetten (het LSA-geheim verdwijnt pas als je Autologon.exe met een leeg wachtwoord draait)' {
    $wl = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'
    Set-ItemProperty -Path $wl -Name AutoAdminLogon -Value '0' -ErrorAction SilentlyContinue
    foreach ($n in 'ForceAutoLogon', 'DefaultPassword') { Remove-ItemProperty -Path $wl -Name $n -ErrorAction SilentlyContinue }
  }
  Wis-Markering 'Autologon'
}

# --- 3. Chrome-beleid -----------------------------------------------------------------------------------------
$script:BeleidNamen = 'IncognitoModeAvailability','BrowserGuestModeEnabled','BrowserAddPersonEnabled','PasswordManagerEnabled','AutofillAddressEnabled',
  'AutofillCreditCardEnabled','TranslateEnabled','DeveloperToolsAvailability','PrintingEnabled','DownloadRestrictions','AllowFileSelectionDialogs',
  'BackgroundModeEnabled','BrowserSignin','SyncDisabled','MetricsReportingEnabled','DefaultBrowserSettingEnabled','PromotionalTabsEnabled','ShowHomeButton','HideWebStoreIcon'
function Installeer-ChromeBeleid {
  $c = $script:Cfg; $pol = $script:ChromePol
  $ids = @($c.ExtensionId); if ($c.MetTestId -and $script:TestId -ne $c.ExtensionId) { $ids += $script:TestId }
  $origin = ([uri]$c.StartUrl).GetLeftPart([UriPartial]::Authority)
  $beleid = [ordered]@{
    IncognitoModeAvailability = 1; BrowserGuestModeEnabled = 0; BrowserAddPersonEnabled = 0
    PasswordManagerEnabled = 0; AutofillAddressEnabled = 0; AutofillCreditCardEnabled = 0; TranslateEnabled = 0
    DeveloperToolsAvailability = 2; PrintingEnabled = 0; DownloadRestrictions = 3; AllowFileSelectionDialogs = 0
    BackgroundModeEnabled = 0; BrowserSignin = 0; SyncDisabled = 1; MetricsReportingEnabled = 0
    DefaultBrowserSettingEnabled = 0; PromotionalTabsEnabled = 0; ShowHomeButton = 0; HideWebStoreIcon = 1
  }
  foreach ($k in $beleid.Keys) { Zet-Reg $pol $k $beleid[$k] }
  Zet-Reg "$pol\ExtensionInstallForcelist" '1' "$($c.ExtensionId);$($c.UpdateUrl)" 'String'
  if ($c.MetTestId) { Schrijf 'Test-id toegestaan: laad de uitgepakte extensie zelf (die wordt niet geforceerd).' 'warn' }
  # Camera: sinds extensie 1.0.2 alleen via dit beleid (de extensie heeft geen contentSettings-recht meer).
  Zet-Reg "$pol\VideoCaptureAllowedUrls" '1' $origin 'String'
  Zet-Reg "$pol\AudioCaptureAllowedUrls" '1' $origin 'String'
  Zet-Reg "$pol\ExtensionInstallBlocklist" '1' '*' 'String'
  for ($i = 0; $i -lt $ids.Count; $i++) { Zet-Reg "$pol\ExtensionInstallAllowlist" "$($i + 1)" $ids[$i] 'String' }
  Markeer-Geinstalleerd 'ChromeBeleid'
}
function Verwijder-ChromeBeleid {
  $pol = $script:ChromePol
  Stap 'Chrome-beleid van Aanmeldkiosk verwijderen' {
    foreach ($n in $script:BeleidNamen) { Remove-ItemProperty -Path $pol -Name $n -ErrorAction SilentlyContinue }
    foreach ($k in 'ExtensionInstallForcelist','ExtensionInstallBlocklist','ExtensionInstallAllowlist','VideoCaptureAllowedUrls','AudioCaptureAllowedUrls') {
      Remove-Item -Path "$pol\$k" -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
  Wis-Markering 'ChromeBeleid'
}

# --- 4. bewaker (watchdog) -------------------------------------------------------------------------------------
function Get-ShellWaarde { "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$($script:InstallDir)\watchdog.ps1`" -AlsShell" }
function Installeer-Bewaker {
  $c = $script:Cfg; $dir = $script:InstallDir
  $chrome = Get-ChromePad
  if (-not $chrome) { if ($c.DryRun) { $chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" } else { throw 'Chrome is niet gevonden (alleen de systeembrede installatie wordt ondersteund).' } }
  if (-not (Test-Path (Join-Path $PSScriptRoot 'watchdog.ps1'))) { throw 'watchdog.ps1 ontbreekt naast dit script (draai het vanuit de map windows\).' }
  Stap 'oude native host (versie 1.0.1), pauzehulp en snelkoppeling opruimen' {
    Remove-Item -Path "HKLM:\SOFTWARE\Google\Chrome\NativeMessagingHosts\$($script:OudeHost)" -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath "$dir\host", "$dir\kiosk-starten.cmd" -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'Kiosk starten.lnk') -Force -ErrorAction SilentlyContinue
  }
  Stap "kopieer watchdog en vbs naar $dir" {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    Copy-Item (Join-Path $PSScriptRoot 'watchdog.ps1'), (Join-Path $PSScriptRoot 'start-verborgen.vbs') $dir -Force
    # Alleen schrijfbaar voor Beheer/SYSTEM: Kiosk mag lezen en uitvoeren.
    & icacls.exe $dir /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX' | Out-Null
  }
  Zet-Reg $script:AppKey 'StartUrl' $c.StartUrl 'String'
  Zet-Reg $script:AppKey 'Mode' $c.Mode 'String'
  Zet-Reg $script:AppKey 'ChromePath' $chrome 'String'
  Zet-Reg $script:AppKey 'InstallDir' $dir 'String'
  Zet-Reg $script:AppKey 'KioskUser' $c.KioskUser 'String'
  $shell = Get-ShellWaarde
  if ($c.DryRun) {
    if ($c.Mode -eq 'streng') { Schrijf "[proefdraai] Winlogon\Shell van $($c.KioskUser) = $shell" 'dry' }
    else { Schrijf "[proefdraai] Winlogon\Shell van $($c.KioskUser) weghalen (normaal: Verkenner blijft)" 'dry' }
  } else {
    Schrijf "- Winlogon\Shell van $($c.KioskUser) instellen ($($c.Mode))"
    Met-KioskHive { param($root)
      $wl = "$root\Software\Microsoft\Windows NT\CurrentVersion\Winlogon"
      if ($script:Cfg.Mode -eq 'streng') { Zet-HiveWaarde $wl 'Shell' (Get-ShellWaarde) 'String' }
      else { if (Test-Path $wl) { Remove-ItemProperty -LiteralPath $wl -Name Shell -ErrorAction SilentlyContinue } }
    } $true
  }
  if ($c.Mode -eq 'normaal') {
    Stap "geplande taak '$($script:TaskName)' (bij aanmelden van $($c.KioskUser))" {
      $actie = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$dir\start-verborgen.vbs`""
      $trigger = New-ScheduledTaskTrigger -AtLogOn -User $c.KioskUser
      $principal = New-ScheduledTaskPrincipal -UserId $c.KioskUser -LogonType Interactive -RunLevel Limited
      Register-ScheduledTask -TaskName $script:TaskName -Action $actie -Trigger $trigger -Principal $principal -Force | Out-Null
    }
  } else {
    Stap "geplande taak '$($script:TaskName)' verwijderen (streng: de bewaker is de shell)" {
      Unregister-ScheduledTask -TaskName $script:TaskName -Confirm:$false -ErrorAction SilentlyContinue
    }
  }
  Markeer-Geinstalleerd 'Bewaker'
}
function Verwijder-Bewaker {
  Stap 'processen stoppen (watchdog, oude host)' {
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -match 'watchdog\.ps1|kioskhost\.ps1' -and $_.ProcessId -ne $PID } |
      ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  }
  Stap 'geplande taak verwijderen' { Unregister-ScheduledTask -TaskName $script:TaskName -Confirm:$false -ErrorAction SilentlyContinue }
  if ($script:Cfg.DryRun) { Schrijf "[proefdraai] Winlogon\Shell van $($script:Cfg.KioskUser) weghalen" 'dry' }
  else {
    Schrijf "- Winlogon\Shell van $($script:Cfg.KioskUser) weghalen"
    Met-KioskHive { param($root) Remove-ItemProperty -Path "$root\Software\Microsoft\Windows NT\CurrentVersion\Winlogon" -Name Shell -ErrorAction SilentlyContinue } $false
  }
  Stap 'oude native host, snelkoppeling, programmamap en instellingen verwijderen' {
    Remove-Item -Path "HKLM:\SOFTWARE\Google\Chrome\NativeMessagingHosts\$($script:OudeHost)" -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'Kiosk starten.lnk') -Force -ErrorAction SilentlyContinue
    if (Test-Path $script:InstallDir) { & icacls.exe $script:InstallDir /reset /t | Out-Null; Remove-Item -LiteralPath $script:InstallDir -Recurse -Force -ErrorAction SilentlyContinue }
    foreach ($n in 'StartUrl', 'Mode', 'ChromePath', 'InstallDir', 'KioskUser') { Remove-ItemProperty -LiteralPath $script:AppKey -Name $n -ErrorAction SilentlyContinue }
  }
  Wis-Markering 'Bewaker'
}

# --- 5. beperkingen van het Kiosk-account -----------------------------------------------------------------------------
function Installeer-Beperkingen {
  $c = $script:Cfg
  # Geen HideFastUserSwitching: die haalt Gebruiker wisselen weg uit het Ctrl+Alt+Del-scherm, waar de beheerder het nodig heeft.
  Stap 'oude instelling HideFastUserSwitching weghalen (Gebruiker wisselen moet werken)' {
    Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name HideFastUserSwitching -ErrorAction SilentlyContinue
  }
  Zet-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\EdgeUI' 'AllowEdgeSwipe' 0
  Zet-Reg 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Explorer' 'DisableNotificationCenter' 1
  if ($c.DryRun) {
    Schrijf "[proefdraai] HKCU van $($c.KioskUser): NoWinKeys=1, DisableTaskMgr=1, DisableLockWorkstation=1, DisableChangePassword=1, DisableNotificationCenter=1, aanraaktoetsenbord altijd" 'dry'
  } else {
    Schrijf "- instellingen in het register van $($c.KioskUser)"
    Met-KioskHive { param($root)
      $pol = "$root\Software\Microsoft\Windows\CurrentVersion\Policies"
      Zet-HiveWaarde "$pol\Explorer" 'NoWinKeys' 1
      Zet-HiveWaarde "$pol\System" 'DisableTaskMgr' 1
      Zet-HiveWaarde "$pol\System" 'DisableLockWorkstation' 1
      Zet-HiveWaarde "$pol\System" 'DisableChangePassword' 1
      Zet-HiveWaarde "$root\Software\Policies\Microsoft\Windows\Explorer" 'DisableNotificationCenter' 1
      Zet-HiveWaarde "$root\Software\Microsoft\TabletTip\1.7" 'EnableDesktopModeAutoInvoke' 1
    } $true
  }
  Markeer-Geinstalleerd 'Beperkingen'
}
function Verwijder-Beperkingen {
  Stap 'machinebrede beperkingen terugzetten' {
    Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name HideFastUserSwitching -ErrorAction SilentlyContinue
    Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\EdgeUI' -Name AllowEdgeSwipe -ErrorAction SilentlyContinue
    Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Explorer' -Name DisableNotificationCenter -ErrorAction SilentlyContinue
  }
  if ($script:Cfg.DryRun) { Schrijf "[proefdraai] beperkingen uit het register van $($script:Cfg.KioskUser) halen" 'dry' }
  else {
    Schrijf "- beperkingen uit het register van $($script:Cfg.KioskUser) halen"
    Met-KioskHive { param($root)
      $pol = "$root\Software\Microsoft\Windows\CurrentVersion\Policies"
      Remove-ItemProperty -Path "$pol\Explorer" -Name NoWinKeys -ErrorAction SilentlyContinue
      foreach ($n in 'DisableTaskMgr', 'DisableLockWorkstation', 'DisableChangePassword') { Remove-ItemProperty -Path "$pol\System" -Name $n -ErrorAction SilentlyContinue }
      Remove-ItemProperty -Path "$root\Software\Policies\Microsoft\Windows\Explorer" -Name DisableNotificationCenter -ErrorAction SilentlyContinue
    } $false
  }
  Wis-Markering 'Beperkingen'
}

# --- 6. energie ------------------------------------------------------------------------------------------------------------
function Installeer-Energie {
  Stap 'scherm en slaapstand nooit (netstroom en accu), aan/uit-knop = niets doen' {
    foreach ($a in @('monitor-timeout-ac','monitor-timeout-dc','standby-timeout-ac','standby-timeout-dc','hibernate-timeout-ac','hibernate-timeout-dc')) { & powercfg.exe /change $a 0 | Out-Null }
    & powercfg.exe /hibernate off | Out-Null
    foreach ($c in 'setacvalueindex','setdcvalueindex') {
      & powercfg.exe /$c SCHEME_CURRENT SUB_BUTTONS PBUTTONACTION 0 | Out-Null
      & powercfg.exe /$c SCHEME_CURRENT SUB_BUTTONS LIDACTION 0 | Out-Null
    }
    & powercfg.exe /setactive SCHEME_CURRENT | Out-Null
  }
  Markeer-Geinstalleerd 'Energie'
}
function Verwijder-Energie {
  Schrijf '- energie-instellingen worden niet teruggezet (Instellingen > Systeem > Energie en slaapstand)'
  Wis-Markering 'Energie'
}

function Toon-Onderdelen {
  Write-Host ''
  foreach ($o in $script:KioskOnderdelen) {
    $extra = ''; if ($o.Vereist) { $extra = "  (heeft nodig: $($o.Vereist))" }
    Write-Host ("{0,-13} {1}{2}" -f $o.Naam, $o.Titel, $extra) -ForegroundColor Cyan
    Write-Host "              $($o.Wat)"
    Write-Host "              Zelf regelen: $($o.Zelf)" -ForegroundColor DarkGray
  }
  Write-Host ''
}
