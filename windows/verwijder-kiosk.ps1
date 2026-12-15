<#
.SYNOPSIS
  Zet een kiosktablet terug: haalt precies op wat de installatie heeft gezet (ook een oude installatie zonder administratie, en een oude native host uit versie 1.0.1).
.DESCRIPTION
  Liever een menu? Start dan Verwijderen.cmd (wizard). Draai als Beheer in PowerShell:
    .\verwijder-kiosk.ps1  [-Onderdelen Bewaker,Beperkingen] [-AccountsVerwijderen] [-Stil] [-DryRun]
  Zonder -Onderdelen worden de onderdelen verwijderd die volgens HKLM\SOFTWARE\Aanmeldkiosk\Geinstalleerd zijn gezet;
  is die administratie er niet (installatie met een oude versie van het script), dan alles.
  Chrome, Windows-updates en de accounts blijven staan (tenzij -AccountsVerwijderen of -Onderdelen Accounts: dan verdwijnt het Kiosk-account met profiel; Beheer blijft altijd).
  Automatisch aanmelden wordt uitgezet; het opgeslagen LSA-geheim verdwijnt pas als je Autologon.exe opnieuw draait met een leeg wachtwoord.
  Energie-instellingen worden niet teruggezet (Instellingen > Systeem > Energie en slaapstand).
#>
[CmdletBinding()]
param(
  [string[]]$Onderdelen = 'Alles',
  [switch]$AccountsVerwijderen, [switch]$Stil, [switch]$DryRun, [string]$KioskUser = 'Kiosk'
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'kiosk-lib.ps1')
$c = Nieuw-KioskConfig
$c.KioskUser = $KioskUser; $c.DryRun = [bool]$DryRun; $c.Stil = [bool]$Stil; $c.AccountsVerwijderen = [bool]$AccountsVerwijderen
$script:Cfg = $c

$Onderdelen = @($Onderdelen | ForEach-Object { $_ -split '[,;]' } | Where-Object { $_ } | ForEach-Object { $_.Trim() })
foreach ($o in $Onderdelen) { if (@('Alles') + $script:KioskNamen -notcontains $o) { throw "Onbekend onderdeel '$o'. Kies uit: Alles, $($script:KioskNamen -join ', ')" } }
if ($Onderdelen -contains 'Alles') {
  $rec = @(Get-Geinstalleerd)
  if ($rec.Count) { $lijst = $rec; Schrijf "Volgens de administratie is geinstalleerd: $($rec -join ', ')" 'kop' }
  else { $lijst = $script:KioskNamen; Schrijf 'Geen administratie gevonden (oude installatie): alles wordt opgeruimd.' 'kop' }
  if (-not $AccountsVerwijderen) { $lijst = @($lijst | Where-Object { $_ -ne 'Accounts' }) } elseif ($lijst -notcontains 'Accounts') { $lijst += 'Accounts' }
} else { $lijst = @($Onderdelen) }

if (-not $DryRun -and -not (Test-Beheerder)) { throw 'Start PowerShell als administrator en draai het script opnieuw.' }
if ($DryRun) { Schrijf 'PROEFDRAAI: er wordt niets gewijzigd.' 'dry' }
$fouten = Invoke-Onderdelen $lijst 'Verwijder'
Write-Host ''
if ($fouten) { Write-Host "Klaar met $fouten fout(en)." -ForegroundColor Red; exit 1 }
Write-Host 'Klaar. Start de tablet opnieuw op. De extensie zelf haal je weg in Chrome (of via het beleid van de organisatie).' -ForegroundColor Green
