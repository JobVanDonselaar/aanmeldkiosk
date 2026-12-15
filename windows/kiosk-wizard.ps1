<#
.SYNOPSIS
  Wizard (menu) om de kiosk te installeren of te verwijderen. Start via Aanmeldkiosk-Windows.cmd (knop Herstarten met beheerdersrechten) of Verwijderen.cmd.
.PARAMETER Verwijderen          Verwijder-wizard in plaats van de installatie-wizard.
.PARAMETER Proefdraai           Begin met "alleen tonen" aan (er wordt niets gewijzigd).
.PARAMETER Schermafbeeldingen   Map: doorloopt alle schermen in proefdraai en slaat per scherm een PNG op (voor documentatie en tests).
#>
[CmdletBinding()]
param([switch]$Verwijderen, [switch]$Proefdraai, [string]$Schermafbeeldingen)

$ErrorActionPreference = 'Stop'
trap { Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show("De wizard stopt door een fout:`r`n$($_.Exception.Message)", 'Aanmeldkiosk'); exit 1 }
# Geen beheerder (en geen bewuste proefdraai): stappenmodus. Die leest de installatielogica niet eens in en wijzigt nooit iets.
if (-not $Verwijderen -and -not $Proefdraai -and -not $Schermafbeeldingen) {
  $isBeheerder = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
  if (-not $isBeheerder) { & (Join-Path $PSScriptRoot 'kiosk-stappen.ps1'); return }
}
. (Join-Path $PSScriptRoot 'kiosk-lib.ps1')
$script:Cfg = Nieuw-KioskConfig
$verw = [bool]$Verwijderen
$foto = [bool]$Schermafbeeldingen

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public class KioskDpi { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern bool PrintWindow(System.IntPtr h, System.IntPtr dc, uint f); }'
[void][KioskDpi]::SetProcessDPIAware()
[Windows.Forms.Application]::EnableVisualStyles()

# ---- kleuren en lettertypen (rustig, veel wit) -----------------------------------------------------------
$kBlauw  = [Drawing.Color]::FromArgb(0, 95, 153)
$kGrijs  = [Drawing.Color]::FromArgb(96, 96, 96)
$kLicht  = [Drawing.Color]::FromArgb(243, 243, 243)
$fNormaal = New-Object Drawing.Font('Segoe UI', 10)
$fVet     = New-Object Drawing.Font('Segoe UI Semibold', 10.5)
$fKlein   = New-Object Drawing.Font('Segoe UI', 9)
$fTitel   = New-Object Drawing.Font('Segoe UI Semibold', 16)
$fLog     = New-Object Drawing.Font('Consolas', 9.5)

function Nieuw-Label([string]$t, [int]$x, [int]$y, [int]$w, [int]$h, $font = $fNormaal, $kleur = [Drawing.Color]::Black) {
  $l = New-Object Windows.Forms.Label
  $l.Text = $t; $l.Location = New-Object Drawing.Point($x, $y); $l.Size = New-Object Drawing.Size($w, $h); $l.Font = $font; $l.ForeColor = $kleur; $l.AutoSize = $false
  $l
}

# ---- tekst per modus ---------------------------------------------------------------------------------------
$titelWelkom = if ($verw) { 'Kiosk verwijderen' } else { 'Kiosk installeren' }
$welkomTekst = if ($verw) {
  "Deze wizard haalt de kioskinstellingen van deze tablet weer weg.`r`n`r`n" +
  "Het ruimt alleen op wat de installatie heeft gezet (de installatie houdt dat bij). Chrome, Windows en het account Beheer blijven staan.`r`n`r`n" +
  "Je kiest straks per onderdeel wat er weg moet. Met 'alleen tonen' zie je eerst wat er zou gebeuren, zonder iets te wijzigen."
} else {
  "Aanmeldkiosk maakt van deze Windows-tablet een kiosk: Chrome start schermvullend op de aanmeldsite, de extensie Aanmeldkiosk is geforceerd, de camera staat aan voor die site en het Kiosk-account kan verder niets.`r`n`r`n" +
  "Deze wizard stelt dat in. Je kiest zelf welke onderdelen je wilt; heeft je systeembeheerder een deel al geregeld (bijvoorbeeld met Groepsbeleid of Intune), laat dat onderdeel dan uit. Bij elk onderdeel staat wat de beheerder het anders zelf kan doen.`r`n`r`n" +
  "Je kunt eerst 'alleen tonen' kiezen: dan zie je wat er zou gebeuren, zonder iets te wijzigen."
}
$klaarTekstInstall = "De kiosk is ingesteld. Dit moet je nog met de hand doen:`r`n`r`n" +
  "  1. Draaivergrendeling aan: Instellingen > Systeem > Beeldscherm > Draaivergrendeling.`r`n" +
  "  2. Tabletmodus uit (Instellingen > Systeem > Tablet), actieve uren voor Windows Update instellen.`r`n" +
  "  3. Start de tablet opnieuw op. Kiosk meldt zich daarna vanzelf aan (als automatisch aanmelden aan staat).`r`n`r`n" +
  "Kiosk verlaten als beheerder: Ctrl+Alt+Del > Afmelden, en meld je aan als Beheer. Opnieuw opstarten gaat via Windows (aan/uit-knop in het aanmeldscherm).`r`n" +
  "Terugzetten kan met Verwijderen.cmd."
