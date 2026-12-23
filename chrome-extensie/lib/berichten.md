# Berichtenafspraken (contract)

Vaste afspraken tussen service worker (sw.js, S1), contentscripts en het menu (`pages/menu.*`, S2), de
generator. (Een native host bestaat sinds 1.0.2 niet meer.) Wie hiervan afwijkt, past eerst dit bestand aan (en meldt dat aan de
andere sessies). Taal van gebruikersteksten: Nederlands; sleutels en berichttypes: zoals hieronder.

Algemeen: elk bericht is een object met `t` (type). Antwoorden zijn objecten met `ok: true|false`
(bij `false` ook `error`: korte tekst). Berichten gaan via `chrome.runtime.sendMessage` (naar de service
worker) of `chrome.tabs.sendMessage` (naar één tab; werkt zonder `tabs`-recht). De service worker antwoordt altijd, ook als hij
net is gestart (gebruik `return true` voor async antwoorden).

## 0. Gedeelde bibliotheek (global `AK`, klassieke scripts, geen modules)

| Bestand | Geeft | Laden |
|---|---|---|
| `lib/config.js` | `AK.config` (DEFAULTS, `load()`, `loadLocal()`, `validate()`, `apply()`, `decode()`/`encode()` AK1, `exportDoc()`, `needsPin()`, `isValidUrl`, `originOf`), `AK.pin` (`hash`, `verify`, `check` met lockout, `message`) | sw: `importScripts`; pagina's: `<script>` |
| `lib/log.js` | `AK.log.add(tekst)`, `read()` (tekst, nieuwste eerst), `clear()` | idem |
| `lib/page.js` | `AK.page.cfg(config)`, `AK.page.inject(tabId[, frameId])` (alleen sw), `AK.page.FILE` | alleen sw, ná `gen/pagecfg.js` |
| `gen/*` | zie §6 | door `bouw.ps1` |

Configuratie = zelfde JSON als de app (schema 1, zie `app/.../KioskConfig.kt`, kop van het bestand) plus
`updateUrl` (adres van `chrome-version.json`; **standaard leeg**: de Chrome Web Store werkt de extensie zelf bij, een eigen controle is er alleen voor een uitgepakte test-opstelling). `AK.config.load()` geeft **standaard + lokaal + beleid**
(`storage.managed`, beleid wint). Wijzigen gaat **alleen** via `AK.config.apply(json, bron)`; die valideert eerst
alles, schrijft `storage.local.cfg` en logt. Elke context mag `apply` aanroepen; de service worker luistert op
`chrome.storage.onChanged` (`cfg`) en past zich aan. Genegeerde sleutels (`home`, `lockTask`, `orientation`)
komen terug in `result.ignored` en moeten in de UI als melding getoond worden.

### Opslag (`chrome.storage.local`)

| Sleutel | Inhoud | Schrijver |
|---|---|---|
| `cfg` | lokale configuratie (alleen gezette sleutels) | `AK.config.apply` |
| `pinLock` | `{fails, until}` lockout | `AK.pin.check` |
| `log` | ringbuffer `[{t, m}]`, 300 regels | `AK.log` |
| `state` | `{recoveryStep, lastReloadAt, escalationSince, fault:{since,reason}\|null, siteWarning, autoOriginalSince, originalUntil, nightlyLastDate, configLastFetch, configLastHash, kioskLeftUntil, updateAvailable:{version,url,notes,at}\|null, lastSiteRestoreAt, pendingUntil}` (+ enkele interne vlaggen) | alleen sw (S1); pagina's lezen |
| `siteKeep` | bewaarde licentie/administratie/locatie-sleutels van de site-origin | alleen sw |
| `pendingImport` | `{doc, source, at}` wacht op PIN in het menu (§4); de sw zet er een badge `1` op de extensieknop voor | sw schrijft, menu wist |

Sleutel in `cfg` (sinds 1.3.0): **`autoOpen`** (boolean, standaard `true`): de aanmeldsite staat altijd open, ook in gewone Chrome/Edge. Uit = de
extensie opent/herstelt de sitetab niet meer (pc waarop alleen ingesteld wordt). **Uitzetten kan alleen met een PIN**: `AK.config.autoOpenOn(cfg)` is
`autoOpen !== false || geen PIN-hash`, dus zonder PIN telt het als aan. Het menu zet het via `AK.config.apply({v:1, autoOpen})` (checkbox *Aanmeldsite
automatisch openen*, achter de PIN); de generator kan het ook meesturen in `applyConfig`. Een wijziging van alleen `autoOpen` herlaadt de kiosktab niet.

