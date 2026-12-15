<#
.SYNOPSIS
  Bouwt de Chrome-extensie: kopieert de gedeelde bestanden naar gen\ en maakt een zip.
.DESCRIPTION
  Geen node nodig. Bron blijft docs\qr\kiosk\*, docs\qr\lang\talen.json, docs\qr\jsQR.js.
  Na dit script is deze map zelf als 'Uitgepakte extensie' te laden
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

# 4. jsQR (QR scannen in beheer)
Copy-Item (Join-Path $root 'docs\qr\jsQR.js') (Join-Path $gen 'jsQR.js')

# 4b. editor-kern (schermnabootsing, tekstentabel en configuratie-omzetting; gedeeld met de generator) + de opmaak van de nabootsing
$editor = Join-Path $gen 'editor'
New-Item -ItemType Directory -Path $editor | Out-Null
Copy-Item (Join-Path $kiosk 'editor\*.js') $editor
Copy-Item (Join-Path $root 'docs\qr\preview\site.css') (Join-Path $gen 'site.css')

# 5. controle: de extensie is compleet
$manifest = Get-Content (Join-Path $ext 'manifest.json') -Raw | ConvertFrom-Json
$versie = $manifest.version
foreach ($f in @('sw.js', 'schema.json', 'content\kiosk.js', 'pages\beheer.html', 'pages\bewerk.html', 'pages\bewerk.js', 'pages\storing.html', 'lib\config.js', 'lib\log.js', 'lib\page.js')) {
  if (-not (Test-Path (Join-Path $ext $f))) { throw "ontbreekt: $f" }
}
Write-Host "gen\ gevuld (versie $versie)"
if ($ZonderZip) { return }

# 6. zip met alleen wat Chrome nodig heeft (geen tests, geen documentatie, geen "key": de Web Store geeft zelf een id)
$uit = Join-Path $root 'dist\chrome'
$map = Join-Path $uit "aanmeldkiosk-$versie"
if (Test-Path $map) { Remove-Item $map -Recurse -Force }
New-Item -ItemType Directory -Path $map -Force | Out-Null
foreach ($i in @('sw.js', 'schema.json', 'content', 'pages', 'gen', 'icons')) {
  $p = Join-Path $ext $i
  if (Test-Path $p) { Copy-Item $p (Join-Path $map $i) -Recurse }
}
New-Item -ItemType Directory -Path (Join-Path $map 'lib') | Out-Null
Get-ChildItem (Join-Path $ext 'lib') -Filter *.js | Copy-Item -Destination (Join-Path $map 'lib')
# Testoverride van het adres (alleen voor lokale tests) uitzetten in de store-versie.
$cf = Join-Path $map 'lib\config.js'
$ct = [IO.File]::ReadAllText($cf)
if ($ct -notmatch 'const TEST_OVERRIDE = true;') { throw 'TEST_OVERRIDE ontbreekt in lib\config.js' }
[IO.File]::WriteAllText($cf, $ct.Replace('const TEST_OVERRIDE = true;', 'const TEST_OVERRIDE = false;'), (New-Object Text.UTF8Encoding($false)))
$mf = Lees (Join-Path $ext 'manifest.json')
$mf = [regex]::Replace($mf, '(?m)^\s*"key"\s*:\s*"[^"]*",?\r?\n', '')
# Store-versie: geen localhost/127.0.0.1 (alleen voor testen) in host_permissions, externally_connectable en content-script-matches.
$mo = $mf | ConvertFrom-Json
$lokaal = { param($x) $x -notmatch '^https?://(localhost|127\.0\.0\.1)(:\d+)?/' }
$mo.host_permissions = @($mo.host_permissions | Where-Object { & $lokaal $_ })
$mo.externally_connectable.matches = @($mo.externally_connectable.matches | Where-Object { & $lokaal $_ })
foreach ($c in $mo.content_scripts) { $c.matches = @($c.matches | Where-Object { & $lokaal $_ }) }
$mf = ($mo | ConvertTo-Json -Depth 10)
if ($mf -match '"key"') { throw 'key staat nog in de manifest van de zip' }
if ($mf -match 'localhost|127\.0\.0\.1') { throw 'localhost staat nog in de manifest van de zip' }
Schrijf (Join-Path $map 'manifest.json') $mf
$zip = Join-Path $uit "aanmeldkiosk-$versie.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
# Zelf zippen met '/' in de paden (Compress-Archive in Windows PowerShell 5.1 schrijft '\', dat de Web Store afkeurt).
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$za = [IO.Compression.ZipFile]::Open($zip, 'Create')
try {
  $basis = (Resolve-Path $map).Path.TrimEnd('\') + '\'
  foreach ($f in (Get-ChildItem $map -Recurse -File | Sort-Object FullName)) {
    $naam = $f.FullName.Substring($basis.Length).Replace('\', '/')
    $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($za, $f.FullName, $naam, [IO.Compression.CompressionLevel]::Optimal)
  }
} finally { $za.Dispose() }

# 7. controle van de zip
$za = [IO.Compression.ZipFile]::OpenRead($zip)
try {
  $namen = @($za.Entries | ForEach-Object { $_.FullName })
  if ($namen -notcontains 'manifest.json') { throw 'manifest.json staat niet in de root van de zip' }
  $fout = @($namen | Where-Object { $_ -match '\\' -or $_ -match '^(test|sw|tools)/' -or $_ -match '\.(md|test\.js|ps1)$' })
  if ($fout.Count) { throw ('onverwachte bestanden in de zip: ' + ($fout -join ', ')) }
  $m = $manifest
  $zm = [IO.StreamReader]::new(($za.GetEntry('manifest.json')).Open()).ReadToEnd()
  # Alleen de bedoelde rechten (zonder installatiewaarschuwing): geen tabs, webNavigation, contentSettings of nativeMessaging.
  $toegestaan = @('alarms', 'browsingData', 'idle', 'power', 'scripting', 'storage')
  $rechten = @(($zm | ConvertFrom-Json).permissions | Sort-Object)
  if (($rechten -join ',') -ne ($toegestaan -join ',')) { throw ('onverwachte rechten in de manifest van de zip: ' + ($rechten -join ', ')) }
  if ($zm -match 'localhost|127\.0\.0\.1|"key"') { throw 'manifest in de zip bevat localhost of key' }
  $verplicht = @('sw.js', 'schema.json', 'gen/page.js', 'gen/pagecfg.js', 'gen/files.json', 'gen/jsQR.js', 'gen/site.css', 'gen/editor/screens.js', 'gen/editor/config.js', 'gen/editor/mock.js', 'pages/beheer.html', 'pages/bewerk.html', 'pages/bewerk.js', 'pages/bewerk.css', 'pages/storing.html') + @($m.icons.PSObject.Properties.Value)
  $zc = [IO.StreamReader]::new(($za.GetEntry('lib/config.js')).Open()).ReadToEnd()
  if ($zc -notmatch 'const TEST_OVERRIDE = false;') { throw 'testoverride staat aan in de zip' }
  foreach ($v in $verplicht) { if ($namen -notcontains $v) { throw "ontbreekt in de zip: $v" } }
  Write-Host ("zip: {0} bestanden, {1:N0} bytes, sha256 {2}" -f $namen.Count, (Get-Item $zip).Length, (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower())
} finally { $za.Dispose() }
Write-Host "Klaar: $zip"
Write-Host "Testen: chrome://extensions > Ontwikkelaarsmodus > Uitgepakte extensie laden > $ext"