$klaarTekstVerw = "De gekozen onderdelen zijn verwijderd.`r`n`r`n  - Start de tablet opnieuw op.`r`n  - Chrome en de accounts zijn niet aangeraakt (behalve als je het Kiosk-account koos).`r`n" +
  "  - Het opgeslagen wachtwoord van automatisch aanmelden verdwijnt pas als je Autologon.exe met een leeg wachtwoord draait.`r`n  - Energie-instellingen zijn niet teruggezet.`r`n" +
  "  - De extensie zelf haal je weg in Chrome (of via het beleid van de organisatie)."

# ---- hoofdvenster ----------------------------------------------------------------------------------------------
$form = New-Object Windows.Forms.Form
$form.Text = "$titelWelkom - Aanmeldkiosk"
$form.AutoScaleMode = 'Dpi'; $form.AutoScaleDimensions = New-Object Drawing.SizeF(96, 96)
$form.Font = $fNormaal
$form.ClientSize = New-Object Drawing.Size(980, 700)
$form.MinimumSize = New-Object Drawing.Size(760, 520)
$form.StartPosition = 'CenterScreen'; $form.BackColor = [Drawing.Color]::White
$form.MaximizeBox = $true

$pnlKop = New-Object Windows.Forms.Panel; $pnlKop.Dock = 'Top'; $pnlKop.Height = 76; $pnlKop.BackColor = [Drawing.Color]::White
$lblTitel = Nieuw-Label '' 24 10 700 36 $fTitel $kBlauw
$lblSub   = Nieuw-Label '' 26 48 800 22 $fKlein $kGrijs
$lblStap  = Nieuw-Label '' 760 14 190 22 $fKlein $kGrijs; $lblStap.TextAlign = 'MiddleRight'; $lblStap.Anchor = 'Top,Right'
$pnlKop.Controls.AddRange(@($lblTitel, $lblSub, $lblStap))
$pnlWaarsch = New-Object Windows.Forms.Panel; $pnlWaarsch.Dock = 'Top'; $pnlWaarsch.Height = 34; $pnlWaarsch.BackColor = [Drawing.Color]::FromArgb(255, 244, 206)
$lblWaarsch = Nieuw-Label 'Niet getest op tablets; laat dit bij voorkeur doen door een systeembeheerder.' 24 0 900 34 $fKlein ([Drawing.Color]::FromArgb(110, 70, 0)); $lblWaarsch.TextAlign = 'MiddleLeft'; $lblWaarsch.Anchor = 'Top,Left,Right'
$pnlWaarsch.Controls.Add($lblWaarsch)
$lijn = New-Object Windows.Forms.Panel; $lijn.Dock = 'Top'; $lijn.Height = 1; $lijn.BackColor = [Drawing.Color]::FromArgb(220, 220, 220)

$pnlVoet = New-Object Windows.Forms.FlowLayoutPanel
$pnlVoet.Dock = 'Bottom'; $pnlVoet.Height = 64; $pnlVoet.BackColor = $kLicht; $pnlVoet.FlowDirection = 'RightToLeft'; $pnlVoet.Padding = New-Object Windows.Forms.Padding(16, 12, 16, 8)
function Nieuw-Knop([string]$t) { $b = New-Object Windows.Forms.Button; $b.Text = $t; $b.Size = New-Object Drawing.Size(130, 40); $b.FlatStyle = 'System'; $b.Margin = New-Object Windows.Forms.Padding(6, 0, 6, 0); $b }
$btnAnnuleer = Nieuw-Knop 'Annuleren'
$btnVolgende = Nieuw-Knop 'Volgende >'
$btnTerug    = Nieuw-Knop '< Terug'
$btnHerstart = Nieuw-Knop 'Nu herstarten'; $btnHerstart.Visible = $false; $btnHerstart.Width = 150
$pnlVoet.Controls.AddRange(@($btnAnnuleer, $btnVolgende, $btnTerug, $btnHerstart))

$pnlBody = New-Object Windows.Forms.Panel; $pnlBody.Dock = 'Fill'; $pnlBody.Padding = New-Object Windows.Forms.Padding(24, 16, 24, 8)
$form.Controls.Add($pnlBody); $form.Controls.Add($pnlWaarsch); $form.Controls.Add($lijn); $form.Controls.Add($pnlKop); $form.Controls.Add($pnlVoet)
$pnlBody.BringToFront()

function Nieuwe-Pagina { $p = New-Object Windows.Forms.Panel; $p.Dock = 'Fill'; $p.Visible = $false; $pnlBody.Controls.Add($p); $p }

