<#
.SYNOPSIS
  Stappenmodus: toont per onderdeel de handmatige stappen (waar je klikt, registerwaarden, commando's). Er wordt NOOIT iets aangepast.
.DESCRIPTION
  Voor wie geen beheerder is, UAC weigert, of bewust alleen wil zien wat er moet gebeuren. Start met Aanmeldkiosk-Windows.cmd (zonder beheerdersrechten).
  Bewust los van de installatielogica: dit script leest kiosk-lib.ps1 NIET in, roept geen installatiefunctie aan en schrijft niets naar
  register, accounts of systeembestanden. Het enige dat het kan schrijven is, als de gebruiker erom vraagt, een tekstbestand
  (standaard op het bureaublad van de eigen gebruiker) en de klembord-inhoud bij Kopieer.
  De inhoud komt uit docs\windows-handmatig.md (naast dit script of in ..\docs), zodat de tekst maar op een plek wordt bijgehouden.
.PARAMETER Test  Onzichtbare zelftest: venster buiten beeld, klikt zelf door alle schermen en slaat het overzicht op in %TEMP%; fouten naar %TEMP%\kiosk-stappen-test.log, sluit na maximaal een minuut.
.PARAMETER Schermafbeeldingen  Map: doorloopt alle schermen en bewaart per scherm een PNG (voor documentatie en tests).
#>
[CmdletBinding()]
param([string]$Schermafbeeldingen, [switch]$Test)

$ErrorActionPreference = 'Stop'
$script:LogPad = Join-Path $env:TEMP 'kiosk-stappen-test.log'
function Meld-Fout($e) {
  $t = "$($e.Exception.Message) @regel $($e.InvocationInfo.ScriptLineNumber)"
  if ($Test -or $Schermafbeeldingen) { Add-Content -LiteralPath $script:LogPad -Value ("FOUT: " + $t); return }
  Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show("De stappenmodus stopt door een fout:`r`n$t", 'Aanmeldkiosk')
}
trap { Meld-Fout $_; exit 1 }

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public class KioskDpi2 { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern bool PrintWindow(System.IntPtr h, System.IntPtr dc, uint f); }'
[void][KioskDpi2]::SetProcessDPIAware()
[Windows.Forms.Application]::EnableVisualStyles()
$foto = [bool]$Schermafbeeldingen

# ---- bron: docs\windows-handmatig.md ---------------------------------------------------------------------
$bron = @((Join-Path $PSScriptRoot 'windows-handmatig.md'), (Join-Path $PSScriptRoot '..\docs\windows-handmatig.md')) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $bron) { throw 'windows-handmatig.md niet gevonden (verwacht in ..\docs of naast dit script). Gebruik het volledige pakket.' }
$alle = [IO.File]::ReadAllText($bron, [Text.Encoding]::UTF8) -split "`r?`n"
$secties = [ordered]@{}   # kop -> regels
$huidig = $null
foreach ($r in $alle) {
  if ($r -match '^## (.+)$') { $huidig = $Matches[1].Trim(); $secties[$huidig] = New-Object Collections.Generic.List[string]; continue }
  if ($huidig) { $secties[$huidig].Add($r) }
}
function Zoek-Sectie([string]$begin) { foreach ($k in $secties.Keys) { if ($k -like "$begin*") { return @{ Kop = $k; Regels = $secties[$k] } } }; $null }

# naam, titel, kop-begin in het md-bestand, korte uitleg
$onderdelen = @(
  @{ Naam = 'Accounts';     Titel = 'Accounts Beheer en Kiosk';          Kop = '1.'; Tag = 'aanbevolen' }
  @{ Naam = 'Autologon';    Titel = 'Automatisch aanmelden';             Kop = '2.'; Tag = 'aanbevolen' }
  @{ Naam = 'ChromeBeleid'; Titel = 'Chrome-beleid';                     Kop = '3.'; Tag = 'minimum voor een werkende kiosk' }
  @{ Naam = 'Bewaker';      Titel = 'Chrome automatisch starten en herstarten (bewaker)'; Kop = '4.'; Tag = 'minimum voor een werkende kiosk' }
  @{ Naam = 'Beperkingen';  Titel = 'Beperkingen van het Kiosk-account'; Kop = '5.'; Tag = 'aanbevolen' }
  @{ Naam = 'Energie';      Titel = 'Energie-instellingen';              Kop = '6.'; Tag = 'aanbevolen' }
)

