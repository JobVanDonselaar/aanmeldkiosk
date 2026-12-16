# Plan: Aanmeldkiosk als Chrome-extensie (Windows-tablet, bijv. Surface)

> **Bijgewerkt voor 1.2.0:** de bewerkmodus en de uitgebreide beheerpagina (`beheer.html`) zijn vervangen door één klein menu (`pages/menu.html`, pop-down of pagina in de kiosktab). Instellingen gaan alleen nog via de generator. Zie `docs/chrome-extensie.md`; de tekst hieronder is het oorspronkelijke ontwerp.

Status: S0–S3 staan; S4 (integratie, E2E, zip) is gedaan (§6). Doel: dezelfde functies als de APK, maar dan als Manifest V3-extensie
in Chrome op een Windows-tablet. Instellingen maak je in de generator; op de tablet staat een klein menu (voorheen: beheerpagina van de
extensie, met PIN). Merkregel en de regels voor de echte aanmeldsite uit `AGENTS.md` gelden ook hier.

**Besloten (gebruiker):** Chrome eerst, Edge later (zelfde MV3-code). Uitgaan van **Windows 10 Home**
op oudere tablets: geen Assigned Access, geen Shell Launcher, geen gpedit; alles via register en
scripts. Distributie via Chrome Web Store ‘niet vermeld’, tot goedkeuring uitgepakt testen;
store-updates mogen automatisch. Chrome staat vergrendeld in `--kiosk`; hetzelfde tik-gebaar + PIN
als de app opent het beheermenu, met daarin *Kiosk verlaten*. Generator-koppeling ja; eigen
versiereeks `chrome-v1.0.0`; handleiding apart in `docs/chrome-extensie.md`; sleutels die op
Windows niet gelden negeren met melding.

## 1. Rolverdeling

Een extensie kan Chrome niet starten, niet herstarten en Windows niet vergrendelen. Daarom drie lagen:

| Laag | Doet |
|---|---|
| **Windows** (scripts in `windows/`) | lokaal standaardaccount *Kiosk* met automatisch aanmelden, watchdog die Chrome start en herstart, sneltoetsen en randvegen zoveel mogelijk uit (zie §2a), schermstand, scherm aan / slaapstand uit |
| **Native host** (klein script, via `chrome.runtime.sendNativeMessage`) | watchdog pauzeren (*Kiosk verlaten*), Chrome of tablet herstarten. Werkt op Home; alleen de extensie-id mag hem aanroepen |
| **Chrome-beleid** (register, `HKLM\SOFTWARE\Policies\Google\Chrome`) | extensie geforceerd installeren (store-id), camera toestaan voor de site, geen wachtwoordbeheer / vertalen / incognito / extra profielen / ontwikkelaarshulpmiddelen, beleid voor de extensie (`3rdparty\extensions\<id>\policy`). Werkt op Home, behalve de ‘beschermde’ beleidsregels (zie §2a) |
| **Extensie** | pagina aanpassen (stijl, teksten, talen), herstel, idle-reset, nachtonderhoud, PIN-beheer, instellingen, logboek, updatemelding |

## 2. APK-functie → extensie