# ---- pagina 0: welkom -------------------------------------------------------------------------------------------
$pgWelkom = Nieuwe-Pagina
$lblWelkom = Nieuw-Label $welkomTekst 0 8 880 300 $fNormaal
$pgWelkom.Controls.Add($lblWelkom)
$btnStappen = New-Object Windows.Forms.Button; $btnStappen.Text = 'Alleen stappen tonen (niets aanpassen)'; $btnStappen.Size = New-Object Drawing.Size(340, 40); $btnStappen.FlatStyle = 'System'
$btnStappen.Location = New-Object Drawing.Point(0, 330); $btnStappen.Anchor = 'Top,Left'; $btnStappen.Visible = (-not $verw)
$btnStappen.Add_Click({
  # Eigen proces: de stappenmodus leest de installatielogica niet in en wijzigt nooit iets.
  Start-Process powershell.exe -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ('"' + (Join-Path $PSScriptRoot 'kiosk-stappen.ps1') + '"')
  $form.Close()
})
$pgWelkom.Controls.Add($btnStappen)
$pgWelkom.Add_Resize({ $lblWelkom.Width = $pgWelkom.ClientSize.Width })

# ---- pagina 1: onderdelen -----------------------------------------------------------------------------------------
$pgOnd = Nieuwe-Pagina
$lblOndKop = Nieuw-Label '' 0 0 880 24 $fKlein $kGrijs; $lblOndKop.Dock = 'Top'; $lblOndKop.Height = 28
$flow = New-Object Windows.Forms.FlowLayoutPanel; $flow.Dock = 'Fill'; $flow.FlowDirection = 'TopDown'; $flow.WrapContents = $false; $flow.AutoScroll = $true
$pgOnd.Controls.Add($flow); $pgOnd.Controls.Add($lblOndKop)
$chk = @{}; $melding = @{}
$wegTekst = @{
  Accounts = 'Verwijdert het account Kiosk met zijn profiel. Het account Beheer blijft altijd staan. Laat dit uit als je het account zelf beheert.'
  Autologon = 'Zet automatisch aanmelden uit. Het opgeslagen wachtwoord blijft tot je Autologon.exe met een leeg wachtwoord draait.'
  ChromeBeleid = 'Haalt het Chrome-beleid van Aanmeldkiosk weg: de extensie wordt niet meer geforceerd, de beperkingen in Chrome vervallen.'
  Bewaker = 'Stopt en verwijdert de bewaker, de geplande taak en de shell-instelling van Kiosk (Kiosk krijgt weer een gewoon Bureaublad).'
  Beperkingen = 'Haalt de beperkingen van het Kiosk-account weg (sneltoetsen, Taakbeheer, meldingen, schermrandvegen).'
  Energie = 'Energie-instellingen worden niet teruggezet; dat kan in Instellingen > Systeem > Energie en slaapstand.'
}
$rbStreng = New-Object Windows.Forms.RadioButton; $rbNormaal = New-Object Windows.Forms.RadioButton
foreach ($o in $script:KioskOnderdelen) {
  $rij = New-Object Windows.Forms.Panel; $rij.Size = New-Object Drawing.Size(860, 112); $rij.Margin = New-Object Windows.Forms.Padding(0, 0, 0, 6)
  $c = New-Object Windows.Forms.CheckBox; $c.Text = $o.Titel; $c.Font = $fVet; $c.Location = New-Object Drawing.Point(2, 0); $c.Size = New-Object Drawing.Size(560, 28)
  $tag = ''
  if ($verw) { if ($o.Naam -eq 'Accounts') { $tag = 'staat standaard uit' } }
  else { $tag = 'aanbevolen'; if ($o.Vereist) { $tag += "  |  heeft nodig: $($o.Vereist)" } }
  $lt = Nieuw-Label $tag 450 4 400 22 $fKlein $kBlauw; $lt.TextAlign = 'MiddleRight'; $lt.Anchor = 'Top,Right'
  $txt = if ($verw) { $wegTekst[$o.Naam] } else { $o.Wat }
  $ld = Nieuw-Label $txt 24 28 830 40 $fKlein
  $y = 68
  if (-not $verw) { $lz = Nieuw-Label "Zelf regelen: $($o.Zelf)" 24 $y 830 22 $fKlein $kGrijs; $rij.Controls.Add($lz) }
  $lm = Nieuw-Label '' 24 88 830 20 $fKlein ([Drawing.Color]::FromArgb(180, 90, 0)); $rij.Controls.Add($lm)
  $rij.Controls.AddRange(@($c, $lt, $ld))
  if ($o.Naam -eq 'Bewaker' -and -not $verw) {
    $rij.Height = 138
    $lm.Location = New-Object Drawing.Point(24, 114)
    $rbStreng.Text = 'Streng (aanbevolen): de bewaker is de shell, geen Bureaublad'; $rbStreng.Checked = $true; $rbStreng.Location = New-Object Drawing.Point(24, 88); $rbStreng.Size = New-Object Drawing.Size(420, 24); $rbStreng.Font = $fKlein
    $rbNormaal.Text = 'Normaal: Verkenner blijft, bewaker start bij aanmelden'; $rbNormaal.Location = New-Object Drawing.Point(450, 88); $rbNormaal.Size = New-Object Drawing.Size(400, 24); $rbNormaal.Font = $fKlein
    $rij.Controls.AddRange(@($rbStreng, $rbNormaal))
  }
  $flow.Controls.Add($rij)
  $chk[$o.Naam] = $c; $melding[$o.Naam] = $lm
}

