<#
.SYNOPSIS
  Houdt Chrome in kioskstand draaiend (herstart binnen ca. 3 s).
.DESCRIPTION
  Draait als Kiosk: als shell (-AlsShell, streng) of via start-verborgen.vbs (normaal).
  Startadres en Chrome-pad komen uit HKLM\SOFTWARE\Aanmeldkiosk (gezet door installeer-kiosk.ps1).
  Chrome herstarten gaat via het beheermenu van de extensie (sluit alle vensters); de watchdog start Chrome dan opnieuw.
  De beheerder verlaat de kiosk via Ctrl+Alt+Del > Afmelden; er is geen pauzebestand of hulpscript meer.
  -Controle: toon wat er zou gebeuren en stop (start niets).
#>
[CmdletBinding()]
param([switch]$AlsShell, [switch]$Controle)

$ErrorActionPreference = 'Continue'
$AppKey  = 'HKLM:\SOFTWARE\Aanmeldkiosk'
$Dir     = Join-Path $env:LOCALAPPDATA 'Aanmeldkiosk'
$Log     = Join-Path $Dir 'watchdog.log'
New-Item -ItemType Directory -Force -Path $Dir | Out-Null

function Schrijf-Log([string]$t) {
  try {
    if ((Test-Path $Log) -and (Get-Item $Log).Length -gt 200KB) { Move-Item $Log "$Log.oud" -Force }
    Add-Content -LiteralPath $Log -Value ("{0:yyyy-MM-dd HH:mm:ss} {1}" -f (Get-Date), $t)
  } catch {}
}
function Lees-Instelling([string]$naam) { (Get-ItemProperty -Path $AppKey -Name $naam -ErrorAction SilentlyContinue).$naam }
function Chrome-Draait {
  $sid = (Get-Process -Id $PID).SessionId
  [bool](Get-Process -Name chrome -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $sid })
}
function Start-Chrome {
  $chrome = Lees-Instelling 'ChromePath'
  $url = Lees-Instelling 'StartUrl'
  if (-not $chrome -or -not (Test-Path $chrome) -or -not $url) { Schrijf-Log 'Chrome-pad of startadres ontbreekt (draai installeer-kiosk.ps1)'; return $false }
  $args = @('--kiosk', '--no-first-run', '--disable-session-crashed-bubble', '--noerrdialogs', '--start-maximized', $url)
  if ($Controle) { Write-Host "[controle] zou starten: `"$chrome`" $($args -join ' ')"; return $true }
  Start-Process -FilePath $chrome -ArgumentList $args | Out-Null
  return $true
}

# Een watchdog per sessie.
$nieuw = $false
$mutex = New-Object Threading.Mutex($true, 'Local\AanmeldkioskWatchdog', [ref]$nieuw)
if (-not $nieuw -and -not $Controle) { exit 0 }
Schrijf-Log ("watchdog gestart (shell={0}, stand={1})" -f $AlsShell.IsPresent, (Lees-Instelling 'Mode'))

$starts = New-Object Collections.Generic.List[DateTime]
do {
  try {
    if (-not (Chrome-Draait)) {
      $nu = Get-Date
      [void]$starts.RemoveAll([Predicate[DateTime]]{ param($d) ($nu - $d).TotalMinutes -gt 2 })
      if ($starts.Count -ge 5) {
        Schrijf-Log 'vijf herstarts binnen twee minuten: een minuut wachten'
        $starts.Clear()
        if (-not $Controle) { Start-Sleep -Seconds 60 }
      } else {
        $starts.Add($nu)
        Schrijf-Log 'Chrome draait niet: starten'
        [void](Start-Chrome)
        if (-not $Controle) { Start-Sleep -Seconds 5 }   # geef Chrome tijd om zijn proces te openen
      }
    }
  } catch { Schrijf-Log "fout: $($_.Exception.Message)" }
  if (-not $Controle) { Start-Sleep -Seconds 3 }
} while (-not $Controle)