# ---- markdown -> blokken --------------------------------------------------------------------------------------
function Schoon-Tekst([string]$t) {
  $t = $t -replace '\[([^\]]+)\]\([^)]*\)', '$1'
  $t = $t -replace '\*\*', ''
  $t = $t -replace '`', ''
  $t = $t -replace '(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])', '$1'
  $t
}
# Geeft een lijst blokken: @{ Soort = 'kop'|'tekst'|'code'; Tekst = ... }
function Maak-Blokken($regels) {
  $b = New-Object Collections.Generic.List[object]
  $inCode = $false; $code = New-Object Collections.Generic.List[string]; $kopRij = $true
  foreach ($r in $regels) {
    if ($r -match '^\s*```') {
      if ($inCode) { $b.Add(@{ Soort = 'code'; Tekst = ($code -join "`r`n") }); $code.Clear(); $inCode = $false } else { $inCode = $true }
      continue
    }
    if ($inCode) { $code.Add(($r -replace '^   ', '')); continue }
    if ($r -match '^### (.+)$') { $b.Add(@{ Soort = 'kop'; Tekst = (Schoon-Tekst $Matches[1]) }); continue }
    if ($r -match '^\|\s*-+') { continue }                              # tabelscheiding
    if ($r -match '^\|(.+)\|\s*$') {
      $cel = @($Matches[1] -split '\|' | ForEach-Object { Schoon-Tekst $_.Trim() })
      if ($cel.Count -ge 3) { $b.Add(@{ Soort = 'tekst'; Tekst = "  - $($cel[0])  =  $($cel[1])   ($($cel[2]))" }) }
      elseif ($cel.Count -eq 2) { $b.Add(@{ Soort = 'tekst'; Tekst = "  - $($cel[0]): $($cel[1])" }) }
      continue
    }
    if ($r.Trim() -eq '') { $b.Add(@{ Soort = 'tekst'; Tekst = '' }); continue }
    $b.Add(@{ Soort = 'tekst'; Tekst = (Schoon-Tekst $r) })
  }
  $b
}
function Blokken-NaarTekst($blokken, [string]$titel) {
  $o = New-Object Collections.Generic.List[string]
  if ($titel) { $o.Add("## $titel"); $o.Add('') }
  foreach ($x in $blokken) {
    switch ($x.Soort) { 'kop' { $o.Add(''); $o.Add("### $($x.Tekst)") } 'code' { $o.Add(''); foreach ($l in ($x.Tekst -split "`r`n")) { $o.Add("    $l") }; $o.Add('') } default { $o.Add($x.Tekst) } }
  }
  ($o -join "`r`n")
}

# ---- vormgeving ----------------------------------------------------------------------------------------------------------
$kBlauw = [Drawing.Color]::FromArgb(0, 95, 153); $kGrijs = [Drawing.Color]::FromArgb(96, 96, 96); $kLicht = [Drawing.Color]::FromArgb(243, 243, 243)
$fNormaal = New-Object Drawing.Font('Segoe UI', 10); $fVet = New-Object Drawing.Font('Segoe UI Semibold', 10.5)
$fKlein = New-Object Drawing.Font('Segoe UI', 9); $fTitel = New-Object Drawing.Font('Segoe UI Semibold', 16); $fCode = New-Object Drawing.Font('Consolas', 10)
function Nieuw-Label([string]$t, [int]$x, [int]$y, [int]$w, [int]$h, $font = $fNormaal, $kleur = [Drawing.Color]::Black) {
  $l = New-Object Windows.Forms.Label; $l.Text = $t; $l.Location = New-Object Drawing.Point($x, $y); $l.Size = New-Object Drawing.Size($w, $h); $l.Font = $font; $l.ForeColor = $kleur; $l.AutoSize = $false; $l
}
function Nieuw-Knop([string]$t, [int]$b = 130) { $k = New-Object Windows.Forms.Button; $k.Text = $t; $k.Size = New-Object Drawing.Size($b, 40); $k.FlatStyle = 'System'; $k.Margin = New-Object Windows.Forms.Padding(6, 0, 6, 0); $k }