# ---- pagina 2: instellingen ------------------------------------------------------------------------------------------------
$pgInst = Nieuwe-Pagina
$tbl = New-Object Windows.Forms.TableLayoutPanel; $tbl.Dock = 'Top'; $tbl.AutoSize = $true; $tbl.ColumnCount = 3
[void]$tbl.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle('Absolute', 230)))
[void]$tbl.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle('Absolute', 330)))
[void]$tbl.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle('Percent', 100)))
$pgInst.Controls.Add($tbl)
$veld = @{}; $velden = @{}
function Voeg-Veld([string]$sleutel, [string]$label, [string]$waarde, [string]$hulp, [bool]$wacht = $false) {
  $l = Nieuw-Label $label 0 0 220 28 $fNormaal; $l.TextAlign = 'MiddleLeft'; $l.Margin = New-Object Windows.Forms.Padding(0, 6, 6, 6)
  $t = New-Object Windows.Forms.TextBox; $t.Text = $waarde; $t.Width = 320; $t.Font = $fNormaal; $t.Margin = New-Object Windows.Forms.Padding(0, 6, 6, 6)
  if ($wacht) { $t.UseSystemPasswordChar = $true }
  $h = Nieuw-Label $hulp 0 0 400 36 $fKlein $kGrijs; $h.Margin = New-Object Windows.Forms.Padding(0, 6, 0, 6); $h.AutoSize = $true; $h.MaximumSize = New-Object Drawing.Size(360, 0)
  $r = $tbl.RowCount; $tbl.RowCount = $r + 1
  [void]$tbl.RowStyles.Add((New-Object Windows.Forms.RowStyle('AutoSize')))
  $tbl.Controls.Add($l, 0, $r); $tbl.Controls.Add($t, 1, $r); $tbl.Controls.Add($h, 2, $r)
  $veld[$sleutel] = $t; $velden[$sleutel] = @($l, $t, $h)
}
if ($verw) {
  Voeg-Veld 'KioskUser' 'Naam van het Kiosk-account' 'Kiosk' 'Het account waarvan de instellingen worden weggehaald.'
} else {
  Voeg-Veld 'StartUrl'  'Startadres (aanmeldfunctie)' $script:Cfg.StartUrl 'Moet met https:// beginnen. De extensie werkt alleen op het adres van de aanmeldfunctie.'
  Voeg-Veld 'AdminUser' 'Naam van het beheeraccount' 'Beheer' 'Administrator voor onderhoud. Wordt alleen aangemaakt als het nog niet bestaat.'
  Voeg-Veld 'AdminPw'   'Wachtwoord Beheer' '' 'Verplicht als het account Beheer nog niet bestaat. Schrijf het op.' $true
  Voeg-Veld 'AdminPw2'  'Wachtwoord Beheer (nogmaals)' '' '' $true
  Voeg-Veld 'KioskUser' 'Naam van het Kiosk-account' 'Kiosk' 'Standaardgebruiker waaronder de kiosk draait.'
  Voeg-Veld 'KioskPw'   'Wachtwoord Kiosk' '' 'Leeg laten: er wordt een willekeurig wachtwoord gemaakt (niet getoond; automatisch aanmelden onthoudt het). Bestaat het account al en kies je automatisch aanmelden, vul dan het huidige wachtwoord in.' $true
  Voeg-Veld 'Autologon' 'Pad naar Autologon.exe' '' 'Voor automatisch aanmelden. Download Autologon zelf van Sysinternals (Microsoft) en geef hier het pad op.'
}
$btnBladeren = New-Object Windows.Forms.Button; $btnBladeren.Text = 'Bladeren...'; $btnBladeren.Size = New-Object Drawing.Size(110, 32); $btnBladeren.FlatStyle = 'System'
if (-not $verw) {
  $r = $tbl.RowCount; $tbl.RowCount = $r + 1; [void]$tbl.RowStyles.Add((New-Object Windows.Forms.RowStyle('AutoSize')))
  $btnBladeren.Margin = New-Object Windows.Forms.Padding(0, 0, 0, 6)
  $tbl.Controls.Add($btnBladeren, 1, $r); $velden['Autologon'] += $btnBladeren
  $btnBladeren.Add_Click({
    $d = New-Object Windows.Forms.OpenFileDialog; $d.Filter = 'Autologon|Autologon*.exe|Programma|*.exe'; $d.Title = 'Kies Autologon.exe'
    if ($d.ShowDialog() -eq 'OK') { $veld['Autologon'].Text = $d.FileName }
  })
}
$lblInstFout = Nieuw-Label '' 0 0 880 60 $fNormaal ([Drawing.Color]::FromArgb(180, 30, 30)); $lblInstFout.Dock = 'Bottom'
$pgInst.Controls.Add($lblInstFout)

