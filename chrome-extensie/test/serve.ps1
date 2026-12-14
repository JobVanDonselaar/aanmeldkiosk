<#
.SYNOPSIS
  Kleine lokale server voor de testsite: http://localhost:8099/site.html
  (?fail=1 geeft een 503). Stoppen met Ctrl+C. Geen echte aanmeldsite gebruiken.
#>
param([int]$Poort = 8099)
$map = $PSScriptRoot
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Poort/")
$l.Start()
Write-Host "Testsite op http://localhost:$Poort/site.html (Ctrl+C stopt)"
try {
  while ($l.IsListening) {
    $c = $l.GetContext()
    $naam = [IO.Path]::GetFileName($c.Request.Url.AbsolutePath); if (-not $naam) { $naam = 'site.html' }
    $pad = Join-Path $map $naam
    if ($c.Request.QueryString['fail'] -eq '1') { $c.Response.StatusCode = 503; $b = [Text.Encoding]::UTF8.GetBytes('Service Unavailable') }
    elseif ((Test-Path $pad -PathType Leaf) -and $naam -match '\.(html|js|css)$') { $b = [IO.File]::ReadAllBytes($pad); $c.Response.ContentType = 'text/html; charset=utf-8' }
    else { $c.Response.StatusCode = 404; $b = [Text.Encoding]::UTF8.GetBytes('niet gevonden') }
    $c.Response.OutputStream.Write($b, 0, $b.Length); $c.Response.Close()
  }
} finally { $l.Stop() }