$form = New-Object Windows.Forms.Form
$form.Text = 'Voorbeeldmodus - Aanmeldkiosk (er wordt niets aangepast)'
$form.AutoScaleMode = 'Dpi'; $form.AutoScaleDimensions = New-Object Drawing.SizeF(96, 96); $form.Font = $fNormaal
$form.ClientSize = New-Object Drawing.Size(980, 700); $form.MinimumSize = New-Object Drawing.Size(760, 520)
$form.StartPosition = 'CenterScreen'; $form.BackColor = [Drawing.Color]::White

$pnlKop = New-Object Windows.Forms.Panel; $pnlKop.Dock = 'Top'; $pnlKop.Height = 76
$lblTitel = Nieuw-Label '' 24 10 700 36 $fTitel $kBlauw; $lblSub = Nieuw-Label '' 26 48 800 22 $fKlein $kGrijs
$lblStap = Nieuw-Label '' 760 14 190 22 $fKlein $kGrijs; $lblStap.TextAlign = 'MiddleRight'; $lblStap.Anchor = 'Top,Right'
$pnlKop.Controls.AddRange(@($lblTitel, $lblSub, $lblStap))
$pnlMelding = New-Object Windows.Forms.Panel; $pnlMelding.Dock = 'Top'; $pnlMelding.Height = 38; $pnlMelding.BackColor = [Drawing.Color]::FromArgb(255, 244, 206)
$lblMelding = Nieuw-Label 'Er wordt niets aangepast. Dit zijn suggesties voor wat een systeembeheerder zelf kan uitvoeren.' 24 0 900 38 $fVet ([Drawing.Color]::FromArgb(110, 70, 0))
$lblMelding.TextAlign = 'MiddleLeft'; $lblMelding.Anchor = 'Top,Left,Right'; $pnlMelding.Controls.Add($lblMelding)

$pnlVoet = New-Object Windows.Forms.FlowLayoutPanel; $pnlVoet.Dock = 'Bottom'; $pnlVoet.Height = 64; $pnlVoet.BackColor = $kLicht; $pnlVoet.FlowDirection = 'RightToLeft'; $pnlVoet.Padding = New-Object Windows.Forms.Padding(16, 12, 16, 8)
$btnSluit = Nieuw-Knop 'Sluiten'; $btnVolgende = Nieuw-Knop 'Volgende >'; $btnTerug = Nieuw-Knop '< Vorige'; $btnOpslaan = Nieuw-Knop 'Opslaan als bestand...' 190
$pnlVoet.Controls.AddRange(@($btnSluit, $btnVolgende, $btnTerug, $btnOpslaan))

$pnlKopieer = New-Object Windows.Forms.FlowLayoutPanel; $pnlKopieer.Dock = 'Bottom'; $pnlKopieer.Height = 54; $pnlKopieer.FlowDirection = 'LeftToRight'; $pnlKopieer.WrapContents = $true
$pnlKopieer.Padding = New-Object Windows.Forms.Padding(20, 6, 8, 4); $pnlKopieer.BackColor = [Drawing.Color]::White; $pnlKopieer.AutoScroll = $true

$pnlBody = New-Object Windows.Forms.Panel; $pnlBody.Dock = 'Fill'; $pnlBody.Padding = New-Object Windows.Forms.Padding(24, 12, 24, 4)
$form.Controls.Add($pnlBody); $form.Controls.Add($pnlKopieer); $form.Controls.Add($pnlMelding); $form.Controls.Add($pnlKop); $form.Controls.Add($pnlVoet); $pnlBody.BringToFront()

# welkom
$pgWelkom = New-Object Windows.Forms.Panel; $pgWelkom.Dock = 'Fill'
function Welkom-Blok([string]$kop, [string]$tekst, [int]$y, [int]$h) {
  $k = Nieuw-Label $kop 0 $y 880 24 $fVet $kBlauw; $t = Nieuw-Label $tekst 0 ($y + 26) 880 $h $fNormaal
  $k.Anchor = 'Top,Left,Right'; $t.Anchor = 'Top,Left,Right'; $pgWelkom.Controls.AddRange(@($k, $t))
}
Welkom-Blok 'Dit zijn suggesties' ("Hier zie je wat een systeembeheerder op de tablet kan aanpassen om er een kiosk van te maken. Het zijn voorbeelden en suggesties: " +
  "per onderdeel de stappen (waar je klikt, registerwaarden, commando's) die een beheerder zelf kan uitvoeren.") 0 52