# ---- pagina 3: samenvatting -----------------------------------------------------------------------------------------------------
$pgSam = Nieuwe-Pagina
$tbSam = New-Object Windows.Forms.TextBox; $tbSam.Multiline = $true; $tbSam.ReadOnly = $true; $tbSam.ScrollBars = 'Vertical'; $tbSam.Dock = 'Fill'
$tbSam.Font = $fNormaal; $tbSam.BackColor = [Drawing.Color]::White; $tbSam.BorderStyle = 'FixedSingle'
$chkProef = New-Object Windows.Forms.CheckBox; $chkProef.Text = 'Alleen tonen (proefdraai): er wordt niets gewijzigd'; $chkProef.Font = $fVet; $chkProef.Dock = 'Bottom'; $chkProef.Height = 40
$lblProef = Nieuw-Label '' 0 0 880 24 $fKlein ([Drawing.Color]::FromArgb(180, 90, 0)); $lblProef.Dock = 'Bottom'; $lblProef.Height = 26
$pgSam.Controls.Add($tbSam); $pgSam.Controls.Add($lblProef); $pgSam.Controls.Add($chkProef)

# ---- pagina 4: voortgang ---------------------------------------------------------------------------------------------------------------
$pgVoor = Nieuwe-Pagina
$lblVoor = Nieuw-Label 'Bezig...' 0 0 880 26 $fVet; $lblVoor.Dock = 'Top'; $lblVoor.Height = 30
$bar = New-Object Windows.Forms.ProgressBar; $bar.Dock = 'Top'; $bar.Height = 18; $bar.Minimum = 0; $bar.Maximum = 100
$rtb = New-Object Windows.Forms.RichTextBox; $rtb.Dock = 'Fill'; $rtb.ReadOnly = $true; $rtb.Font = $fLog; $rtb.BackColor = [Drawing.Color]::FromArgb(250, 250, 250); $rtb.BorderStyle = 'FixedSingle'; $rtb.WordWrap = $false
$pgVoor.Controls.Add($rtb); $pgVoor.Controls.Add($bar); $pgVoor.Controls.Add($lblVoor)

# ---- pagina 5: klaar -----------------------------------------------------------------------------------------------------------------------------
$pgKlaar = Nieuwe-Pagina
$lblKlaarKop = Nieuw-Label '' 0 4 880 30 $fVet; $lblKlaarKop.Dock = 'Top'; $lblKlaarKop.Height = 34
$lblKlaar = Nieuw-Label '' 0 40 880 400 $fNormaal; $lblKlaar.Dock = 'Fill'
$pgKlaar.Controls.Add($lblKlaar); $pgKlaar.Controls.Add($lblKlaarKop)

$paginas = @($pgWelkom, $pgOnd, $pgInst, $pgSam, $pgVoor, $pgKlaar)
$koppen = @(
  @($titelWelkom, 'Welkom'),
  @('Onderdelen', $(if ($verw) { 'Kies wat je wilt verwijderen.' } else { 'Kies wat je wilt installeren. Wat je laat staan, regelt je systeembeheerder zelf (zie docs/windows-handmatig.md).' })),
  @('Instellingen', 'Accounts en automatisch aanmelden.'),
  @('Samenvatting', 'Controleer wat er gaat gebeuren.'),
  @('Voortgang', 'Een moment geduld.'),
  @('Klaar', '')
)
$script:Pag = 0; $script:Bezig = $false; $script:Klaar = $false

# ---- logica ----------------------------------------------------------------------------------------------------------------------------------------------
function Gekozen { @($script:KioskNamen | Where-Object { $chk[$_].Checked }) }

function Werk-Afhankelijkheden {
  $bew = $chk['Bewaker'].Checked
  $rbStreng.Enabled = $bew -and -not $verw; $rbNormaal.Enabled = $bew -and -not $verw
  if ($verw) { return }
  $kioskNaam = if ($veld['KioskUser']) { $veld['KioskUser'].Text } else { 'Kiosk' }
  $kioskBestaat = Test-Account $kioskNaam
  foreach ($n in 'Autologon', 'Bewaker', 'Beperkingen') {
    $m = ''
    if ($chk[$n].Checked -and -not $chk['Accounts'].Checked -and -not $kioskBestaat) { $m = "Let op: het account $kioskNaam bestaat niet. Vink ook 'Accounts' aan, of maak het zelf aan." }
    $melding[$n].Text = $m
  }
  if ($chk['Beperkingen'].Checked -and -not $chk['Bewaker'].Checked -and -not $melding['Beperkingen'].Text) {
    $melding['Beperkingen'].Text = 'Zonder bewaker start Chrome niet vanzelf in kioskstand; dat regel je dan zelf (Taakplanner).'
  }
}
foreach ($n in $script:KioskNamen) { $chk[$n].Add_CheckedChanged({ Werk-Afhankelijkheden }) }