Sessie-sleutels (storage.session, sinds 1.3.0): `pageTabId` (tab waarin het paginascript geïnjecteerd is → bepaalt het groene icoon), `genTokens`
(`{token: verlooptOp}`, tijdelijke bewijzen na een goede PIN in de generator, 2 uur, max. 5).

**Icoon (1.3.0):** blauw (`icons/icon-N.png`) als standaard; **groen** (`icons/icon-N-groen.png`, gemaakt door `tools/maak-iconen.js`) zolang de eigen
instellingen actief zijn op de aanmeldsite: paginascript geïnjecteerd in de kiosktab en niet in originele weergave (`cfg.original`, tijdelijk
`state.originalUntil`, of ‘aanpassingen tijdelijk uit’ = `state.autoOriginalSince`). Wisselen met `chrome.action.setIcon` (`SW.iconActive`); de
badge `1` voor wachtende instellingen blijft er los van werken.

`chrome.storage.session` mag voor vluchtige dingen (heartbeat-tijden per tab), niets dat bij een herstart nodig is.

## 1. Contentscript → service worker

Contentscript `content/kiosk.js` (isolated world) loopt op alle https-pagina's en localhost; het doet
niets tot de service worker bevestigt dat deze tab de kiosktab is.

| `t` | Extra velden | Antwoord | Betekenis |
|---|---|---|---|
| `hello` | `url`, `top` (bool, alleen frame 0) | `{ok, kiosk:bool, tabId, cfg:{errorSelector, idleRefreshMin, cultureGuard, hold:bool}, setup:bool}` (`setup:true` = eerste start, het contentscript toont het balkje en meldt `setupReady` zodra `BearerToken`, `WrappedToken` en `Location` er zijn) | Eerste bericht na laden. `kiosk:true` als de tab op de origin van `url` uit de config staat en het de hoofdtab is. `hold:true` = monitor niet starten (nu altijd onwaar). De sw injecteert hier ook het paginascript (§1). |
| `heartbeat` | `ts`, `touches` (aantal aanrakingen sinds vorige) | `{ok}` | Elke 10 s. Ontbreekt > 30 s → sw herlaadt de tab (vastgelopen renderer). |
| `touch` | – | `{ok}` | Eerste aanraking na ≥ 1 s rust (reset de idle-timer). Ook toegestaan vanaf eigen pagina's (§2). `heartbeat.touches > 0` telt ook als aanraking. |
| `error` | `kind` (`blazor`\|`conn`\|`selector`), `detail` (tekst, ≤ 200) | `{ok}` | Foutmonitor ziet een storing. Sw start of vervolgt de herstelladder. |
| `authStuck` (1.8.0) | – | `{ok}` | Staat 30 s op `/authentication/login-callback` ("Authoriseren", alleen met `cultureGuard`). Sw laadt het startadres; binnen 10 min opnieuw: de herstelladder. |
| `healthy` | – | `{ok}` | Foutmonitor ziet geen storing meer (herstel geslaagd; zet de ladder terug na rust). |
| `online` | – | `{ok}` | `online`-event: sw herlaadt de tab. |
| `openMenu` | `how` (`tap`\|`hold`\|`key`) | `{ok}` | Tik-gebaar herkend. Sw navigeert deze tab naar `pages/menu.html?return=<url>` (het menu als pagina; de PIN staat op die pagina; sinds 1.2.0, in 1.1.0 was dit de bewerkmodus). |
| `siteWarning` | `on` (bool), `reason` | `{ok}` | Vangnet sitewijziging uit `enhancer.js`: aanpassingen tijdelijk uit. |

Service worker → contentscript (`chrome.tabs.sendMessage(tabId, …)`): `{t:'reload'}` (alleen als de sw de tab niet zelf kan
herladen), `{t:'cfg', cfg:{…}}` (zelfde vorm als bij `hello`, na een config-wijziging), `{t:'hold', on:bool}`.

**Injectie van het paginascript** doet de service worker (`injectPage`) bij het eerste `hello` van de kiosktab (eenmaal per document; er is geen
`webNavigation` meer): eerst `window.__akCfg = <paginaconfig>` in de MAIN-wereld, dan `gen/page.js`. Contentscripts doen dit niet.
Het pagina-script (`enhancer.js`) praat niet met de extensie; het tik-gebaar in de pagina zelf is `content/kiosk.js`.