Welkom-Blok 'Er wordt niets gewijzigd' "Deze modus draait zonder beheerdersrechten en past niets aan: geen register, geen accounts, geen bestanden. Alleen als je zelf het overzicht opslaat, komt er een tekstbestand (standaard op je bureaublad)." 96 52
Welkom-Blok 'Wat de extensie zelf al doet' "Herstel in stappen bij storingen, een hartslag die vastgelopen pagina's herkent, het scherm aan houden en andere tabs sluiten. Wat de extensie niet kan, is Chrome starten of Windows vergrendelen: dat regelt de beheerder." 192 52
Welkom-Blok 'En dan?' "Kies straks de onderdelen, loop ze stap voor stap door en sla het overzicht op om aan je systeembeheerder te geven." 288 30
$lblWelkom = Nieuw-Label '' 0 0 1 1
$btnAdmin = New-Object Windows.Forms.Button; $btnAdmin.Text = 'Herstarten met beheerdersrechten...'; $btnAdmin.Size = New-Object Drawing.Size(300, 34); $btnAdmin.FlatStyle = 'System'; $btnAdmin.Font = $fKlein
$btnAdmin.Location = New-Object Drawing.Point(0, 366); $btnAdmin.Anchor = 'Top,Left'
$lblAdminHulp = Nieuw-Label 'Automatisch laten toepassen kan, maar is niet getest op echte tablets en laat je bij voorkeur aan een systeembeheerder.' 310 368 570 40 $fKlein $kGrijs
$lblAdminHulp.Anchor = 'Top,Left,Right'
$pgWelkom.Controls.AddRange(@($btnAdmin, $lblAdminHulp))
$pgWelkom.Add_Resize({
  $b = $pgWelkom.ClientSize.Width
  foreach ($c in $pgWelkom.Controls) { if ($c -is [Windows.Forms.Label]) { $x = if ($c -eq $lblAdminHulp) { $btnAdmin.Right + 12 } else { 0 }; $c.Left = $x; $c.Width = [Math]::Max(100, $b - $x) } }
})

# keuze
$pgKeuze = New-Object Windows.Forms.Panel; $pgKeuze.Dock = 'Fill'
$flow = New-Object Windows.Forms.FlowLayoutPanel; $flow.Dock = 'Fill'; $flow.FlowDirection = 'TopDown'; $flow.WrapContents = $false; $flow.AutoScroll = $true
$lblKeuze = Nieuw-Label 'Vink de onderdelen aan waarvan je de stappen wilt zien.' 0 0 880 28 $fKlein $kGrijs; $lblKeuze.Dock = 'Top'; $lblKeuze.Height = 30
$pgKeuze.Controls.Add($flow); $pgKeuze.Controls.Add($lblKeuze)
$chk = @{}
foreach ($o in $onderdelen) {
  $rij = New-Object Windows.Forms.Panel; $rij.Size = New-Object Drawing.Size(860, 62); $rij.Margin = New-Object Windows.Forms.Padding(0, 0, 0, 4)
  $c = New-Object Windows.Forms.CheckBox; $c.Text = $o.Titel; $c.Font = $fVet; $c.Location = New-Object Drawing.Point(2, 4); $c.Size = New-Object Drawing.Size(840, 28); $c.Checked = $true
  $l = Nieuw-Label $o.Tag 24 32 800 22 $fKlein $kBlauw
  $rij.Controls.AddRange(@($c, $l)); $flow.Controls.Add($rij); $chk[$o.Naam] = $c
}

# stap / overzicht
$pgTekst = New-Object Windows.Forms.Panel; $pgTekst.Dock = 'Fill'
$rtb = New-Object Windows.Forms.RichTextBox; $rtb.Dock = 'Fill'; $rtb.ReadOnly = $true; $rtb.Font = $fNormaal; $rtb.BackColor = [Drawing.Color]::White; $rtb.BorderStyle = 'FixedSingle'; $rtb.DetectUrls = $false; $rtb.BackColor = [Drawing.Color]::White
$pgTekst.Controls.Add($rtb)
$paginaPanelen = @($pgWelkom, $pgKeuze, $pgTekst)
foreach ($p in $paginaPanelen) { $p.Visible = $false; $pnlBody.Controls.Add($p) }

# ---- navigatie -----------------------------------------------------------------------------------------------------------------
$script:Volgorde = @('welkom', 'keuze'); $script:Pos = 0; $script:Blokken = @{}; $script:Volledig = ''