| APK-functie | In de extensie (MV3) | Windows / Chrome-beleid |
|---|---|---|
| Schermvullend startadres, alleen http(s) | Chrome start met `--kiosk <startadres>`; de extensie opent zo nodig het startadres (`chrome.tabs.update`) als er een ander adres of nieuwe tab is | snelkoppeling/taak met `chrome.exe --kiosk --no-first-run --kiosk-printing <url>` |
| Vergrendeling (lockTask / device owner) | extensie sluit extra vensters/tabbladen (`windows.onCreated`/`tabs.onCreated`), houdt de tab op toegestane hosts (`URLAllowlist`-beleid + controle in sw), zoom uit | zie §2a: `--kiosk`, eigen shell of verborgen bureaublad, sneltoetsen uit via register, watchdog |
| Start na herstart (BootReceiver) | n.v.t. | automatisch aanmelden (Sysinternals *Autologon*, wachtwoord als LSA-geheim; werkt op Home) + watchdog bij aanmelden |
| Zelfherstel: herladen → cache+sessie wissen → sitegegevens wissen, escalatie binnen 10 min, storingsscherm na 5 min opnieuw | contentscript met dezelfde foutmonitor (`#blazor-error-ui`, ‘verbinding mislukt’, eigen `errorSelector`, elke 5 s + MutationObserver); service worker voert de ladder uit: `tabs.reload`, `chrome.browsingData.remove({origins:[site]}, {cache, cacheStorage, serviceWorkers})`, daarna ook `localStorage, indexedDB, cookies` voor alleen de site-origin. Licentie/administratie/locatie-sleutels eerst uit `localStorage` bewaren en terugzetten (zelfde lijst als de app). Microsoft-inlog blijft omdat alleen de site-origin gewist wordt. Laadfout/time-out via `webNavigation.onErrorOccurred` en een 60 s-timer; retry 5-10-20-40-60 s. Storingsscherm = extensiepagina `storing.html` | – |
| Chrome gecrasht / afgesloten (ook Alt+F4) | n.v.t. (extensie leeft niet meer) | watchdog start Chrome binnen ±3 s opnieuw met `--kiosk <startadres>` (adres op de opdrachtregel: `RestoreOnStartupURLs` wordt op Home genegeerd) |
| Vastgelopen renderer (‘Oeps’-pagina) | `webNavigation`/`tabs.onUpdated` ziet de foutpagina of geen hartslag van het contentscript (> 30 s) → tab herladen, desnoods tab opnieuw maken | – |
| Netwerk terug = herladen | `online`-event in contentscript/storingspagina | – |
| Vangnet sitewijziging (aanpassingen tijdelijk uit) | zit in `enhancer.js`, werkt ongewijzigd; status via bericht naar de service worker | – |
| Idle-reset (idleRefreshMin), beheerpagina’s site na 5 min terug | aanrakingen tellen in het contentscript (betrouwbaarder dan `chrome.idle`, dat systeembreed is en minimaal 15 s); `chrome.alarms` als vangnet | – |
| Nachtonderhoud 03:00 | `chrome.alarms` + `browsingData` (cache) + herladen | slaapstand uit, anders gebeurt er ’s nachts niets |
| Wake-reload na ≥ 30 min | `chrome.idle.onStateChanged` (`locked`→`active`) of tijdsprong in hartslag | – |
| Cultuurguard | zelfde regel in het contentscript (document_start) | – |
| Paginascript (stijl, teksten, talen, geboortedatum, geslachtsfilter, passend maken, logo, toetsenbordhulp) | **zelfde bestanden** uit `docs/qr/kiosk/` (enhancer.js, birthday.js, theme/*.css) en `docs/qr/lang/talen.json`. Bouwstap maakt er één bestand van waarin `__CFG__` vervangen is door `window.__akCfg`; injectie met `chrome.scripting.executeScript({world:'MAIN'})`: eerst `func` die `__akCfg` zet, dan het bestand. Geen `eval`, dus geen botsing met MV3 of de CSP van de site | – |
| Configuratie → paginaconfig (`PageEnhancer.build` / `live.js buildPageScript`) | het rekenwerk uit `buildPageScript` verhuist naar een gedeeld bestand `docs/qr/kiosk/pagecfg.js` (`buildPageCfg(c, files)`), gebruikt door generator én extensie. DeviceCaps: Premium *auto* = volledig (zoals de generator) | – |
| Inlogvulling (alleen gebruikersnaam) | `loginfill.js` als contentscript op het inlogdomein, `__AK_LOGIN_USER__` via bericht. Nooit wachtwoord | `PasswordManagerEnabled=false` |
| Camera automatisch toestaan, alleen site | `chrome.contentSettings.camera.set({primaryPattern: '<origin>/*', setting:'allow'})` | alternatief/extra: beleid `VideoCaptureAllowedUrls` |
| Scherm aan | `chrome.power.requestKeepAwake('display')` | energiebeheer: scherm en slaapstand ‘nooit’ op netstroom |
| Schermstand auto/liggend/staand | niet mogelijk in Chrome op Windows | Windows: stand instellen + draaivergrendeling. Instelling `orientation` wordt genegeerd (melding in beheer) |
| Systeembalk verbergen | `--kiosk` doet dit | zie §2a (eigen shell = geen taakbalk) |
| Aanraaktoetsenbord | toetsenbordhulp uit enhancer.js werkt | Windows: *Aanraaktoetsenbord tonen als er geen toetsenbord is* = altijd |
| Tekstgrootte max 115%, geen zoom | CSS `text-size-adjust` n.v.t.; zoom blokkeren met `chrome.tabs.setZoomSettings({mode:'disabled'})` | – |
| PIN-menu openen: 5× tikken in hoek / 3 s vasthouden / knop op site-beheerpagina / knop op storingsscherm | hetzelfde gebaar en dezelfde knoppen (contentscript + enhancer.js); volume-omlaag 5× kan niet → vervangen door sneltoets `Ctrl+Shift+K` (`chrome.commands`) voor met toetsenbord | – |
| PIN (PBKDF2-SHA256, 20.000×, lockout 5 fouten → 60 s, verdubbelend tot 30 min) | WebCrypto, zelfde hashformaat `pbkdf2-sha256$…`, lockout in `storage.local`. Alleen de hash wordt opgeslagen | – |
| Beheermenu | extensiepagina `beheer.html` (opent in dezelfde kiosktab, na PIN): herladen, cache wissen, sitegegevens wissen, alles wissen (bevestiging), logboek, naar startpagina, originele site / 10 min origineel, menu van de aanmeldsite, instellingen, importeren/exporteren, updates, info, **Kiosk verlaten (10 min)**, *Chrome herstarten*, *Tablet herstarten* (laatste drie via de native host, zie §2a) | native host geïnstalleerd door `installeer-kiosk.ps1` |
| Wizard eerste start | `beheer.html#welkom`: config importeren of startadres + PIN; camera en schermstand vallen weg | – |
| Instel-QR / .akcfg / setup-link | zelfde parser (`AK1:` + base64url(raw deflate(JSON)), JSON, `…://setup?c=`), inflate via `DecompressionStream('deflate-raw')`. Importeren: plakken, bestand, of QR scannen met de camera (jsQR uit `docs/qr`). Export als .akcfg en QR | – |
| Online instellingen (configUrl, elke 60 min, toepassen na 60 s rust) | `chrome.alarms` + `fetch` (host-permissie op https) | – |
| Beheerde configuratie (MDM) | `chrome.storage.managed` met `schema.json`, dezelfde sleutelnamen als de app (`start_url`, `admin_pin`, …); beleid wint van lokaal | register `…\3rdparty\extensions\<id>\policy` of Intune/GPO |
| Logboek (64 KB, 300 regels) | `storage.local`, ringbuffer 300 regels, tonen + kopiëren in beheer | – |
| Updates (controle + melding, installeren met PIN) | zie §5 | – |

## 2a. Vergrendeling op Windows 10 Home

Vooraf: een tablet in **S-modus** (vaak bij Surface Go met Home) draait geen Chrome. Eerst uit
S-modus schakelen (gratis, eenmalig, via de Microsoft Store). Windows 10 krijgt sinds oktober 2025
geen gewone updates meer; Chrome ondersteunt Windows 10 nog, de einddatum noteren we in de handleiding.

**Opzet:** twee lokale accounts: *Beheer* (administrator, met wachtwoord) en *Kiosk* (standaard
gebruiker). *Kiosk* meldt automatisch aan. Twee standen, keuze per tablet (vraag 1 hieronder):

- **Streng (voorkeur):** eigen shell voor *Kiosk*: `HKCU\Software\Microsoft\Windows NT\CurrentVersion\Winlogon\Shell` = de watchdog. Geen Verkenner, dus geen taakbalk, Start, Actiecentrum of taakweergave; randvegen doen dan (bijna) niets. Werkt per gebruiker, ook op Home (te testen op het eerste toestel).
- **Normaal:** Verkenner blijft de shell, watchdog start bij aanmelden (geplande taak), Verkenner-beleid per gebruiker zet zoveel mogelijk uit.

| Wat | Te blokkeren op Home? | Hoe / wat er overblijft |
|---|---|---|
| Alt+F4, Ctrl+W, Ctrl+Shift+W, Ctrl+Shift+Q | **nee** (extensie en beleid kunnen browser-sneltoetsen niet afvangen) | watchdog start Chrome binnen ±3 s opnieuw; zonder toetsenbord nauwelijks te bereiken |
| Ctrl+T / Ctrl+N / Ctrl+Shift+N | deels | extensie sluit nieuwe tabbladen/vensters meteen; `IncognitoModeAvailability=1`, `BrowserGuestModeEnabled=0`, `BrowserAddPersonEnabled=0` |
| F11 / Esc / F12 / Ctrl+Shift+I | ja | `--kiosk` negeert F11/Esc; `DeveloperToolsAvailability=2` |
| Ctrl+L, Ctrl+P, Ctrl+S, Ctrl+O | grotendeels | geen adresbalk in kiosk; `PrintingEnabled=0`, `DownloadRestrictions=3`, `AllowFileSelectionDialogs=0` (let op: dan kan beheer geen .akcfg-bestand kiezen → plakken/QR gebruiken) |
| Win-toets en Win+…-combinaties | ja | `HKCU\…\Policies\Explorer\NoWinKeys=1` (per gebruiker, werkt op Home); in strenge stand is er sowieso geen Start |
| Alt+Tab | deels | in strenge stand is er niets anders open; anders blijft het werken |
| Ctrl+Shift+Esc / Taakbeheer | ja | `HKCU\…\Policies\System\DisableTaskMgr=1` |
| **Ctrl+Alt+Del** (op tablet: Win-knop + aan/uit) | **nee**, alleen inperken | `DisableLockWorkstation`, `DisableChangePassword`, `HideFastUserSwitching=1`; *Afmelden* en *Uit/Opnieuw* blijven. Na afmelden meldt *Kiosk* automatisch weer aan (Shift ingedrukt houden = niet, dan kan *Beheer* aanmelden) |
| Randveeg links/rechts (Taakweergave, Actiecentrum) | deels | strenge stand: geen Verkenner, dus niets. Normale stand: `HKLM\SOFTWARE\Policies\Microsoft\Windows\EdgeUI\AllowEdgeSwipe=0` en `HKCU\…\Explorer\DisableNotificationCenter=1`; of Home deze waarden leest, testen we op het eerste toestel |
| Veeg vanaf boven (tabletmodus: app sluiten) | ja in kiosk | Chrome-kiosk heeft geen titelbalk; tabletmodus uit laten |
| Meldingen / pop-ups van Windows | grotendeels | `DisableNotificationCenter`, meldingen uit voor *Kiosk*, Windows Update actieve uren |
| Aan/uit-knop | nee | energie-instelling: knop = niets doen (`powercfg`) |

**Kiosk verlaten, betrouwbaar:** beheermenu (tik-gebaar + PIN) → *Kiosk verlaten (10 min)* →
extensie stuurt `{cmd:"pause", min:10}` naar de native host → host schrijft
`%LOCALAPPDATA%\Aanmeldkiosk\pauze.txt` met eindtijd → sluit Chrome. De watchdog start Chrome pas
weer na die tijd (of eerder via snelkoppeling *Kiosk starten*). In de strenge stand start de host
tijdens de pauze Verkenner, zodat er een bureaublad is; na de pauze meldt de watchdog *Kiosk* af en
start alles schoon opnieuw. De pauze is alleen te zetten via de host, en de host accepteert alleen
de extensie-id (`allowed_origins`), dus niet vanaf een webpagina. Zonder host (bijv. een testpc)
toont het menu de knop niet.

**Watchdog:** `watchdog.ps1`, onzichtbaar gestart (via `wscript` + `.vbs`, of als shell), lus van
3 s: draait `chrome.exe` voor deze gebruiker niet en is er geen pauze → start
`chrome.exe --kiosk --no-first-run --disable-session-crashed-bubble --start-maximized <startadres>`.
Het startadres staat in het register (`HKLM\SOFTWARE\Aanmeldkiosk\StartUrl`), gezet door
`installeer-kiosk.ps1`; de extensie stuurt zo nodig daarna door naar het ingestelde adres. Na 5
herstarts binnen 2 minuten wacht hij 1 minuut (geen eindeloze lus).

## 3. Instellingen in de browser

- **Beheerpagina in de extensie** (`beheer.html`, PIN-beveiligd): tabbladen *Start* (adres, PIN, gebruikersnaam), *Herstel* (stappen, escalatie, nacht, idle, foutselector), *Vormgeving en teksten*, *Importeren/exporteren*, *Logboek*, *Info/updates*.
- **Vormgeving en teksten niet opnieuw bouwen.** Die zitten in de generator (2600 regels). Twee wegen, beide met dezelfde config-JSON:
  1. **Generator → extensie direct** (voorkeur): de generator krijgt een knop *Toepassen in deze browser*. Die stuurt de config met `chrome.runtime.sendMessage(<extensie-id>, …)`; de extensie staat alleen de generator-origins toe (`externally_connectable`: GitHub Pages-adres en eigen domein). De extensie vraagt daarna op haar eigen pagina de PIN voordat ze toepast. Omgekeerd: knop *Openen in generator* in beheer stuurt de huidige config naar de generator om te bewerken.
  2. **Importeren** in beheer: AK1-tekst, setup-link, .akcfg/JSON-bestand of QR via de camera. Werkt ook zonder internet.
- Import overschrijft alleen de sleutels die erin staan (zoals de app); `home`, `lockTask` en `orientation` worden genegeerd met een melding.
- PIN in een geïmporteerde config is alleen een hash (zoals de app). Bij het eerste instellen vraagt de extensie een nieuwe PIN als er geen hash meekomt.
- Kiosk-instellingen zijn per Windows-account (Chrome-profiel). Beleid (`storage.managed`) gaat voor.

## 4. Mapstructuur, bouwen, versie

```
chrome-extensie/
  manifest.json          MV3, "key" voor een vaste extensie-id, minimum_chrome_version
  sw.js                  service worker: config, herstelladder, alarms, updates, camera, keepAwake
  lib/config.js          defaults, validatie, import (AK1/JSON/link), PIN-hash + lockout
  lib/log.js             logboek
  lib/page.js            paginaconfig + injectie (sw)
  lib/berichten.md       contract: berichten, opslag, alarms, generator, native host
  content/kiosk.js       isolated world: foutmonitor, hartslag, aanrakingen, PIN-gebaar, cultuurguard
  content/loginfill.js   gekopieerd uit app/src/main/assets bij het bouwen
  pages/beheer.html|js|css, pages/storing.html|js, pages/pin.js
  schema.json            managed storage
  gen/                   gegenereerd bij bouwen (niet in git): page.js (enhancer+birthday), themes, talen.json, pagecfg.js, jsQR.js
  bouw.ps1               kopieert gedeelde bestanden naar gen/, maakt dist\chrome\aanmeldkiosk-<versie>.zip
  test/site.html + serve.ps1   lokale nagebouwde site (http://localhost:8099/site.html) (foutbalk, ‘verbinding mislukt’, licentiesleutels, inlogveld)
windows/
  installeer-kiosk.ps1   (als Beheer) accounts-uitleg, Chrome-beleid + register, shell of opstarttaak, watchdog, native host, energie
  watchdog.ps1 + start-verborgen.vbs
  host/kioskhost.json + kioskhost.cmd + kioskhost.ps1   native messaging host (pauze, Chrome/tablet herstarten)
  verwijder-kiosk.ps1
docs/chrome-extensie.md  handleiding (praktijk + IT), README krijgt een korte verwijzing
```

- **Versie:** eigen reeks in `manifest.json` (`1.0.0`), los van de APK. Releases als tag `chrome-v1.0.0` met de zip.
- **Bouwen:** `.\chrome-extensie\bouw.ps1` (geen node nodig; alleen kopiëren en tekst vervangen).
- **Gedeelde bestanden:** `docs/qr/kiosk/*`, `docs/qr/lang/talen.json`, `docs/qr/jsQR.js` en `app/src/main/assets/loginfill.js` blijven de enige bron. Wie ze wijzigt, test generator, APK én extensie.

## 5. Distributie en updates

Chrome op Windows installeert extensies van buiten de Web Store **alleen geforceerd als de pc in een domein / Entra ID / MDM zit**. Windows 10 Home kan dat niet, dus een eigen `.crx` valt af, en `--load-extension` werkt niet meer in gewone Chrome (sinds 137). Ook genegeerd op Home: ‘beschermde’ beleidsregels zoals `RestoreOnStartupURLs`, `HomepageLocation` en `DefaultSearchProvider*`; daarom staat het startadres op de opdrachtregel. **Besloten: weg A.**

| Weg | Updates | Opmerking |
|---|---|---|
| **A. Chrome Web Store, ‘niet vermeld’ (unlisted)** + `ExtensionInstallForcelist` met de store-id | automatisch via de store | voorkeur; eenmalig $5 ontwikkelaarsaccount; beoordeling per versie (meestal 1–3 dagen); vermelding zonder merknamen. Past bij ‘automatisch pas met een store’ |
| B. Eigen `.crx` + update-XML op GitHub Pages | automatisch via Chrome | alleen bij domein/Entra/MDM/CBCM |
| C. Uitgepakt laden (ontwikkelaarsmodus) | handmatig | alleen voor testen; Chrome toont waarschuwingen |

**Besloten (S4):** geen eigen updatecontrole. Bij weg A werkt de store zelf bij, en de GitHub-release *latest* is die van de APK
(dus `…/latest/download/chrome-version.json` zou nooit kloppen). `updateUrl` is standaard leeg; alleen voor een uitgepakte
testopstelling kan een eigen `{version, url, notes}`-bestand worden ingevuld (dan toont beheer *↑ Update beschikbaar*).

**Testen zonder adb:** op deze pc in Chrome *Uitgepakte extensie laden*, tegen een lokale testpagina
(`chrome-extensie/test/site.html`, nagebouwde foutbalk, ‘verbinding mislukt’, licentiesleutels in
localStorage, login-veld). Niet tegen de echte aanmeldsite. Daarna één keer op een Surface (of
Windows-testaccount) met `windows/installeer-kiosk.ps1`. Generatorwijziging: E2E-controle volgens
`AGENTS.md` (1920×1080, bewerken → QR → decoderen) plus *Toepassen in deze browser*.

## 6. Bouwwerk in sessies

Vier bouwsessies plus integratie. **S0 is klaar** (basis staat, zie hieronder); S1–S3 raken daarna elk
alleen hun eigen bestanden en kunnen tegelijk werken. Afspraken tussen de onderdelen: `chrome-extensie/lib/berichten.md`
(contract: berichttypes, opslagsleutels, alarms, generator- en hostprotocol). Wie een afspraak wil wijzigen,
past eerst dat bestand aan en meldt het de andere sessies.

**S0 Basis (gedaan).** `manifest.json` (MV3, vaste `key` → dev-id `pkjddnmbfigellnjbcgnklnebobolefg`, `externally_connectable`,
sneltoets, content-scripts), `lib/config.js` (defaults, validatie, AK1/JSON/link, PIN-hash + lockout), `lib/log.js`, `lib/page.js`,
`lib/berichten.md`, `bouw.ps1` (maakt `gen/` en `dist\chrome\aanmeldkiosk-<versie>.zip`), `docs/qr/kiosk/pagecfg.js`
(`buildPageCfg`/`buildPageScript` uit `live.js`; uitkomst voor de generator byte-voor-byte gelijk), `test/site.html` + `test/serve.ps1`,
`test/config.test.js`, `test/gen.test.js`. Stubs met TODO's voor alles hieronder.

| Sessie | Inhoud | Bestanden (alleen deze; elke sessie is eigenaar van de hele lijst) | Model |
|---|---|---|---|
| **S1 Service worker** | herstelladder + escalatie + storingsscherm, sitegegevens wissen met bewaren/terugzetten, alarms (nacht, idle-vangnet, online config, updatecontrole), camera, keepAwake, tab/venster bewaken, `storage.managed`, injectie paginascript, aanroepen native host, `onMessageExternal` | `chrome-extensie/sw.js`, `chrome-extensie/schema.json`, `chrome-extensie/pages/storing.html`, `chrome-extensie/pages/storing.js` | **opus** |
| **S2 Pagina-kant + beheer** | contentscripts (foutmonitor, hartslag, aanrakingen, tik-gebaar, cultuurguard, loginfill-koppeling) en beheerpagina's (PIN, welkom, instellingen, import incl. QR-camera, export, logboek, info/updates, kiosk verlaten/herstarten, openen in generator) | `chrome-extensie/content/kiosk.js`, `chrome-extensie/content/loginuser.js`, `chrome-extensie/pages/beheer.html`, `beheer.js`, `beheer.css`, `chrome-extensie/pages/pin.js` (+ nieuwe bestanden onder `pages/` en `content/`) | sonnet |
| **S3 Generator, Windows, docs** | knop *Toepassen in deze browser* + ontvangen van `#ak=` (E2E + screenshots); `windows/*` (installatie, watchdog, native host, verwijderen); `docs/chrome-extensie.md`, verwijzing in README en `docs/technisch.md` | `docs/qr/index.html`, `windows/` (alles), `docs/chrome-extensie.md`, `README.md`, `docs/technisch.md` | sonnet |
| **S4 Integratie** | uitgepakt laden op deze pc tegen `test/site.html`, testlijst aflopen, fouten herstellen, zip bouwen, store-tekst (zonder merknamen) klaarzetten | alles | sonnet |

**Niet aanraken door S1–S3** (S0-bestanden; wijzigingen alleen na afstemming, anders door S4): `chrome-extensie/manifest.json`,
`chrome-extensie/lib/*`, `chrome-extensie/bouw.ps1`, `chrome-extensie/test/*`, `docs/qr/kiosk/pagecfg.js`, `docs/qr/live.js`, `.gitignore`.
Mist een sessie iets in zo'n bestand, dan zet ze het als TODO-opmerking in haar eigen bestand en noemt het in de eindmelding.
Gedeelde bronbestanden (`docs/qr/kiosk/*`, `talen.json`, `jsQR.js`, `loginfill.js`) wijzigt niemand hier.

Beslissingen die S0 vastlegde (plan §7 volgens voorkeur): standaardstand = keuze in `installeer-kiosk.ps1`, standaard **streng**;
*Kiosk verlaten* **vast 10 min**; bestandskiezer uit (`AllowFileSelectionDialogs=0`: importeren via plakken, QR of generator).
Overige S0-keuzes: de `key` in de manifest geldt alleen voor uitgepakt testen (de Web Store geeft een eigen id; die moet dan in
`allowed_origins` van de native host en in `ExtensionInstallForcelist`); `http` is alleen toegestaan voor `localhost`/`127.0.0.1` (test);
de generator leest `#ak=<AK1>` bij laden voor *Openen in generator*; `docs/qr/index.html` kreeg alleen één regel erbij
(`<script src="kiosk/pagecfg.js">` vóór `live.js`).

Daarna (niet door een sessie): store-account, indienen, en het eerste echte toestel inrichten en de
‘te testen’-punten uit §2a nalopen.

## 7. Open vragen

Beantwoord: 1–9 uit de vorige versie (zie *Besloten* bovenaan). Nieuw:

1. **Strenge of normale stand als standaard** (§2a)? (a) streng: eigen shell, geen Verkenner, (b) normaal: Verkenner + beleid, (c) keuze in `installeer-kiosk.ps1`. **Voorkeur: c, standaard streng.**
2. **Duur van *Kiosk verlaten*:** (a) vast 10 min zoals de app, (b) kiezen 10/30/60 min. **Voorkeur: a**.
3. **Bestandskiezer uit** (`AllowFileSelectionDialogs=0`, voorkomt rondneuzen in bestanden)? Dan importeert beheer alleen via plakken, QR of de generator-knop. **Voorkeur: ja, uit.**
4. **Store-account:** wie maakt het Chrome Web Store-ontwikkelaarsaccount ($5) en onder welke naam (zonder merknamen)? Geen voorkeur; nodig vóór S4 klaar is.