## 2. Pagina's (menu, storing) → service worker

`t:'action'` met `a` en eventuele velden. De pagina vraagt eerst zelf de PIN (`AK.pin.check`); de sw vertrouwt een
eigen pagina (afzender = eigen extensie-origin, `sender.url` begint met `chrome.runtime.getURL('pages/')`).

| `a` | Velden | Doet |
|---|---|---|
| `reload` | – | kiosktab herladen |
| `clearCache` | – | cache wissen + herladen |
| `clearSite` | – | sitegegevens wissen (bewaart/terugzet licentiesleutels) + herladen |
| `clearAll` | – | alles wissen incl. inlog van de site. Sinds 1.2.0 staat er geen knop meer voor in het menu (alleen herstelladder en sw) |
| `toStart` | – | tab naar het startadres (het menu gebruikt dit om te sluiten als er geen geldig `return` is) |
| `original` | `min` (10) | tijdelijk originele weergave (aanpassingen uit), daarna automatisch terug |
| `siteMenu` | – | menu van de aanmeldsite openen (zoals de app) |
| `restartChrome` | – | alle Chrome-vensters sluiten (`chrome.windows.remove`); de watchdog start Chrome binnen ± 3 s opnieuw. (`leaveKiosk` en `restartTablet` bestaan niet meer: Ctrl+Alt+Del > Afmelden.) |
| `adjustmentsOn` | – | aanpassingen weer aan na ‘aanpassingen tijdelijk uit’ (vangnet `siteWarning`) of na tijdelijke originele weergave; herlaadt |
| `applyConfig` | – | gebruikt na `apply`: sw past nieuwe config toe (herlaadt, alarms opnieuw). Mag ook vervallen als sw op `storage.onChanged` reageert. |
| `checkUpdate` | – | `chrome-version.json` ophalen; antwoord `{ok, current, latest, url, newer:bool}`. Zonder `updateUrl` (standaard): `{ok:true, disabled:true, current, newer:false}`; het menu meldt dan dat de store bijwerkt |

Overige berichten van eigen pagina's (`pages/*`, geen contentscripts): `{t:'touch'}` (menu/storingsscherm: aanraking; zonder aanraking gaat de
sw na 15 min menu terug naar start), `{t:'online'}` (netwerk terug), `{t:'retry', source:'auto'|'knop'}` (storingsscherm: opnieuw proberen; `auto` wordt pas na de
aftelling uitgevoerd, antwoord dan `{ok, wait:true}`).
`{t:'siteInfo'}` → zelfde antwoord als `getSiteSettings` (§4), voor het menu (gekozen locatie tonen).
Verder: `{t:'getState'}` → `{ok, state, version, kioskTabId, locked:bool, cfgSummary:{name, url, profile, hasPin, configUrl, original, managedKeys}}`;
`{t:'ping'}` → `{ok, version}` (intern; de generator krijgt via de externe `ping` ook `id`).
Het menu opent in twee vormen: als pop-down onder de extensieknop (`action.default_popup` = `pages/menu.html?popup=1`; geen `action.onClicked`) en als pagina in de kiosktab (`pages/menu.html?return=<url>`: tik-gebaar, sneltoets `commands.open-menu`, of `#import` na de generator). Eén code (`menu.js`); de pagina-vorm sluit met *Sluiten* of na 3 min zonder aanraking (altijd `toStart` via de sw, sinds 1.6.3). *QR scannen* in de pop-down opent `menu.html?scan=1` in een tabblad, met een eenmalige PIN-pas (`storage.session.menuPass`, 15 s).
Storingsscherm (`pages/storing.html?reason=<tekst>&since=<epoch ms>`): toont melding, knop *Menu* (`menu.html?return=…`, zelfde PIN-flow), `online` → `{t:'online'}`.

## 3. Alarms (service worker, namen vast)

`nightly` (dagelijks op `nightly`-tijd), `idle` (vangnet idle-reset, elke minuut), `config` (`configRefreshMin`), `update`
(dagelijks + na 15 min zonder aanraking), `recover` (volgende herstelpoging), `reload-store` (storingsscherm opnieuw na 5 min).

## 4. Generator ↔ extensie

**Generator → extensie** (`chrome.runtime.sendMessage(<extensie-id>, msg)`, `externally_connectable`:
GitHub Pages, `qr.vandonselaar.nl`, localhost):