function Bouw-Volgorde {
  $v = New-Object Collections.Generic.List[string]; $v.Add('welkom'); $v.Add('keuze')
  foreach ($o in $onderdelen) { if ($chk[$o.Naam].Checked) { $v.Add($o.Naam) } }
  $v.Add('overzicht'); $script:Volgorde = $v.ToArray()
}
function Haal-Blokken([string]$naam) {
  $o = $onderdelen | Where-Object { $_.Naam -eq $naam }
  $s = Zoek-Sectie $o.Kop
  if (-not $s) { return @{ Titel = $o.Titel; Blokken = @(@{ Soort = 'tekst'; Tekst = 'Deze sectie staat niet in windows-handmatig.md.' }) } }
  @{ Titel = ($s.Kop); Blokken = (Maak-Blokken $s.Regels) }
}
function Vul-Rtb($blokken) {
  $rtb.Clear()
  foreach ($x in $blokken) {
    $rtb.SelectionStart = $rtb.TextLength; $rtb.SelectionLength = 0
    switch ($x.Soort) {
      'kop'  { $rtb.SelectionFont = $fVet; $rtb.SelectionColor = $kBlauw; $rtb.SelectionBackColor = [Drawing.Color]::White; $rtb.AppendText("`r`n" + $x.Tekst + "`r`n") }
      'code' { $rtb.SelectionFont = $fCode; $rtb.SelectionColor = [Drawing.Color]::Black; $rtb.SelectionBackColor = [Drawing.Color]::FromArgb(238, 242, 246); $rtb.AppendText("`r`n" + $x.Tekst + "`r`n") }
      default { $rtb.SelectionFont = $fNormaal; $rtb.SelectionColor = [Drawing.Color]::Black; $rtb.SelectionBackColor = [Drawing.Color]::White; $rtb.AppendText($x.Tekst + "`r`n") }
    }
  }
  $rtb.SelectionStart = 0; $rtb.ScrollToCaret()
}
function Zet-KopieerKnoppen($blokken, [string]$paginaTekst) {
  $pnlKopieer.Controls.Clear()
  $n = 0
  foreach ($x in $blokken) {
    if ($x.Soort -ne 'code') { continue }
    $n++; if ($n -gt 8) { break }
    $eerste = ($x.Tekst -split "`r`n")[0].Trim(); if ($eerste.Length -gt 28) { $eerste = $eerste.Substring(0, 28) + '...' }
    $k = Nieuw-Knop "Kopieer: $eerste" 260; $k.Height = 36; $k.Tag = $x.Tekst; $k.Margin = New-Object Windows.Forms.Padding(0, 0, 8, 4)
    $k.Add_Click({ [Windows.Forms.Clipboard]::SetText([string]$this.Tag); $this.Text = 'Gekopieerd'; }.GetNewClosure())
    $pnlKopieer.Controls.Add($k)
  }
  $a = Nieuw-Knop 'Kopieer deze pagina' 200; $a.Height = 36; $a.Tag = $paginaTekst; $a.Margin = New-Object Windows.Forms.Padding(0, 0, 8, 4)
  $a.Add_Click({ [Windows.Forms.Clipboard]::SetText([string]$this.Tag); $this.Text = 'Gekopieerd' }.GetNewClosure())
  $pnlKopieer.Controls.Add($a)
}

function Maak-Overzicht {
  $o = New-Object Collections.Generic.List[string]
  $o.Add('# Aanmeldkiosk op Windows: stappen om met de hand te doen'); $o.Add('')
  $o.Add('> Opgesteld met de stappenmodus. Er is niets aangepast op deze pc. Bron: windows-handmatig.md.'); $o.Add('')
  foreach ($n in $script:Volgorde) {
    if ($n -in 'welkom', 'keuze', 'overzicht') { continue }
    $h = Haal-Blokken $n; $o.Add((Blokken-NaarTekst $h.Blokken $h.Titel)); $o.Add('')
  }
  $c = Zoek-Sectie 'Controleren'; if ($c) { $o.Add((Blokken-NaarTekst (Maak-Blokken $c.Regels) $c.Kop)) }
  ($o -join "`r`n")
}