function Lees-Cfg {
  $c = Nieuw-KioskConfig
  $c.DryRun = $chkProef.Checked
  $c.KioskUser = $veld['KioskUser'].Text.Trim()
  if (-not $verw) {
    $c.StartUrl = $veld['StartUrl'].Text.Trim(); $c.AdminUser = $veld['AdminUser'].Text.Trim()
    $c.Mode = if ($rbNormaal.Checked) { 'normaal' } else { 'streng' }
    if ($veld['AdminPw'].Text) { $c.AdminPassword = ConvertTo-SecureString $veld['AdminPw'].Text -AsPlainText -Force }
    if ($veld['KioskPw'].Text) { $c.KioskPassword = ConvertTo-SecureString $veld['KioskPw'].Text -AsPlainText -Force }
    if ($veld['Autologon'].Text.Trim()) { $c.AutologonPath = $veld['Autologon'].Text.Trim().Trim('"') }
    $c.Stil = $true   # de wizard stelt zelf de vragen; het script mag geen Read-Host doen
  } else { $c.Stil = $true }
  $c
}

function Controleer-Instellingen {
  # Geeft een lijst met problemen (leeg = goed). Wordt ook gebruikt voor de samenvatting.
  $script:Cfg = Lees-Cfg
  $keuze = @(Gekozen)
  $p = New-Object Collections.Generic.List[string]
  if (-not $keuze.Count) { $p.Add('Kies minstens een onderdeel.') }
  if (-not $verw) {
    if ($keuze -contains 'Accounts') {
      if (-not (Test-Account $script:Cfg.AdminUser)) {
        if (-not $veld['AdminPw'].Text) { $p.Add("Kies een wachtwoord voor het nieuwe account $($script:Cfg.AdminUser).") }
        elseif ($veld['AdminPw'].Text -ne $veld['AdminPw2'].Text) { $p.Add('De twee wachtwoorden voor Beheer zijn niet gelijk.') }
      }
    }
  }
  foreach ($x in @(Controleer-Keuze $keuze $verw)) { $p.Add($x) }
  $p.ToArray()
}

function Bouw-Samenvatting {
  $c = $script:Cfg; $keuze = @(Gekozen)
  $r = New-Object Collections.Generic.List[string]
  if ($verw) { $r.Add('Dit wordt verwijderd:') } else { $r.Add('Dit wordt ingesteld:') }
  $r.Add('')
  foreach ($o in $script:KioskOnderdelen) {
    if ($keuze -notcontains $o.Naam) { continue }
    $extra = ''
    switch ($o.Naam) {
      'Accounts'     { if ($verw) { $extra = "account $($c.KioskUser) met profiel" } else { $extra = "$($c.AdminUser) (beheerder) en $($c.KioskUser) (standaardgebruiker), voor zover nog niet aanwezig" } }
      'Autologon'    { if (-not $verw) { $extra = "voor $($c.KioskUser), met $($c.AutologonPath)" } }
      'ChromeBeleid' { if (-not $verw) { $extra = "extensie $($c.ExtensionId), camera voor $(([uri]$c.StartUrl).GetLeftPart([UriPartial]::Authority))" } }
      'Bewaker'      { if (-not $verw) { $extra = "stand $($c.Mode), start $($c.StartUrl)" } }
    }
    $r.Add("  [x] $($o.Titel)$(if ($extra) { ' - ' + $extra })")
  }
  $r.Add('')
  if (-not $verw) {
    $niet = @($script:KioskOnderdelen | Where-Object { $keuze -notcontains $_.Naam } | ForEach-Object { $_.Titel })
    if ($niet.Count) { $r.Add('Niet gekozen (regelt de beheerder zelf): ' + ($niet -join ', ')); $r.Add('') }
  }
  $r.Add('Er wordt een administratie bijgehouden in het register (HKLM\SOFTWARE\Aanmeldkiosk\Geinstalleerd), zodat Verwijderen precies dit opruimt.')
  ($r -join "`r`n")
}