| `t` | Velden | Antwoord |
|---|---|---|
| `ping` | – | `{ok, version, id}` (generator weet dan dat de extensie er is) |
| `ping` | – | `{ok, version, id, hasPin}` (`hasPin` sinds 1.3.0: de generator toont dan eerst een PIN-scherm) |
| `checkPin` (1.3.0) | `pin` | Zonder PIN op de extensie: `{ok:true, noPin:true}`. Goed: `{ok:true, token}` (tijdelijk bewijs, 2 uur). Fout: `{ok:false, wrong:true, attemptsLeft}` of `{ok:false, locked:true, seconds}` (zelfde lockout als `AK.pin.check` in het menu). **PIN en hash gaan nooit naar de generator.** |
| `openSiteSettings` (1.3.0) | `token` (verplicht als er een PIN is) | De sw zoekt de sitetab (kiosktab, anders een tab op de site-origin; is die er niet: opent hij de aanmeldsite en antwoordt `{ok:false, error:'geen-tab', opened:true}`), draait in de MAIN-wereld `SW.openSettingsInPage` (`Blazor.navigateTo('/Settings')`, alleen navigeren) en maakt de tab actief. `{ok:true}` of `{ok:false, error}` (`niet-ingelogd`, `geen-licentie`, `geen-pagina`, `geen-tab`); zonder geldig token `{ok:false, needPin:true}` |
| `showSite` (na 1.3.0) | `token` (verplicht als er een PIN is) | Haalt de sitetab naar voren (ook als die op de inlogpagina staat); is er geen sitetab, dan opent de sw de aanmeldsite. `{ok:true, opened?}` of `{ok:false, needPin:true}` |
| `showPortrait` (1.3.1) | `token` (verplicht als er een PIN is), `avail:{w,h,left,top}` (`screen.avail*` van de generator), sinds 1.7.0 `orient:'landscape'\|'portrait'` (standaard staand) en `resize:true` (alleen een open venster aanpassen, anders `{ok:false, error:'geen-venster'}`) | Verhuist het bestaande kiosktabblad (zelfde tab-id) met `chrome.windows.create({tabId, type:'popup', …})` naar een venster van 10:16 (staand) of 16:10 (liggend): ±90% van `avail.h`, of van `avail.w` als de breedte niet past, gecentreerd (`SW.portraitBounds`). Geen `chrome.system.display`, geen nieuwe permissies. `storage.session.portrait = {windowId, from}`. Al open: venster wordt opnieuw gemaat. `{ok:true, orient, width, height}`, `{ok:false, error:'geen-tab'}` of `{ok:false, needPin:true}` |
| `endPortrait` (1.3.1) | `token` | Verhuist de kiosktab terug (`tabs.move`) naar het oorspronkelijke of een ander normaal venster, anders een nieuw venster. `{ok:true}` (`noop:true` als er geen staand venster was) of `{ok:false, needPin:true}`. Sluit de gebruiker het staande venster zelf, dan sluit de tab mee: `tabs.onRemoved` ruimt `portrait` op en de gewone bewaking opent de kiosktab opnieuw (bij `autoOpen`), dus er is altijd één kiosktab |
| `getSiteSettings` (1.3.0) | `token` (verplicht als er een PIN is) | Zie hieronder. Zonder geldig token: `{ok:false, needPin:true, error}` |
| `applyConfig` | `config` (JSON-object, schema 1) **of** `text` (AK1/JSON/link) | `{ok:true, pending:true}`; of `{ok:false, error}` als `validate` faalt |

Config-sleutel `hideSite` (1.3.2): lijst met `qr`, `time`, `doctor`, `room`, `contact` (onderdelen van de aanmeldsite die op de tablet verborgen worden); `validate` weigert andere waarden, een config zonder de sleutel blijft geldig. Geen nieuw bericht en geen nieuwe permissie.

`applyConfig` past **niets** toe: sw valideert, bewaart `pendingImport`, opent `pages/menu.html#import` in de kiosktab (vergrendelde opstelling) of anders in een nieuw tabblad (de generator blijft open); daar
vraagt de extensie de PIN en toont wat er verandert (`AK.config.validate` → patch/ignored) en past dan toe. Zonder PIN-hash in de
bestaande config én in het document vraagt het menu een nieuwe PIN.

`ping` staat hierboven al; de oude regel is vervangen.