function Toon([int]$i) {
  $script:Pos = $i; $naam = $script:Volgorde[$i]
  foreach ($p in $paginaPanelen) { $p.Visible = $false }
  $pnlKopieer.Visible = $false; $btnOpslaan.Visible = $false
  $btnTerug.Visible = ($i -gt 0); $btnVolgende.Visible = $true; $btnVolgende.Text = 'Volgende >'; $btnSluit.Text = 'Sluiten'
  $lblStap.Text = "Stap $($i + 1) van $($script:Volgorde.Count)"
  switch ($naam) {
    'welkom' { $pgWelkom.Visible = $true; $lblTitel.Text = 'Voorbeeldmodus'; $lblSub.Text = 'Suggesties voor wat een systeembeheerder kan aanpassen. Zonder beheerdersrechten: alleen kijken.' }
    'keuze'  { $pgKeuze.Visible = $true; $lblTitel.Text = 'Onderdelen'; $lblSub.Text = 'Kies waarvan je de stappen wilt zien.' }
    'overzicht' {
      $pgTekst.Visible = $true; $lblTitel.Text = 'Overzicht'; $lblSub.Text = 'Alle gekozen stappen op een rij. Sla ze op als bestand om ze aan je systeembeheerder te geven.'
      $script:Volledig = Maak-Overzicht
      Vul-Rtb @(@{ Soort = 'code'; Tekst = $script:Volledig })
      $btnOpslaan.Visible = $true; $btnVolgende.Visible = $false
      $pnlKopieer.Visible = $true; $pnlKopieer.Controls.Clear()
      $a = Nieuw-Knop 'Kopieer alles' 200; $a.Height = 36; $a.Tag = $script:Volledig; $a.Add_Click({ [Windows.Forms.Clipboard]::SetText([string]$this.Tag); $this.Text = 'Gekopieerd' }.GetNewClosure()); $pnlKopieer.Controls.Add($a)
      $b2 = Nieuw-Knop 'Herstarten met beheerdersrechten...' 300; $b2.Height = 36; $b2.Font = $fKlein; $b2.Margin = New-Object Windows.Forms.Padding(24, 0, 0, 4); $b2.Add_Click({ Start-MetBeheer }); $pnlKopieer.Controls.Add($b2)
    }
    default {
      $pgTekst.Visible = $true; $o = $onderdelen | Where-Object { $_.Naam -eq $naam }
      $h = Haal-Blokken $naam
      $lblTitel.Text = $o.Titel; $lblSub.Text = $h.Titel
      Vul-Rtb $h.Blokken; $pnlKopieer.Visible = $true
      Zet-KopieerKnoppen $h.Blokken (Blokken-NaarTekst $h.Blokken $h.Titel)
      if ($i -eq $script:Volgorde.Count - 2) { $btnVolgende.Text = 'Overzicht >' }
    }
  }
}
function Maak-WaarschuwingForm {
  $w = New-Object Windows.Forms.Form
  $w.Text = 'Herstarten met beheerdersrechten'; $w.AutoScaleMode = 'Dpi'; $w.AutoScaleDimensions = New-Object Drawing.SizeF(96, 96); $w.Font = $fNormaal
  $w.ClientSize = New-Object Drawing.Size(640, 330); $w.StartPosition = 'CenterParent'; $w.FormBorderStyle = 'FixedDialog'; $w.MaximizeBox = $false; $w.MinimizeBox = $false; $w.ShowInTaskbar = $false; $w.BackColor = [Drawing.Color]::White
  $w.Controls.Add((Nieuw-Label 'Let op: niet getest' 24 16 590 30 $fTitel ([Drawing.Color]::FromArgb(150, 70, 0))))
  $w.Controls.Add((Nieuw-Label ("Als je doorgaat, start de installatiewizard met beheerdersrechten en kan hij echt dingen op deze tablet wijzigen: accounts, register, Chrome-beleid en energie-instellingen.`r`n`r`n" +
    "Het automatisch toepassen is niet getest op echte tablets. Laat dit bij voorkeur over aan een systeembeheerder.`r`n`r`n" +
    "Windows vraagt daarna om bevestiging. Weiger je die, dan blijft de voorbeeldmodus gewoon open en wordt er niets gewijzigd.") 24 60 590 190 $fNormaal))
  $nee = New-Object Windows.Forms.Button; $nee.Text = 'Annuleren (blijf in voorbeeldmodus)'; $nee.Size = New-Object Drawing.Size(290, 42); $nee.Location = New-Object Drawing.Point(24, 268); $nee.DialogResult = 'Cancel'; $nee.FlatStyle = 'System'
  $ja = New-Object Windows.Forms.Button; $ja.Text = 'Ik begrijp het, doorgaan...'; $ja.Size = New-Object Drawing.Size(270, 42); $ja.Location = New-Object Drawing.Point(344, 268); $ja.DialogResult = 'OK'; $ja.FlatStyle = 'System'
  $w.Controls.AddRange(@($nee, $ja)); $w.CancelButton = $nee; $w.AcceptButton = $nee   # Enter = annuleren (veilig)
  $w
}
# Start de installatiewizard met UAC. Alleen na bevestiging; weigert iemand UAC, dan blijft dit venster open.
function Start-MetBeheer {
  $w = Maak-WaarschuwingForm
  $antwoord = $w.ShowDialog($form); $w.Dispose()
  if ($antwoord -ne 'OK') { return }
  try {
    Start-Process -FilePath 'powershell.exe' -Verb RunAs -ErrorAction Stop -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ('"' + (Join-Path $PSScriptRoot 'kiosk-wizard.ps1') + '"')
    $form.Close()
  } catch {
    [void][Windows.Forms.MessageBox]::Show("Er is geen beheerdersrechten gegeven; er is niets gewijzigd. Je blijft in de voorbeeldmodus.", 'Aanmeldkiosk')
  }
}
$btnAdmin.Add_Click({ try { Start-MetBeheer } catch { Meld-Fout $_ } })
$btnVolgende.Add_Click({ try { if ($script:Pos -eq 1) { if (-not ($onderdelen | Where-Object { $chk[$_.Naam].Checked })) { [void][Windows.Forms.MessageBox]::Show('Kies minstens een onderdeel.', 'Aanmeldkiosk'); return }; Bouw-Volgorde }; Toon ($script:Pos + 1) } catch { Meld-Fout $_ } })
$btnTerug.Add_Click({ try { Toon ($script:Pos - 1) } catch { Meld-Fout $_ } })
$btnSluit.Add_Click({ $form.Close() })
function Sla-Op([string]$pad) { [IO.File]::WriteAllText($pad, $script:Volledig, (New-Object Text.UTF8Encoding $true)) }
$btnOpslaan.Add_Click({
  try {
    $d = New-Object Windows.Forms.SaveFileDialog
    $d.Title = 'Stappen opslaan'; $d.InitialDirectory = [Environment]::GetFolderPath('Desktop'); $d.FileName = 'Aanmeldkiosk-stappen'
    $d.Filter = 'Markdown (*.md)|*.md|Tekst (*.txt)|*.txt'; $d.DefaultExt = 'md'
    if ($d.ShowDialog() -eq 'OK') { Sla-Op $d.FileName; [void][Windows.Forms.MessageBox]::Show("Opgeslagen: $($d.FileName)", 'Aanmeldkiosk') }
  } catch { Meld-Fout $_ }
})
$form.Add_Load({
  $wa = [Windows.Forms.Screen]::FromControl($form).WorkingArea
  if ($form.Height -gt $wa.Height) { $form.Height = $wa.Height }; if ($form.Width -gt $wa.Width) { $form.Width = $wa.Width }
  $form.Left = $wa.Left + [int](($wa.Width - $form.Width) / 2); $form.Top = $wa.Top + [int](($wa.Height - $form.Height) / 2)
})

