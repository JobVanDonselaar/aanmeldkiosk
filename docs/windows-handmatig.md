# Windows-kiosk met de hand instellen (zonder script)

> **Testversie: nog niet ondersteund door de standaard helpdesk.** Vragen of hulp? Neem contact op met
> **Job van Donselaar**, niet met de helpdesk.

Voor systeembeheerders die **geen PowerShell-script mogen draaien**, of die een deel van de kiosk al zelf
regelen (Groepsbeleid, Intune, een vaste Windows-image). Hier staat per onderdeel wat de wizard
(`windows\Aanmeldkiosk-Windows.cmd`, knop *Herstarten met beheerdersrechten*) of `installeer-kiosk.ps1` doet, zodat je het ook met de hand of via je eigen beheer
kunt instellen. De gewone route staat in [chrome-extensie.md](chrome-extensie.md).

> **Stap voor stap, zonder beheerdersrechten:** `windows\Aanmeldkiosk-Windows.cmd` start de voorbeeldmodus. Die toont deze
> stappen per onderdeel als suggesties, met knoppen om commando's te kopieren, en laat je ze opslaan als bestand. Het past niets aan en vraagt
> geen UAC. Het leest de secties 1 tot 6 en *Controleren* uit dit bestand; houd die kopjes (`## 1. ...`) dus in deze vorm.

Alle voorbeelden gaan uit van het standaardadres `https://aanmeldfunctie.exquise.nl/`, de extensie
`jaifgeppkfmefpojffmgnkamobaebkbj` en een account **Kiosk** (standaardgebruiker) naast **Beheer** (administrator).

## Wat is het minimum?

