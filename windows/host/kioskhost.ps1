<#
.SYNOPSIS
  Native messaging host (nl.aanmeldkiosk.host): pauze + Chrome sluiten, Chrome herstarten, tablet herstarten.
.DESCRIPTION
  Protocol: berichten van Chrome zijn JSON met een lengte van 4 bytes (little endian) ervoor; antwoorden idem.
  Contract: chrome-extensie/lib/berichten.md par. 5. Alleen origins uit kioskhost.json (allowed_origins) worden bediend;
  Chrome zelf dwingt dat ook af, dit is een tweede controle.
  Geen stdin/stdout-gebruik buiten het protocol. -Controle: geen berichten lezen, alleen controleren of het script start.
#>
param([string]$Origin, [switch]$Controle)

$Versie = '1.0.0'
$AppKey = 'HKLM:\SOFTWARE\Aanmeldkiosk'
$Dir    = Join-Path $env:LOCALAPPDATA 'Aanmeldkiosk'
New-Item -ItemType Directory -Force -Path $Dir | Out-Null
$Log    = Join-Path $Dir 'host.log'
function Schrijf-Log([string]$t) { try { Add-Content -LiteralPath $Log -Value ("{0:yyyy-MM-dd HH:mm:ss} {1}" -f (Get-Date), $t) } catch {} }
function Stand { $m = (Get-ItemProperty -Path $AppKey -Name Mode -ErrorAction SilentlyContinue).Mode; if ($m -eq 'normaal') { 'normaal' } else { 'streng' } }

function Lees-Bericht($in) {
  $kop = New-Object byte[] 4
  $n = $in.Read($kop, 0, 4)
  if ($n -lt 4) { return $null }
  $len = [BitConverter]::ToInt32($kop, 0)
  if ($len -le 0 -or $len -gt 65536) { return $null }
  $buf = New-Object byte[] $len; $gelezen = 0
  while ($gelezen -lt $len) { $r = $in.Read($buf, $gelezen, $len - $gelezen); if ($r -le 0) { return $null }; $gelezen += $r }
  return [Text.Encoding]::UTF8.GetString($buf) | ConvertFrom-Json
}
function Stuur-Antwoord($out, $obj) {
  $bytes = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Compress))
  $out.Write([BitConverter]::GetBytes([int]$bytes.Length), 0, 4)
  $out.Write($bytes, 0, $bytes.Length); $out.Flush()
}
function Sluit-Chrome {
  $sid = (Get-Process -Id $PID).SessionId
  Get-Process -Name chrome -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $sid } | Stop-Process -Force -ErrorAction SilentlyContinue
}
function Toegestaan([string]$o) {
  if (-not $o) { return $false }
  $json = Join-Path $PSScriptRoot 'kioskhost.json'
  try { return @((Get-Content -LiteralPath $json -Raw | ConvertFrom-Json).allowed_origins) -contains $o } catch { return $false }
}

if ($Controle) { Write-Host "kioskhost $Versie, stand $(Stand)"; return }
if (-not (Toegestaan $Origin)) { Schrijf-Log "origin geweigerd: $Origin"; exit 1 }

$in = [Console]::OpenStandardInput(); $out = [Console]::OpenStandardOutput()
while ($true) {
  $msg = Lees-Bericht $in
  if ($null -eq $msg) { break }
  $na = $null
  switch ($msg.cmd) {
    'ping' { $antw = @{ ok = $true; version = $Versie; mode = (Stand) } }
    'pause' {
      $min = 10
      try { if ($null -ne $msg.min) { $min = [Math]::Max(1, [Math]::Min(60, [int]$msg.min)) } } catch {}
      [DateTime]::UtcNow.AddMinutes($min).ToString('o') | Set-Content -LiteralPath (Join-Path $Dir 'pauze.txt') -Encoding ASCII
      Schrijf-Log "pauze $min min"
      $antw = @{ ok = $true; min = $min }
      $na = {
        if ((Stand) -eq 'streng') {
          'x' | Set-Content -LiteralPath (Join-Path $Dir 'verkenner.txt') -Encoding ASCII
          Start-Process explorer.exe
        }
        Sluit-Chrome
      }
    }
    'restartChrome' { Schrijf-Log 'Chrome herstarten'; $antw = @{ ok = $true }; $na = { Sluit-Chrome } }
    'restartTablet' { Schrijf-Log 'tablet herstarten'; $antw = @{ ok = $true }; $na = { & shutdown.exe /r /t 5 /c 'Aanmeldkiosk: tablet wordt opnieuw gestart' } }
    default { $antw = @{ ok = $false; error = 'onbekende opdracht' } }
  }
  Stuur-Antwoord $out $antw
  if ($na) { & $na }   # eerst antwoorden, dan handelen: het sluiten van Chrome verbreekt deze verbinding
}