Toon 0
if ($Test) {
  # Onzichtbare zelftest: buiten beeld, geen dialogen, harde time-out.
  $form.StartPosition = 'Manual'; $form.Location = New-Object Drawing.Point(-32000, -32000); $form.ShowInTaskbar = $false
  $stop = [Diagnostics.Stopwatch]::StartNew(); $fouten = 0; $log = New-Object Collections.Generic.List[string]
  $form.Show(); $form.Location = New-Object Drawing.Point(-32000, -32000); [Windows.Forms.Application]::DoEvents()
  Remove-Item -LiteralPath $script:LogPad -ErrorAction SilentlyContinue
  $paginas = 0
  while ($script:Volgorde[$script:Pos] -ne 'overzicht' -and $stop.Elapsed.TotalSeconds -lt 50) {
    $btnVolgende.PerformClick(); [Windows.Forms.Application]::DoEvents(); $paginas++
    $n = $script:Volgorde[$script:Pos]
    $len = if ($n -in 'welkom', 'keuze') { 1 } else { $rtb.TextLength }
    $log.Add("pagina $($script:Pos + 1) $n : $len tekens, kopieerknoppen $($pnlKopieer.Controls.Count)")
    if ($len -lt 20 -and $n -ne 'keuze') { $fouten++; $log.Add('  LEEG') }
  }
  if ($script:Volgorde[$script:Pos] -ne 'overzicht') { $fouten++; $log.Add('overzicht niet bereikt') }
  else {
    $pad = Join-Path $env:TEMP 'Aanmeldkiosk-stappen-test.md'
    $btnOpslaan.Visible | Out-Null; Sla-Op $pad
    $groot = (Get-Item $pad).Length; $log.Add("opgeslagen: $pad ($groot bytes)"); if ($groot -lt 2000) { $fouten++ }
    Remove-Item $pad -ErrorAction SilentlyContinue
    1..($script:Volgorde.Count - 1) | ForEach-Object { $btnTerug.PerformClick() }   # en weer terug
    $log.Add("terug op pagina $($script:Pos + 1)")
  }
  $w = Maak-WaarschuwingForm; $w.StartPosition = 'Manual'; $w.Location = New-Object Drawing.Point(-32000, -32000); $w.Show(); [Windows.Forms.Application]::DoEvents()
  if ($w.CancelButton -ne $null -and $w.AcceptButton -eq $w.CancelButton) { $log.Add('waarschuwing: Enter = annuleren, ok') } else { $fouten++; $log.Add('waarschuwing: standaardknop fout') }
  $w.Dispose()
  if (-not $btnAdmin.Visible -and $script:Volgorde[0] -eq 'welkom') { $log.Add('knop admin niet zichtbaar op welkom (verwacht pas na Toon 0)') }
  if (Test-Path $script:LogPad) { $fouten++; $log.Add('fouten in log: ' + ((Get-Content $script:LogPad) -join ' | ')) }
  $form.Dispose(); $log | ForEach-Object { Write-Host $_ }
  Write-Host ("zelftest: {0} fout(en), {1:n1}s" -f $fouten, $stop.Elapsed.TotalSeconds); exit ([int]($fouten -gt 0)); }
