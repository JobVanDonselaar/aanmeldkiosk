<#
.SYNOPSIS
  Publiceert een nieuwe versie van de app.

.DESCRIPTION
  1. Verhoogt versionCode (+1) en versionName (patch +1, of -VersionName) in app\build.gradle.kts.
  2. Bouwt de ondertekende release-APK (sleutel uit keystore.properties).
  3. Schrijft de APK en het manifest met sha256 naar dist\update\:
     Aanmeldkiosk-<versie>.apk + version.json, en kopieert de APK naar dist\Aanmeldkiosk.apk.
  4. Standaard: commit + push van de broncode en een GitHub-release met de APK en het manifest.
     Met -NoGitHub alleen lokaal; zet dan de bestanden uit dist\update\ zelf op een webserver.

.EXAMPLE
  .\publiceer-update.ps1 -Notes "Herstel verbeterd"
.EXAMPLE
  .\publiceer-update.ps1 -NoGitHub -BaseUrl https://server.example/aanmeldkiosk
#>
param(
    [string]$VersionName,
    [string]$Notes = "",
    [string]$GitHubRepo = "JobVanDonselaar/aanmeldkiosk",
    [string]$GhUser = "JobVanDonselaar",
    [switch]$NoGitHub,
    [string]$BaseUrl,
    # Publiceer de huidige versie zonder het versienummer te verhogen (eerste release).
    [switch]$NoBump
)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Test-Path keystore.properties)) { throw "keystore.properties ontbreekt: zonder release-sleutel geen update." }

# --- 1. Versie
$gradleFile = "app\build.gradle.kts"
$gradle = Get-Content $gradleFile -Raw
$code = [int]([regex]::Match($gradle, 'versionCode\s*=\s*(\d+)').Groups[1].Value)
$name = [regex]::Match($gradle, 'versionName\s*=\s*"([^"]+)"').Groups[1].Value
if (-not $NoBump) {
    $code++
    if (-not $VersionName) {
        $parts = $name.Split('.') | ForEach-Object { [int]$_ }
        while ($parts.Count -lt 3) { $parts += 0 }
        $parts[2]++
        $VersionName = $parts -join '.'
    }
    $name = $VersionName
    $gradle = $gradle -replace 'versionCode\s*=\s*\d+', "versionCode = $code"
    $gradle = $gradle -replace 'versionName\s*=\s*"[^"]+"', "versionName = `"$name`""
    [IO.File]::WriteAllText((Resolve-Path $gradleFile), $gradle, (New-Object Text.UTF8Encoding($false)))
}
Write-Host "Versie $name (versionCode $code)"

# --- 2. Bouwen
$tooling = Join-Path $env:LOCALAPPDATA "KioskTooling\jdk"
if (-not $env:JAVA_HOME -and (Test-Path $tooling)) {
    $env:JAVA_HOME = (Get-ChildItem $tooling -Directory | Select-Object -First 1).FullName
}
if (-not $env:JAVA_TOOL_OPTIONS) { $env:JAVA_TOOL_OPTIONS = "-Djavax.net.ssl.trustStoreType=Windows-ROOT" }
& .\gradlew.bat clean assembleRelease -q
if ($LASTEXITCODE -ne 0) { throw "Bouwen mislukt" }

# --- 3. Bestanden (één app: Aanmeldkiosk-<versie>.apk + version.json)
$out = "dist\update"
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force $out | Out-Null
$apkName = "Aanmeldkiosk-$name.apk"
$built = "app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $built)) { throw "APK ontbreekt: $built" }
Copy-Item $built (Join-Path $out $apkName)
Copy-Item $built "dist\Aanmeldkiosk.apk" -Force
$sha = (Get-FileHash (Join-Path $out $apkName) -Algorithm SHA256).Hash.ToLower()
if (-not $NoGitHub) { $apkUrl = "https://github.com/$GitHubRepo/releases/download/v$name/$apkName" }
elseif ($BaseUrl) { $apkUrl = "$($BaseUrl.TrimEnd('/'))/$apkName" }
else { $apkUrl = $apkName }  # relatief: naast het json-bestand
$manifest = [ordered]@{ versionCode = $code; versionName = $name; apkUrl = $apkUrl; sha256 = $sha }
[IO.File]::WriteAllText((Join-Path (Resolve-Path $out) "version.json"),
    ($manifest | ConvertTo-Json), (New-Object Text.UTF8Encoding($false)))
# Ook als Aanmeldkiosk.apk (vaste naam): .../releases/latest/download/Aanmeldkiosk.apk wijst zo altijd naar de nieuwste versie.
$assets = @((Join-Path $out $apkName), (Join-Path $out "version.json"), "dist\Aanmeldkiosk.apk")
Write-Host "Klaar: $out\$apkName en $out\version.json (sha256 $sha)"

if ($NoGitHub) { return }

# --- 4. GitHub
$token = (& gh auth token --user $GhUser 2>$null)
if ($LASTEXITCODE -ne 0 -or -not $token) { throw "Geen gh-login voor $GhUser (gh auth login)" }
$env:GH_TOKEN = $token.Trim()

if (Test-Path .git) {
    # The QR generator previews the styles with the app's own CSS.
    Copy-Item app\src\main\assets\theme\*.css docs\qr\preview\ -Force
    git add -A
    $forbidden = git diff --cached --name-only | Where-Object { $_ -match '(\.jks|\.keystore|keystore\.properties|local\.properties|^signing/|^dist/|/build/)' }
    if ($forbidden) { git reset -q; throw "Geheime of gebouwde bestanden staan klaar voor commit: $forbidden" }
    git diff --cached --quiet
    if ($LASTEXITCODE -ne 0) {
        git commit -q -m "Versie $name" -m "Co-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>"
    }
    git -c 'credential.helper=' -c 'credential.helper=!gh auth git-credential' push -q
    if ($LASTEXITCODE -ne 0) { throw "git push mislukt" }
}

if (-not $Notes) { $Notes = "Versie $name" }
& gh release create "v$name" @assets `
    --repo $GitHubRepo --title "Versie $name" --notes $Notes --latest
if ($LASTEXITCODE -ne 0) { throw "gh release create mislukt" }
Write-Host "Gepubliceerd: https://github.com/$GitHubRepo/releases/tag/v$name"