| Onderdeel | Nodig? | Waarom |
|---|---|---|
| [Chrome-beleid](#3-chrome-beleid): extensie geforceerd + camera voor de aanmeldsite | **ja** | zonder dit is de extensie er niet en werkt de camera niet |
| [Chrome automatisch in `--kiosk` starten en herstarten](#4-chrome-automatisch-starten-en-herstarten) | **ja** | de extensie kan Chrome zelf niet starten; stopt Chrome, dan is de kiosk weg |
| [Accounts](#1-accounts) | aanbevolen | een aparte standaardgebruiker maakt vergrendelen mogelijk |
| [Automatisch aanmelden](#2-automatisch-aanmelden) | aanbevolen | na een herstart komt de kiosk vanzelf terug |
| [Beperkingen van het Kiosk-account](#5-beperkingen-van-het-kiosk-account) | aanbevolen | zonder dit kan een patient met sneltoetsen het systeem in |
| [Energie-instellingen](#6-energie-instellingen) | aanbevolen | scherm en tablet blijven aan |

Zonder de aanbevolen onderdelen werkt de extensie nog steeds; de kiosk is dan alleen minder goed afgesloten.

## Wat de extensie zelf al doet

Daar hoef je niets voor in te stellen:

- **Herstel in stappen:** bij een storing laadt de pagina opnieuw, daarna worden de sitegegevens gewist, en bij
  langdurige storing komt een storingsscherm.
- **Hartslag** (elke 30 s): de extensie ziet vastgelopen pagina's en herlaadt ze.
- **Scherm aan houden:** de extensie voorkomt dat het scherm uitgaat of de tablet in slaap valt zolang hij draait
  (daarnaast zijn de [energie-instellingen](#6-energie-instellingen) verstandig).
- Andere tabs en vensters sluiten, PIN-beveiligd beheermenu, *Chrome herstarten* (sluit alle vensters).

Wat een extensie **niet** kan: Chrome starten of herstarten, Windows vergrendelen. Daarom is stap 4 het minimum.

## 1. Accounts

Instellingen > Accounts > Gezin en andere gebruikers > *Iemand anders aan deze pc toevoegen* (kies *Ik heb de
aanmeldgegevens van deze persoon niet* en dan *Een gebruiker zonder Microsoft-account toevoegen*). Of in een
opdrachtprompt als administrator:

```cmd
net user Beheer "<wachtwoord>" /add
net localgroup Administrators Beheer /add
net user Kiosk "<ander wachtwoord>" /add /passwordchg:no
net localgroup Users Kiosk /add
wmic useraccount where "name='Kiosk' or name='Beheer'" set PasswordExpires=false
```

`Kiosk` blijft een gewone gebruiker (niet in `Administrators`).

## 2. Automatisch aanmelden

**Aanbevolen: Autologon** (gratis, Microsoft Sysinternals). Draai als Beheer:

```cmd
Autologon.exe Kiosk %COMPUTERNAME% "<wachtwoord van Kiosk>" /accepteula
```

Het wachtwoord staat dan versleuteld (LSA-geheim), niet leesbaar in het register. Stel **geen** `ForceAutoLogon` in:
na *Afmelden* (Ctrl+Alt+Del) moet het aanmeldscherm komen, zodat de beheerder zich als Beheer kan aanmelden.

**Alternatief: `netplwiz`.** Start `netplwiz`, haal het vinkje weg bij *Gebruikers moeten een gebruikersnaam en
wachtwoord invoeren*, kies Kiosk en vul het wachtwoord in. Nadeel: Windows bewaart het wachtwoord dan als gewone tekst in
`HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\DefaultPassword`. Ontbreekt het vinkje (Windows Hello
afdwingen), zet dan `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\PasswordLess\Device` `DevicePasswordLessBuildVersion` (DWORD) op `0`.

## 3. Chrome-beleid

Dit zet Chrome vast. Kies **een** van de volgende manieren.

### a. Registerbestand

Importeer [`windows\chrome-beleid.reg`](../windows/chrome-beleid.reg) als administrator (dubbelklikken, of
`reg import chrome-beleid.reg`), start Chrome opnieuw en controleer `chrome://policy`. Terugzetten:
`chrome-beleid-verwijderen.reg`. Het bestand zet precies dit (sleutel `HKLM\SOFTWARE\Policies\Google\Chrome`):

| Beleid | Waarde | Doel |
|---|---|---|
| `ExtensionInstallForcelist` (lijst) | `1` = `jaifgeppkfmefpojffmgnkamobaebkbj;https://clients2.google.com/service/update2/crx` | extensie vanzelf installeren, niet te verwijderen |
| `ExtensionInstallBlocklist` (lijst) | `1` = `*` | geen andere extensies |
| `ExtensionInstallAllowlist` (lijst) | `1` = `jaifgeppkfmefpojffmgnkamobaebkbj` | alleen deze extensie |
| `VideoCaptureAllowedUrls` (lijst) | `1` = `https://aanmeldfunctie.exquise.nl` | camera zonder vraag, alleen voor deze site (nodig voor de QR-camera) |
| `AudioCaptureAllowedUrls` (lijst) | `1` = `https://aanmeldfunctie.exquise.nl` | voorkomt een microfoonvraag |
| `IncognitoModeAvailability` | `1` | geen incognito |
| `BrowserGuestModeEnabled`, `BrowserAddPersonEnabled` | `0` | geen gastprofiel, geen profielen toevoegen |
| `AllowFileSelectionDialogs` | `0` | geen bestandskiezer |
| `DownloadRestrictions` | `3` | geen downloads |
| `DeveloperToolsAvailability` | `2` | geen ontwikkelaarstools |
| `PrintingEnabled` | `0` | geen afdrukken |
| `PasswordManagerEnabled`, `AutofillAddressEnabled`, `AutofillCreditCardEnabled`, `TranslateEnabled` | `0` | geen opslaan/aanbieden |
| `BackgroundModeEnabled`, `BrowserSignin`, `SyncDisabled` (=`1`), `MetricsReportingEnabled` | `0` / `1` | geen achtergrondproces, aanmelden of synchroniseren |
| `DefaultBrowserSettingEnabled`, `PromotionalTabsEnabled`, `ShowHomeButton` | `0` | minder afleiding |
| `HideWebStoreIcon` | `1` | |

Het minimum is de forcelist plus `VideoCaptureAllowedUrls`; de rest is aanscherping.

### b. Groepsbeleid (ADMX)

Haal de Chrome-beleidssjablonen op bij Google (*Chrome Enterprise*), kopieer `chrome.admx` en de taalmap naar
`C:\Windows\PolicyDefinitions` (of de centrale opslag) en stel de beleidsregels in onder
*Computerconfiguratie > Beheersjablonen > Google > Google Chrome*. De Engelse namen: *Configure the list of force-installed apps and extensions*,
*Configure extension installation blocklist / allowlist*, *Allow video capture on these sites*, enzovoort, met de waarden uit de tabel hierboven.
Windows 10 **Home** kent geen Groepsbeleid; gebruik daar het registerbestand.

### c. Intune of andere MDM

Gebruik de instellingencatalogus (categorie *Google Chrome*) of een ADMX-import met dezelfde beleidsregels en waarden als in de tabel. Op een Home-apparaat
kan Intune dit niet toepassen; een tablet moet dan Pro of Enterprise zijn, of je gebruikt het registerbestand.

## 4. Chrome automatisch starten en herstarten

Dit is het **minimum**: Chrome moet na het aanmelden van Kiosk in `--kiosk` starten op het startadres en weer
opstarten als hij stopt. Zonder dit is er geen kiosk. De wizard doet dit met de bewaker (`watchdog.ps1`, herstart binnen ca. 3 seconden).
Zonder PowerShell kan het zo:

### Optie A: Taakplanner (normale stand, Verkenner blijft)

1. Maak `C:\Kiosk\start-chrome.cmd` (map alleen schrijfbaar voor Beheer) met deze inhoud (een regel):

   ```cmd
   @tasklist /FI "IMAGENAME eq chrome.exe" 2>nul | find /I "chrome.exe" >nul || start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk --no-first-run --disable-session-crashed-bubble --noerrdialogs --start-maximized https://aanmeldfunctie.exquise.nl/
   ```

   (Draait Chrome al, dan gebeurt er niets; anders start hij.)
2. Taakplanner (`taskschd.msc`) > *Taak maken* (niet *Basistaak*):
   - Algemeen: naam *Aanmeldkiosk Chrome*; *Alleen uitvoeren wanneer de gebruiker is aangemeld*; gebruiker **Kiosk**.
   - Triggers: *Bij aanmelden* van gebruiker Kiosk, **en** *herhaal elke 1 minuut, onbeperkt*.
   - Acties: programma `C:\Kiosk\start-chrome.cmd`.
   - Instellingen: *Geen nieuw exemplaar starten* als de taak al draait; *Taak stoppen als hij langer dan...* uit.

Beperkingen: Chrome komt na sluiten **binnen een minuut** terug (de bewaker doet dat binnen ca. 3 s); er is geen bescherming tegen
herhaalde crashes; de Windows-shell (Verkenner, taakbalk) blijft draaien en is te zien als Chrome net gesloten is.

### Optie B: eigen shell voor Kiosk (streng, zonder PowerShell)

Maak `C:\Kiosk\kiosk-shell.cmd`:

```cmd
@echo off
:lus
"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk --no-first-run --disable-session-crashed-bubble --noerrdialogs --start-maximized https://aanmeldfunctie.exquise.nl/
timeout /t 3 /nobreak >nul
goto lus
```

Zet daarna in het register van **Kiosk** (meld je eenmalig aan als Kiosk, of laad `C:\Users\Kiosk\NTUSER.DAT` in `regedit` onder *Bestand > Struik laden*):
`HKCU\Software\Microsoft\Windows NT\CurrentVersion\Winlogon`, waarde `Shell` (tekenreeks) = `C:\Kiosk\kiosk-shell.cmd`.
Kiosk krijgt dan geen Verkenner meer en Chrome komt binnen 3 seconden terug. Verlaten: Ctrl+Alt+Del > Afmelden. Terugzetten: de waarde `Shell` verwijderen.
Test dit eerst op een tablet; als het aanmelden vastloopt, houd Shift ingedrukt op het aanmeldscherm en meld je aan als Beheer.

## 5. Beperkingen van het Kiosk-account

Ctrl+Alt+Del met **Afmelden** en **Gebruiker wisselen** moet blijven werken: de beheerder verlaat de kiosk zo. Zet dus
geen `HideFastUserSwitching` en geen `ForceAutoLogon`.

Per gebruiker, in het register van Kiosk (zie optie B voor het laden van de struik) onder
`HKCU\Software\Microsoft\Windows\CurrentVersion\Policies`:

| Sleutel | Waarde (DWORD) | Effect |
|---|---|---|
| `Explorer` | `NoWinKeys` = `1` | sneltoetsen met de Windows-toets uit |
| `System` | `DisableTaskMgr` = `1` | Taakbeheer uit |
| `System` | `DisableLockWorkstation` = `1` | vergrendelen uit |
| `System` | `DisableChangePassword` = `1` | wachtwoord wijzigen uit |

Aanvullend per gebruiker: `HKCU\Software\Policies\Microsoft\Windows\Explorer` `DisableNotificationCenter` = `1` (geen Actiecentrum) en
`HKCU\Software\Microsoft\TabletTip\1.7` `EnableDesktopModeAutoInvoke` = `1` (aanraaktoetsenbord ook zonder tabletmodus).
Machinebreed: `HKLM\SOFTWARE\Policies\Microsoft\Windows\EdgeUI` `AllowEdgeSwipe` = `0` (geen schermrandvegen) en
`HKLM\SOFTWARE\Policies\Microsoft\Windows\Explorer` `DisableNotificationCenter` = `1`.

Op Windows Pro/Enterprise kan het ook met Groepsbeleid: *Gebruikersconfiguratie > Beheersjablonen > Systeem > Opties voor Ctrl+Alt+Del*
(*Taakbeheer verwijderen*, *Computer vergrendelen verwijderen*, *Wachtwoord wijzigen verwijderen*), *Windows-onderdelen > Bestandsverkenner >
Sneltoetsen met Windows-toets uitschakelen*, en *Computerconfiguratie > Windows-onderdelen > Randgebaren > Randgebaren toestaan = Uitgeschakeld*.
Pas die toe op alleen het Kiosk-account (lokaal beleid voor niet-beheerders, via `mmc` > Groepsbeleidobject-editor > *Niet-beheerders*).

Daarnaast, in de instellingen: **Draaivergrendeling aan** (Instellingen > Systeem > Beeldscherm), **Tabletmodus uit**
(Instellingen > Systeem > Tablet) en **actieve uren** voor Windows Update (bijvoorbeeld 6:00 tot 22:00).

## 6. Energie-instellingen

Instellingen > Systeem > Energie en slaapstand: scherm en slaapstand op *Nooit*, ook op batterij. Of in een opdrachtprompt als administrator:

```cmd
powercfg /change monitor-timeout-ac 0
powercfg /change monitor-timeout-dc 0
powercfg /change standby-timeout-ac 0
powercfg /change standby-timeout-dc 0
powercfg /change hibernate-timeout-ac 0
powercfg /change hibernate-timeout-dc 0
powercfg /hibernate off
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS PBUTTONACTION 0
powercfg /setdcvalueindex SCHEME_CURRENT SUB_BUTTONS PBUTTONACTION 0
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setdcvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setactive SCHEME_CURRENT
```

(Aan/uit-knop en klep doen dan niets.) De extensie houdt het scherm zelf ook aan; dit is de tweede lijn.

## Controleren

1. `chrome://policy` toont het beleid; `chrome://extensions` toont de extensie als *Door uw organisatie geïnstalleerd*.
2. Meld je af en aan als Kiosk: Chrome start schermvullend op de aanmeldsite.
3. Sluit Chrome met Alt+F4: hij komt terug (binnen ca. 3 s met de bewaker, binnen een minuut met optie A).
4. Ctrl+Alt+Del > Afmelden werkt; Taakbeheer en Windows-toetscombinaties niet.

## Terugzetten

Verwijder de taak (of de `Shell`-waarde van Kiosk), de registerwaarden uit stap 3 en 5 (voor het Chrome-beleid:
`chrome-beleid-verwijderen.reg`), zet automatisch aanmelden uit (`Autologon.exe` met leeg wachtwoord, of `netplwiz`) en verwijder zo nodig het account Kiosk.
Heb je de wizard gebruikt, draai dan liever `windows\Verwijderen.cmd`; die ruimt precies op wat de wizard heeft gezet.