if ($foto) {
  New-Item -ItemType Directory -Force -Path $Schermafbeeldingen | Out-Null
  $form.Height = 860; $form.StartPosition = 'Manual'; $form.ShowInTaskbar = $false; $form.Show(); $form.Location = New-Object Drawing.Point(-32000, -32000); [Windows.Forms.Application]::DoEvents()
  Bouw-Volgorde
  $namen = @('welkom', 'onderdelen') + @($script:Volgorde | Select-Object -Skip 2 | Where-Object { $_ -ne 'overzicht' } | ForEach-Object { "stap-$($_.ToLower())" }) + @('overzicht')
  for ($i = 0; $i -lt $script:Volgorde.Count; $i++) {
    Toon $i
    $form.Refresh(); [Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 500; [Windows.Forms.Application]::DoEvents()
    $bmp = New-Object Drawing.Bitmap($form.Width, $form.Height)
    $g = [Drawing.Graphics]::FromImage($bmp); $hdc = $g.GetHdc(); [void][KioskDpi2]::PrintWindow($form.Handle, $hdc, 2); $g.ReleaseHdc($hdc); $g.Dispose()   # werkt ook als het venster niet bovenaan ligt
    $pad = Join-Path $Schermafbeeldingen "stappen-$($namen[$i]).png"; $bmp.Save($pad, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose(); Write-Host "opgeslagen: $pad"
  }
  $w = Maak-WaarschuwingForm; $w.StartPosition = 'Manual'; $w.ShowInTaskbar = $false; $w.Show(); $w.Location = New-Object Drawing.Point(-32000, -32000); [Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 400
  $bmp = New-Object Drawing.Bitmap($w.Width, $w.Height); $g = [Drawing.Graphics]::FromImage($bmp); $hdc = $g.GetHdc(); [void][KioskDpi2]::PrintWindow($w.Handle, $hdc, 2); $g.ReleaseHdc($hdc); $g.Dispose()
  $pad = Join-Path $Schermafbeeldingen 'stappen-waarschuwing.png'; $bmp.Save($pad, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose(); Write-Host "opgeslagen: $pad"; $w.Dispose()
  $form.Dispose(); return
}
[void]$form.ShowDialog()