**`getSiteSettings` (alleen lezen).** De sw zoekt de tab van de aanmeldsite (kiosktab, anders een tab op die origin) en draait in de MAIN-wereld
`SW.readSiteInPage` (`chrome.scripting.executeScript`, geen nieuwe host-toestemming). Die leest localStorage `BearerToken`, `WrappedToken`, `Location`,
`Administration`, `Licence` (alleen naam), `Colors`, en uit de JWT in `BearerToken` (in de pagina gedecodeerd) alleen één claim `preferred_username` (anders `upn`, anders `email`; max. 200 tekens, moet op een e-mailadres lijken), haalt `Api` uit `/appsettings.json` en doet **één GET** `<Api>/settings/all` met headers
`Authorization: Bearer …` en `wrappedtoken: …` (zoals `MainActivity.fetchSiteSettings`). **Nooit POST/PUT** (een POST overschrijft het hele object);
tokens worden niet gelogd en niet doorgegeven. Antwoord:
`{ok:true, location:{id,name}|null, administration, licence, user (gebruikersnaam of leeg; nooit het token of andere claims), colors, settings:{color, logo (base64 PNG), before, after, widCheck, useQrCode,
showAppointmentTime, showDoctorName, showRoomName, showContactInfo, secondsOnScreen}, welcome:{locationName, message}|null}` (welkomstbericht van de
gekozen locatie), of `{ok:false, error}` met `error` = `geen-tab` (aanmeldsite niet open), `inlogpagina` (de tab staat op de inlogpagina van Microsoft; de sw herkent die als kiosktab, ook al is het adres niet leesbaar), `niet-ingelogd`, `geen-licentie`, `geen-adres`,
`http-<n>`, `fout`. Bij de drie eerste melden menu en generator: ‘Log in op de aanmeldsite en kies licentie en locatie’.

**Extensie → generator** (knop *Openen in generator* in het menu): opent `<generator-url>#ak=<AK1-tekst>`; de generator leest bij laden `location.hash`
`#ak=` (zelfde parser als *Instellingen importeren*). Generator-url staat in `AK.config` niet vast; het menu gebruikt
`https://jobvandonselaar.github.io/aanmeldkiosk/qr/` (S2/S3 stemmen af als dat verandert).

**Menu → Nu bijwerken (1.3.0, geen bericht aan de sw):** het menu (Info) vraagt `chrome.management.getSelf()` (geen `management`-recht nodig). `installType === 'development'`
(uitgepakt): knop *Herladen vanaf schijf* → logregel + `chrome.runtime.reload()`; daarna start `onInstalled` → `boot` → `ensureKioskTab`. Anders (Web Store): `chrome.runtime.requestUpdateCheck()`;
`update_available` → logregel + `reload()`, `no_update` → ‘Je hebt de nieuwste versie’, `throttled` → ‘Even later opnieuw proberen’. De oude actie `checkUpdate` (met `updateUrl`) blijft.

## 4b. Aanmeldsite altijd open en eerste start (1.3.0)

- `ensureKioskTab` (bij installatie, bij het starten van Chrome (na 2 s, zodat herstelde tabs er zijn), en elke minuut in `tick` als er geen kiosktab is) opent
  de aanmeldsite als `autoOpenOn(cfg)` geldt, óók als het venster niet schermvullend is. Bestaat er al een tab op de site-origin, dan wordt die gebruikt.
  Anders: nieuw tabblad op de achtergrond (nieuw venster als Chrome geen venster heeft; op de voorgrond zolang er nog geen PIN is).
- Sluit de gebruiker de kiosktab, dan opent `tabs.onRemoved` hem na 0,5 s opnieuw (zolang `autoOpenOn`). Andere tabs blijven bruikbaar; alleen
  in de vergrendelde (schermvullende) stand worden ze gesloten, zoals voorheen.
- Eerste start zonder PIN: de tab opent het menu (`startTarget`); na het opslaan van de eerste PIN opent het menu de generator in een tabblad
  (`GENERATOR_URL`) en laadt de kiosktab de aanmeldsite.

## 5. Geen native host meer

Sinds 1.0.2 praat de extensie niet meer met een native host (`nativeMessaging` is uit het manifest). *Chrome herstarten* sluit alle vensters;
de watchdog (`windows\watchdog.ps1`) start Chrome opnieuw. De kiosk verlaten en de tablet herstarten gaat via Windows (Ctrl+Alt+Del).

## 6. Bouwuitvoer `gen/` (door `bouw.ps1`, niet in git)

