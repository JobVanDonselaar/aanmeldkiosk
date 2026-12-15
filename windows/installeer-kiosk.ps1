<#
.SYNOPSIS
  Richt een Windows 10 Home-tablet in als kiosk voor de Chrome-extensie Aanmeldkiosk (opdrachtregel, zonder menu).
.DESCRIPTION
  Liever een menu? Start dan Aanmeldkiosk-Windows.cmd (voorbeeldmodus, daarin de wizard). Dit script doet hetzelfde zonder vragen en is bedoeld voor automatisch uitrollen.
  Draai het als Beheer (administrator), in PowerShell, vanuit de map windows\ van het pakket:
    .\installeer-kiosk.ps1 -AutologonPath C:\tools\Autologon.exe
    .\installeer-kiosk.ps1 -Onderdelen Accounts,ChromeBeleid -Stil
    .\installeer-kiosk.ps1 -Lijst            (toont de onderdelen met uitleg)
  Onderdelen (standaard Alles, zie ook docs/windows-handmatig.md voor de handmatige variant):
    Accounts      lokale accounts Beheer en Kiosk
    Autologon     automatisch aanmelden (Sysinternals Autologon, -AutologonPath)
    ChromeBeleid  Chrome-beleid (extensie geforceerd, camera voor de aanmeldsite, geen incognito/gast/bestandskiezer, ...)
    Bewaker       watchdog (Chrome in --kiosk, herstart bij stoppen); -Mode streng of normaal
    Beperkingen   beperkingen voor het Kiosk-account (sneltoetsen, Taakbeheer, ...); Ctrl+Alt+Del > Afmelden blijft werken
    Energie       scherm aan, geen slaapstand, aan/uit-knop doet niets
  Bewaker, Beperkingen en Autologon hebben het account Kiosk nodig (kies dan ook Accounts, of maak het zelf aan).
  Wat er is geinstalleerd staat in HKLM\SOFTWARE\Aanmeldkiosk\Geinstalleerd; verwijder-kiosk.ps1 ruimt precies dat op.
  Met -DryRun wordt niets gewijzigd: het script toont alleen wat het zou doen.
.PARAMETER Onderdelen     Lijst met onderdelen (of Alles, de standaard).
.PARAMETER Stil           Stel geen vragen (voor automatisch uitrollen); ontbrekende gegevens zijn dan een fout.
.PARAMETER Lijst          Toon de onderdelen met uitleg en stop.
.PARAMETER StartUrl       Adres van de aanmeldfunctie; standaard https://aanmeldfunctie.exquise.nl/ (de extensie werkt alleen daar). Komt op de opdrachtregel van Chrome.
.PARAMETER ExtensionId    Id van de extensie (standaard: het Web Store-id jaifgeppkfmefpojffmgnkamobaebkbj).
.PARAMETER MetTestId      Laat naast het Web Store-id ook het test-id (uitgepakte extensie, pkjddnmbfigellnjbcgnklnebobolefg) toe in het beleid.
.PARAMETER Mode           streng (standaard) of normaal.
.PARAMETER AutologonPath  Pad naar Autologon.exe (Sysinternals, zelf gedownload). Zonder dit pad wordt automatisch aanmelden overgeslagen.
.PARAMETER KioskPassword  Wachtwoord voor Kiosk (SecureString). Zonder: er wordt een willekeurig wachtwoord gemaakt (niet getoond, wel door Autologon opgeslagen).
.PARAMETER AdminPassword  Wachtwoord voor Beheer (SecureString). Zonder: het script vraagt erom als het account nog niet bestaat (met -Stil: fout).
.PARAMETER UpdateUrl      Update-adres voor de geforceerde extensie (standaard: Chrome Web Store).
#>
[CmdletBinding()]
param(
  [string[]]$Onderdelen = 'Alles',
  [switch]$Stil,
  [switch]$Lijst,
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
. (Join-Path $PSScriptRoot 'kiosk-lib.ps1')
if ($Lijst) { Toon-Onderdelen; return }

$c = Nieuw-KioskConfig
$c.StartUrl = $StartUrl; $c.ExtensionId = $ExtensionId; $c.MetTestId = [bool]$MetTestId; $c.UpdateUrl = $UpdateUrl; $c.Mode = $Mode
$c.AutologonPath = $AutologonPath; $c.AdminUser = $AdminUser; $c.KioskUser = $KioskUser
$c.AdminPassword = $AdminPassword; $c.KioskPassword = $KioskPassword; $c.DryRun = [bool]$DryRun; $c.Stil = [bool]$Stil
$script:Cfg = $c

$Onderdelen = @($Onderdelen | ForEach-Object { $_ -split '[,;]' } | Where-Object { $_ } | ForEach-Object { $_.Trim() })   # -File geeft 'A,B' als een tekst door
foreach ($o in $Onderdelen) { if (@('Alles') + $script:KioskNamen -notcontains $o) { throw "Onbekend onderdeel '$o'. Kies uit: Alles, $($script:KioskNamen -join ', ')" } }
$keuze = if ($Onderdelen -contains 'Alles') { $script:KioskNamen } else { @($Onderdelen) }
# Oud gedrag: zonder -AutologonPath en zonder expliciete keuze wordt automatisch aanmelden met een waarschuwing overgeslagen.
if (($Onderdelen -contains 'Alles') -and -not $AutologonPath) { Schrijf 'Geen -AutologonPath: automatisch aanmelden wordt overgeslagen (stel het later in met Autologon.exe).' 'warn'; $keuze = @($keuze | Where-Object { $_ -ne 'Autologon' }) }

$problemen = @(Controleer-Keuze $keuze)
if ($problemen.Count) { throw ("Kan niet doorgaan:`n  - " + ($problemen -join "`n  - ")) }
if ((Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' -ErrorAction SilentlyContinue).SkuPolicyRequired -eq 1) {
  Schrijf 'Deze tablet draait in S-modus: daar werkt Chrome niet. Schakel eerst uit S-modus (Microsoft Store).' 'warn'
}
Schrijf "Onderdelen: $($keuze -join ', ') | stand: $Mode | startadres: $StartUrl | extensie: $ExtensionId" 'kop'
if ($DryRun) { Schrijf 'PROEFDRAAI: er wordt niets gewijzigd.' 'dry' }

$fouten = Invoke-Onderdelen $keuze 'Installeer'

Write-Host ''
if ($fouten) { Write-Host "Klaar met $fouten fout(en); zie de meldingen hierboven." -ForegroundColor Red; exit 1 }
Write-Host 'Klaar. Handmatig nog: draaivergrendeling aan (Instellingen > Systeem > Beeldscherm), actieve uren voor Windows Update,' -ForegroundColor Green
Write-Host 'tabletmodus uit. Start daarna de tablet opnieuw op. Kiosk verlaten: Ctrl+Alt+Del > Afmelden. Handleiding: docs/chrome-extensie.md' -ForegroundColor Green