function Toon-Pagina([int]$n) {
  $script:Pag = $n
  for ($i = 0; $i -lt $paginas.Count; $i++) { $paginas[$i].Visible = ($i -eq $n) }
  $lblTitel.Text = $koppen[$n][0]; $lblSub.Text = $koppen[$n][1]
  $lblStap.Text = "Stap $($n + 1) van $($paginas.Count)"
  $btnTerug.Enabled = ($n -gt 0 -and $n -lt 4)
  $btnVolgende.Enabled = $true; $btnAnnuleer.Enabled = $true; $btnHerstart.Visible = $false
  $btnVolgende.Text = 'Volgende >'; $btnAnnuleer.Text = 'Annuleren'
  switch ($n) {
    0 { $btnVolgende.Text = 'Volgende >' }
    1 { $lblOndKop.Text = $(if ($verw) { 'Vink aan wat je wilt verwijderen.' } else { 'Vink aan wat je wilt installeren. Bij elk onderdeel staat wat de beheerder het anders zelf kan regelen.' }); Werk-Afhankelijkheden }
    2 {
      if (-not $verw) {
        $on = $chk['Accounts'].Checked
        foreach ($k in 'AdminUser', 'AdminPw', 'AdminPw2') { foreach ($e in $velden[$k]) { $e.Enabled = $on } }
        foreach ($k in 'KioskUser') { foreach ($e in $velden[$k]) { $e.Enabled = ($chk['Accounts'].Checked -or $chk['Autologon'].Checked -or $chk['Bewaker'].Checked -or $chk['Beperkingen'].Checked) } }
        foreach ($e in $velden['KioskPw']) { $e.Enabled = ($chk['Accounts'].Checked -or $chk['Autologon'].Checked) }
        foreach ($e in $velden['Autologon']) { $e.Enabled = $chk['Autologon'].Checked }
        foreach ($e in $velden['StartUrl']) { $e.Enabled = ($chk['ChromeBeleid'].Checked -or $chk['Bewaker'].Checked) }
      }
      $lblInstFout.Text = ''
    }
    3 {
      $btnVolgende.Text = $(if ($verw) { 'Verwijderen' } else { 'Installeren' })
      $beheer = Test-Beheerder
      if (-not $beheer -and -not $foto) { $chkProef.Checked = $true; $lblProef.Text = 'Niet als beheerder gestart: alleen tonen is mogelijk. Start Aanmeldkiosk-Windows.cmd en kies Herstarten met beheerdersrechten.' }
      else { $lblProef.Text = '' }
      $script:Cfg = Lees-Cfg
      $tbSam.Text = Bouw-Samenvatting
    }
    4 { $btnTerug.Enabled = $false; $btnVolgende.Enabled = $false; $btnAnnuleer.Enabled = $false }
    5 { $btnVolgende.Text = 'Sluiten'; $btnAnnuleer.Visible = $false; $btnTerug.Visible = $false }
  }
  if ($n -ne 5) { $btnAnnuleer.Visible = $true }
  $btnTerug.Visible = ($n -ge 1 -and $n -le 3)
}

$script:Sink = {
  param($tekst, $soort)
  $kleur = switch ($soort) { 'kop' { $kBlauw } 'dry' { [Drawing.Color]::FromArgb(150, 100, 0) } 'warn' { [Drawing.Color]::FromArgb(180, 90, 0) } 'ok' { [Drawing.Color]::FromArgb(0, 120, 50) } 'fout' { [Drawing.Color]::FromArgb(190, 30, 30) } default { [Drawing.Color]::Black } }
  if ($soort -eq 'warn') { $tekst = "Waarschuwing: $tekst" }
  $rtb.SelectionStart = $rtb.TextLength; $rtb.SelectionLength = 0; $rtb.SelectionColor = $kleur
  $rtb.AppendText($tekst + "`r`n"); $rtb.ScrollToCaret()
  [Windows.Forms.Application]::DoEvents()
}
$script:KioskLog = $script:Sink
$script:KioskVoortgang = { param($nr, $totaal, $naam) $bar.Value = [int](100 * ($nr - 1) / $totaal); $lblVoor.Text = "($nr/$totaal) $naam"; [Windows.Forms.Application]::DoEvents() }

function Voer-Uit {
  $script:Bezig = $true
  $rtb.Clear(); $bar.Value = 0
  $keuze = @(Gekozen)
  $actie = if ($verw) { 'Verwijder' } else { 'Installeer' }
  # Kiosk-account met profiel weg: alleen als 'Accounts' is gekozen (de keuze is dan expliciet).
  if ($script:Cfg.DryRun) { Schrijf 'PROEFDRAAI: er wordt niets gewijzigd.' 'dry' }
  $fouten = 0
  try { $fouten = Invoke-Onderdelen $keuze $actie }
  catch { $fouten++; Schrijf "FOUT: $($_.Exception.Message)" 'fout' }
  $bar.Value = 100
  $script:Bezig = $false; $script:Fouten = $fouten
  $lblKlaarKop.Text = if ($fouten) { "Klaar met $fouten fout(en)" } elseif ($script:Cfg.DryRun) { 'Proefdraai klaar: er is niets gewijzigd' } else { 'Klaar' }
  $lblKlaarKop.ForeColor = if ($fouten) { [Drawing.Color]::FromArgb(190, 30, 30) } else { [Drawing.Color]::FromArgb(0, 120, 50) }
  $lblKlaar.Text = if ($fouten) { "Er ging iets mis; zie het log op de vorige pagina en probeer het opnieuw (of volg docs/windows-handmatig.md voor dat onderdeel).`r`n`r`n" + $(if ($verw) { $klaarTekstVerw } else { $klaarTekstInstall }) }
    elseif ($script:Cfg.DryRun) { "Dit was een proefdraai. Start de wizard opnieuw en haal het vinkje 'alleen tonen' weg om echt te werken.`r`n`r`nNa een echte uitvoering geldt:`r`n`r`n" + $(if ($verw) { $klaarTekstVerw } else { ($klaarTekstInstall -replace '^De kiosk is ingesteld\. Dit moet je nog met de hand doen:\r\n\r\n', '') }) }
    else { $(if ($verw) { $klaarTekstVerw } else { $klaarTekstInstall }) }
  Toon-Pagina 5
  $btnHerstart.Visible = (-not $script:Cfg.DryRun)
}