| Bestand | Inhoud |
|---|---|
| `gen/pagecfg.js` | kopie van `docs/qr/kiosk/pagecfg.js` (`akPageCfg.buildPageCfg(config, files)`) |
| `gen/files.json` | `{base, brand, fit, theme:{premium,modern,contrast,compact}, talen}`: invoer van `buildPageCfg` |
| `gen/page.js` | enhancer + birthday, `__CFG__` vervangen door `window.__akCfg` |
| `gen/jsQR.js` | QR-decoder voor *QR-code scannen* in het menu (`<script src="../gen/jsQR.js">`, global `jsQR`) |

Direct gebruik na `bouw.ps1`: de map `chrome-extensie/` zelf laden als uitgepakte extensie. De zip in `dist\chrome\` bevat dezelfde bestanden zonder `test/`.

## 7. Overig

- Sneltoets: `commands.open-menu` (Ctrl+Shift+K) → hetzelfde als `openMenu {how:'key'}`: opent het menu als pagina.
- Logregels: Nederlands, kort; schrijven met `AK.log.add`. Geen wachtwoorden of PIN in het logboek.
- Test zonder Chrome: `node chrome-extensie/test/config.test.js` en (na `bouw.ps1`) `node chrome-extensie/test/gen.test.js`.

## Eerste start (na 1.3.0)

Sinds 1.6.1: menu → sw: `{t:'firstStart'}` (na de eerste PIN): alleen `state.setup='done'`; het menu blijft open.
Menu → sw: `{t:'openGenerator', ak}`: een generatortoken en `<generator>#ak=<AK1>&tok=…`: in de kiosktab zelf als de kioskstand
vergrendeld is, anders in een nieuw tabblad (de kiosktab gaat terug naar `cfg.url`).
Menu → sw: `{t:'setFullscreen', on}` / `{t:'getFullscreen'}`: `storage.local.fullscreen`; aan = het venster van de kiosktab
`state:'fullscreen'` (bij `boot`, en in `tick` na een minuut zonder aanraking); uit = `maximized`.
`setupReady` hieronder doet alleen nog iets bij een oude stand `setup='login'|'qr'` van vóór 1.6.0.
Contentscript → sw: `{t:'setupReady'}` (alleen kiosktab, alleen ja/nee, geen tokens): één keer `state.setup='done'`, een generatortoken (zoals `checkPin`, 2 uur) en een nieuw tabblad
`<generator>#tok=<32 hex>`. De generator haalt `#tok=` meteen uit de url, bewaart het in sessionStorage en slaat de PIN-poort over. Testhaak: `storage.local.testGen` (alleen met TEST_OVERRIDE, alleen localhost).

## Direct toepassen en ongedaan maken (na 1.3.0)

`applyConfig` mét geldig `token` (PIN in de generator gecontroleerd): de sw valideert en past toe (bron `generator`), bewaart de vorige lokale config één stap in `storage.local.prevCfg`, en laat de sitetab (kiosktab) herladen en actief worden (staat de kiosktab op het menu of is er geen: die gaat/komt naar de site; altijd één sitetab).
Antwoord `{ok:true, applied:true, changes:[…], ignored:[…], canUndo}`. Zonder (geldig) token het oude pad: `pendingImport` + menu `#import`, antwoord `{ok:true, pending:true}`.
`undoConfig` `{token}`: zet `prevCfg` terug (`{ok:true, undone:true}`); zonder token `{ok:false, needPin:true}`.

## Eerste start: twee routes (1.3.0 t/m 1.4.x, vervallen in 1.6.0)

Vervallen: het menu heeft geen `s-start` meer; de eerste start vraagt meteen een PIN (zie hierboven). Oude beschrijving: menu `s-start`: *Deze computer instellen* (PIN → `firstStart {mode:'pc'}`, `state.setup='login'`) of *Instel-QR-code scannen* (`firstStart {mode:'qr'}`, `state.setup='qr'`).
QR-route: bevat het document een PIN-hash, dan wordt het direct toegepast (bron `qr`); anders eerst een PIN kiezen en dan toepassen met die hash. Geen menu, geen vergelijking. `hello` geeft `setup:'login'|'qr'|false`; bij `qr` toont het balkje "…de locatie waar deze tablet staat" en opent `setupReady` de generator niet. Testhaak: `window.akFirstQr(doc)` op de menupagina (in plaats van de camera).

`getPinHash` `{token}` (na 1.3.0): `{ok:true, hash}` (de PBKDF2-hash van de PIN, nooit de PIN; leeg zonder PIN); zonder geldig token `{ok:false, needPin:true}`. De generator gebruikt de hash als standaard Beheer-PIN in de instel-QR.
