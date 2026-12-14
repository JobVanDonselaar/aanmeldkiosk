<#
.SYNOPSIS
  Bouwt de Chrome-extensie: kopieert de gedeelde bestanden naar gen\ en maakt een zip.
.DESCRIPTION
  Geen node nodig. Bron blijft docs\qr\kiosk\*, docs\qr\lang\talen.json, docs\qr\jsQR.js en
  app\src\main\assets\loginfill.js. Na dit script is deze map zelf als 'Uitgepakte extensie' te laden
  (chrome://extensions, ontwikkelaarsmodus), en staat de zip in dist\chrome\.
.PARAMETER ZonderZip
  Alleen gen\ vullen.
#>
param([switch]$ZonderZip)
$ErrorActionPreference = 'Stop'
$ext  = $PSScriptRoot
$root = Split-Path $ext -Parent
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lees($p)  { [IO.File]::ReadAllText($p, $utf8) }
function Schrijf($p, $t) { [IO.File]::WriteAllText($p, $t, $utf8) }
function Js($s) { ConvertTo-Json $s -Compress }   # tekst als JSON-tekenreeks

$kiosk = Join-Path $root 'docs\qr\kiosk'
$gen   = Join-Path $ext 'gen'
if (Test-Path $gen) { Remove-Item $gen -Recurse -Force }
New-Item -ItemType Directory -Path $gen | Out-Null

# 1. pagecfg.js: dezelfde rekenregels als de generator
Copy-Item (Join-Path $kiosk 'pagecfg.js') (Join-Path $gen 'pagecfg.js')

# 2. page.js: enhancer + birthday, __CFG__ -> window.__akCfg (gezet door AK.page.inject)
$enh = Lees (Join-Path $kiosk 'enhancer.js')
if (-not $enh.Contains('__CFG__') -or -not $enh.Contains('/*__BIRTHDAY__*/')) { throw 'enhancer.js mist __CFG__ of /*__BIRTHDAY__*/' }
$page = $enh.Replace('__CFG__', 'window.__akCfg').Replace('/*__BIRTHDAY__*/', (Lees (Join-Path $kiosk 'birthday.js')))
Schrijf (Join-Path $gen 'page.js') $page

# 3. files.json: thema's, merkstijl, passend maken en talen voor buildPageCfg
$th = @('premium', 'modern', 'contrast', 'compact') | ForEach-Object { '"{0}":{1}' -f $_, (Js (Lees (Join-Path $kiosk "theme\$_.css"))) }
$talen = (Lees (Join-Path $root 'docs\qr\lang\talen.json')).Trim()
$files = '{{"base":{0},"brand":{1},"fit":{2},"theme":{{{3}}},"talen":{4}}}' -f `
  (Js (Lees (Join-Path $kiosk 'theme\base.css'))), (Js (Lees (Join-Path $kiosk 'theme\standard-brand.css'))), `
  (Js (Lees (Join-Path $kiosk 'theme\fit.css'))), ($th -join ','), $talen
$null = $files | ConvertFrom-Json   # controle: geldige JSON
Schrijf (Join-Path $gen 'files.json') $files

# 4. jsQR (QR scannen in beheer) en loginfill (alleen gebruikersnaam, nooit wachtwoord)
Copy-Item (Join-Path $root 'docs\qr\jsQR.js') (Join-Path $gen 'jsQR.js')
$lf = Lees (Join-Path $root 'app\src\main\assets\loginfill.js')
if (-not $lf.Contains('__AK_LOGIN_USER__')) { throw 'loginfill.js mist __AK_LOGIN_USER__' }
Schrijf (Join-Path $gen 'loginfill.js') ("window.__akLoginFillRun = function () {`n" + $lf.Replace('__AK_LOGIN_USER__', '(window.__akLoginUser || "")') + "`n};`n")

# 5. controle: de extensie is compleet
$manifest = Get-Content (Join-Path $ext 'manifest.json') -Raw | ConvertFrom-Json
$versie = $manifest.version
foreach ($f in @('sw.js', 'schema.json', 'content\kiosk.js', 'content\loginuser.js', 'pages\beheer.html', 'pages\storing.html', 'lib\config.js', 'lib\log.js', 'lib\page.js')) {
  if (-not (Test-Path (Join-Path $ext $f))) { throw "ontbreekt: $f" }
}
Write-Host "gen\ gevuld (versie $versie)"
if ($ZonderZip) { return }

# 6. zip met alleen wat Chrome nodig heeft
$uit = Join-Path $root 'dist\chrome'
$map = Join-Path $uit "aanmeldkiosk-$versie"
if (Test-Path $map) { Remove-Item $map -Recurse -Force }
New-Item -ItemType Directory -Path $map -Force | Out-Null
foreach ($i in @('manifest.json', 'sw.js', 'schema.json', 'lib', 'content', 'pages', 'gen', 'icons')) {
  $p = Join-Path $ext $i
  if (Test-Path $p) { Copy-Item $p (Join-Path $map $i) -Recurse }
}
$zip = Join-Path $uit "aanmeldkiosk-$versie.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $map '*') -DestinationPath $zip
Write-Host "Klaar: $zip"
Write-Host "Testen: chrome://extensions > Ontwikkelaarsmodus > Uitgepakte extensie laden > $ext"