$btnVolgende.Add_Click({
  switch ($script:Pag) {
    0 { Toon-Pagina 1 }
    1 { if (-not @(Gekozen).Count) { [void][Windows.Forms.MessageBox]::Show('Kies minstens een onderdeel.', 'Aanmeldkiosk'); return }; Toon-Pagina 2 }
    2 {
      $p = @(Controleer-Instellingen)
      if ($p.Count) { $lblInstFout.Text = ($p -join "`r`n"); return }
      Toon-Pagina 3
    }
    3 { $script:Cfg = Lees-Cfg
        $p = @(Controleer-Instellingen); $script:Cfg.DryRun = $chkProef.Checked
        if ($p.Count) { [void][Windows.Forms.MessageBox]::Show(($p -join "`r`n"), 'Aanmeldkiosk'); return }
        Toon-Pagina 4; $form.Refresh(); Voer-Uit }
    5 { $form.Close() }
  }
})
$btnTerug.Add_Click({ if ($script:Pag -gt 0 -and $script:Pag -lt 4) { Toon-Pagina ($script:Pag - 1) } })
$btnAnnuleer.Add_Click({ $form.Close() })
$btnHerstart.Add_Click({
  if ([Windows.Forms.MessageBox]::Show('De tablet nu opnieuw opstarten?', 'Aanmeldkiosk', 'YesNo', 'Question') -eq 'Yes') { & shutdown.exe /r /t 10 /c 'Aanmeldkiosk: opnieuw opstarten' }
})
$form.Add_FormClosing({ if ($script:Bezig) { $_.Cancel = $true } })
$form.Add_Load({
  # Niet groter dan het scherm (kleine tablets met hoge schaal).
  $wa = [Windows.Forms.Screen]::FromControl($form).WorkingArea
  if ($form.Height -gt $wa.Height) { $form.Height = $wa.Height }
  if ($form.Width -gt $wa.Width) { $form.Width = $wa.Width }
  $form.Left = $wa.Left + [int](($wa.Width - $form.Width) / 2); $form.Top = $wa.Top + [int](($wa.Height - $form.Height) / 2)
})

# ---- beginwaarden ---------------------------------------------------------------------------------------------------------------------------------------------
$beheerNu = Test-Beheerder
$gei = @(Get-Geinstalleerd)
foreach ($o in $script:KioskOnderdelen) {
  if ($verw) { $chk[$o.Naam].Checked = (($gei.Count -eq 0 -and $o.Naam -ne 'Accounts') -or ($gei -contains $o.Naam -and $o.Naam -ne 'Accounts')) }
  else { $chk[$o.Naam].Checked = $true }
}
if ($verw) { if ($gei.Count) { $lblOndKop.Text = '' } }
$chkProef.Checked = [bool]$Proefdraai -or $foto
if ($foto) { $chkProef.Checked = $true }
Toon-Pagina 0

if ($foto) {
  # Test- en documentatiemodus: alle schermen in proefdraai doorlopen en als PNG opslaan.
  New-Item -ItemType Directory -Force -Path $Schermafbeeldingen | Out-Null
  $form.Height = 860; $form.StartPosition = 'Manual'; $form.ShowInTaskbar = $false
  $form.Show(); $form.Location = New-Object Drawing.Point(-32000, -32000); [Windows.Forms.Application]::DoEvents()
  if (-not $verw) {
    $veld['AdminPw'].Text = 'voorbeeld'; $veld['AdminPw2'].Text = 'voorbeeld'; $veld['Autologon'].Text = 'C:\tools\Autologon.exe'
  }
  $prefix = if ($verw) { 'verwijder' } else { 'installeer' }
  $namen = 'welkom', 'onderdelen', 'instellingen', 'samenvatting', 'voortgang', 'klaar'
  function Maak-Foto([string]$naam) {
    $form.Refresh(); [Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 300; [Windows.Forms.Application]::DoEvents()
    $bmp = New-Object Drawing.Bitmap($form.Width, $form.Height)   # PrintWindow: ook buiten beeld en met het logvak
    $g = [Drawing.Graphics]::FromImage($bmp); $hdc = $g.GetHdc(); [void][KioskDpi]::PrintWindow($form.Handle, $hdc, 2); $g.ReleaseHdc($hdc); $g.Dispose()
    $pad = Join-Path $Schermafbeeldingen "wizard-$prefix-$naam.png"; $bmp.Save($pad, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose(); Write-Host "opgeslagen: $pad"
  }
  foreach ($i in 0..3) { Toon-Pagina $i; if ($i -eq 2) { $lblInstFout.Text = '' }; Maak-Foto $namen[$i] }
  $script:Cfg = Lees-Cfg; $script:Cfg.DryRun = $true
  Toon-Pagina 4; Voer-Uit
  Toon-Pagina 4; $lblVoor.Text = 'Klaar'; Maak-Foto 'voortgang'
  Toon-Pagina 5; Maak-Foto 'klaar'
  $form.Dispose(); return
}
[void]$form.ShowDialog()
