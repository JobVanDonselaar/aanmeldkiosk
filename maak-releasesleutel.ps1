# Maakt eenmalig de release-sleutel voor Aanmeldkiosk en keystore.properties.
# BEWAAR signing\ en keystore.properties VEILIG (bijv. kopie in een wachtwoordkluis of
# beveiligde share). Updates moeten altijd met DEZELFDE sleutel worden ondertekend; met een
# andere sleutel installeert Android de update niet en moet de app eerst worden verwijderd.
param(
    [string]$KeystorePath = "signing\aanmeldkiosk-release.jks",
    [string]$Alias = "aanmeldkiosk",
    [string]$Password = ""
)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (Test-Path $KeystorePath) { throw "$KeystorePath bestaat al; overschrijven wordt niet gedaan." }
if (-not $env:JAVA_HOME) { throw "Zet JAVA_HOME naar een JDK 17 installatie." }

if (-not $Password) {
    $chars = [char[]]'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
    $bytes = New-Object byte[] 24
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $Password = -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

New-Item -ItemType Directory -Force (Split-Path $KeystorePath) | Out-Null
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -keystore $KeystorePath -storetype PKCS12 -alias $Alias `
    -keyalg RSA -keysize 4096 -validity 10000 -storepass $Password -keypass $Password `
    -dname "CN=Aanmeldkiosk, O=Aanmeldkiosk, C=NL"
if ($LASTEXITCODE -ne 0) { throw "keytool mislukt" }

@"
storeFile=$($KeystorePath.Replace('\','/'))
storePassword=$Password
keyAlias=$Alias
keyPassword=$Password
"@ | Set-Content keystore.properties -Encoding ASCII

Write-Host "Klaar: $KeystorePath en keystore.properties aangemaakt (worden niet meegecommit). Maak er nu een veilige back-up van."
