# Berichtenafspraken (contract)

Vaste afspraken tussen service worker (sw.js, S1), contentscripts en beheerpagina's (S2), de
generator en de native host (S3). Wie hiervan afwijkt, past eerst dit bestand aan (en meldt dat aan de
andere sessies). Taal van gebruikersteksten: Nederlands; sleutels en berichttypes: zoals hieronder.

Algemeen: elk bericht is een object met `t` (type). Antwoorden zijn objecten met `ok: true|false`
(bij `false` ook `error`: korte tekst). Berichten gaan via `chrome.runtime.sendMessage` (naar de service
worker) of `chrome.tabs.sendMessage` (naar één tab). De service worker antwoordt altijd, ook als hij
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
| `pendingImport` | `{doc, source, at}` wacht op PIN in beheer (§4) | sw schrijft, beheer wist |

`chrome.storage.session` mag voor vluchtige dingen (heartbeat-tijden per tab), niets dat bij een herstart nodig is.

## 1. Contentscript → service worker

Contentscript `content/kiosk.js` (isolated world) loopt op alle https-pagina's en localhost; het doet
niets tot de service worker bevestigt dat deze tab de kiosktab is.

| `t` | Extra velden | Antwoord | Betekenis |
|---|---|---|---|
| `hello` | `url`, `top` (bool, alleen frame 0) | `{ok, kiosk:bool, tabId, cfg:{errorSelector, idleRefreshMin, cultureGuard, hold:bool}}` | Eerste bericht na laden. `kiosk:true` als de tab op de origin van `url` uit de config staat en het de hoofdtab is. `hold:true` = beheer is open / pauze: monitor niet starten. |
| `heartbeat` | `ts`, `touches` (aantal aanrakingen sinds vorige) | `{ok}` | Elke 10 s. Ontbreekt > 30 s → sw herlaadt de tab (vastgelopen renderer). |
| `touch` | – | `{ok}` | Eerste aanraking na ≥ 1 s rust (reset de idle-timer). Ook toegestaan vanaf eigen pagina's (§2). `heartbeat.touches > 0` telt ook als aanraking. |
| `error` | `kind` (`blazor`\|`conn`\|`selector`), `detail` (tekst, ≤ 200) | `{ok}` | Foutmonitor ziet een storing. Sw start of vervolgt de herstelladder. |
| `healthy` | – | `{ok}` | Foutmonitor ziet geen storing meer (herstel geslaagd; zet de ladder terug na rust). |
| `online` | – | `{ok}` | `online`-event: sw herlaadt de tab. |
| `openMenu` | `how` (`tap`\|`hold`\|`key`) | `{ok}` | Tik-gebaar herkend. Sw navigeert deze tab naar `pages/beheer.html?return=<url>` (PIN staat op die pagina). |
| `siteWarning` | `on` (bool), `reason` | `{ok}` | Vangnet sitewijziging uit `enhancer.js`: aanpassingen tijdelijk uit. |
| `getLoginUser` | – | `{ok, user}` | Alleen `content/loginuser.js` op `login.microsoftonline.com`; `user` = `loginUser` uit de config (nooit een wachtwoord). Daarna: `window.__akLoginUser = user; window.__akLoginFillRun()`. |

Service worker → contentscript (`chrome.tabs.sendMessage(tabId, …)`): `{t:'reload'}` (alleen als de sw de tab niet zelf kan
herladen), `{t:'cfg', cfg:{…}}` (zelfde vorm als bij `hello`, na een config-wijziging), `{t:'hold', on:bool}`.

**Injectie van het paginascript** doet de service worker (`AK.page.inject`) bij `webNavigation.onCommitted`/`onDOMContentLoaded`
voor de kiosktab: eerst `window.__akCfg = <paginaconfig>` in de MAIN-wereld, dan `gen/page.js`. Contentscripts doen dit niet.
Het pagina-script (`enhancer.js`) praat niet met de extensie; het tik-gebaar in de pagina zelf is `content/kiosk.js`.

## 2. Pagina's (beheer, storing) → service worker

`t:'action'` met `a` en eventuele velden. De pagina vraagt eerst zelf de PIN (`AK.pin.check`); de sw vertrouwt een
beheerpagina (afzender = eigen extensie-origin, `sender.url` begint met `chrome.runtime.getURL('pages/')`).

| `a` | Velden | Doet |
|---|---|---|
| `reload` | – | kiosktab herladen |
| `clearCache` | – | cache wissen + herladen |
| `clearSite` | – | sitegegevens wissen (bewaart/terugzet licentiesleutels) + herladen |
| `clearAll` | – | alles wissen incl. inlog van de site (na bevestiging in de UI) |
| `toStart` | – | tab naar het startadres |
| `original` | `min` (10) | tijdelijk originele weergave (aanpassingen uit), daarna automatisch terug |
| `siteMenu` | – | menu van de aanmeldsite openen (zoals de app) |
| `leaveKiosk` | – | native host `{cmd:'pause', min:10}` (§5), dan Chrome sluiten. Antwoord `{ok:false, error:'geen host'}` als de host ontbreekt; beheer verbergt de knop als `hostAvailable` onwaar is. |
| `restartChrome` / `restartTablet` | – | native host (§5) |
| `adjustmentsOn` | – | aanpassingen weer aan na ‘aanpassingen tijdelijk uit’ (vangnet `siteWarning`) of na tijdelijke originele weergave; herlaadt |
| `applyConfig` | – | gebruikt na `apply`: sw past nieuwe config toe (herlaadt, alarms opnieuw). Mag ook vervallen als sw op `storage.onChanged` reageert. |
| `checkUpdate` | – | `chrome-version.json` ophalen; antwoord `{ok, current, latest, url, newer:bool}`. Zonder `updateUrl` (standaard): `{ok:true, disabled:true, current, newer:false}`; beheer meldt dan dat de store bijwerkt |

Overige berichten van eigen pagina's (`pages/*`, geen contentscripts): `{t:'touch'}` (beheer/storingsscherm: aanraking; zonder aanraking gaat de
sw na 15 min beheer terug naar start), `{t:'online'}` (netwerk terug), `{t:'retry', source:'auto'|'knop'}` (storingsscherm: opnieuw proberen; `auto` wordt pas na de
aftelling uitgevoerd, antwoord dan `{ok, wait:true}`).
Verder: `{t:'getState'}` → `{ok, state, host:bool, hostMode, version, kioskTabId, locked:bool, cfgSummary:{name, url, profile, hasPin, loginUser, configUrl, original, managedKeys}}`;
`{t:'ping'}` → `{ok, version}` (intern; de generator krijgt via de externe `ping` ook `id`).
Beheer opent met `pages/beheer.html?return=<url>` (terug naar de kiosk na sluiten) of `#welkom` (eerste start) of `#import` (§4).
Beheer sluiten = `{t:'action', a:'toStart'}`-achtig: tab terug naar `return` (of het startadres).
Storingsscherm (`pages/storing.html?reason=<tekst>&since=<epoch ms>`): toont melding, knop *Beheer* (zelfde PIN-flow), `online` → `{t:'online'}`.

## 3. Alarms (service worker, namen vast)

`nightly` (dagelijks op `nightly`-tijd), `idle` (vangnet idle-reset, elke minuut), `config` (`configRefreshMin`), `update`
(dagelijks + na 15 min zonder aanraking), `recover` (volgende herstelpoging), `reload-store` (storingsscherm opnieuw na 5 min).

## 4. Generator ↔ extensie

**Generator → extensie** (`chrome.runtime.sendMessage(<extensie-id>, msg)`, `externally_connectable`:
GitHub Pages, `qr.vandonselaar.nl`, localhost):

| `t` | Velden | Antwoord |
|---|---|---|
| `ping` | – | `{ok, version, id}` (generator weet dan dat de extensie er is) |
| `applyConfig` | `config` (JSON-object, schema 1) **of** `text` (AK1/JSON/link) | `{ok:true, pending:true}`; of `{ok:false, error}` als `validate` faalt |

`applyConfig` past **niets** toe: sw valideert, bewaart `pendingImport`, opent `pages/beheer.html#import` in de kiosktab (vergrendelde opstelling) of anders in een nieuw tabblad (de generator blijft open); daar
vraagt de extensie de PIN en toont wat er verandert (`AK.config.validate` → patch/ignored) en past dan toe. Zonder PIN-hash in de
bestaande config én in het document vraagt beheer een nieuwe PIN.

**Extensie → generator** (knop *Openen in generator* in beheer): opent `<generator-url>#ak=<AK1-tekst>`; de generator leest bij laden `location.hash`
`#ak=` (zelfde parser als *Instellingen importeren*). Generator-url staat in `AK.config` niet vast; beheer gebruikt
`https://jobvandonselaar.github.io/aanmeldkiosk/qr/` (S2/S3 stemmen af als dat verandert).

## 5. Native host (`nl.aanmeldkiosk.host`, S3 bouwt hem, S1 roept hem aan)

`chrome.runtime.sendNativeMessage('nl.aanmeldkiosk.host', msg)`, JSON, antwoord altijd `{ok, …}`:

| `cmd` | Velden | Antwoord / effect |
|---|---|---|
| `ping` | – | `{ok:true, version, mode:'streng'\|'normaal'}`; bestaan van de host = `hostAvailable` |
| `pause` | `min` (altijd 10; de host begrenst op ≤ 60) | schrijft `%LOCALAPPDATA%\Aanmeldkiosk\pauze.txt` (eindtijd), sluit Chrome; in strenge stand start de host Verkenner |
| `restartChrome` | – | sluit Chrome; de watchdog start hem binnen ±3 s |
| `restartTablet` | – | `shutdown /r /t 5` |

De host accepteert alleen de extensie-id (`allowed_origins` in `windows/host/kioskhost.json`; dev-id uit de manifest-`key`:
`pkjddnmbfigellnjbcgnklnebobolefg`; store-id `jaifgeppkfmefpojffmgnkamobaebkbj`; beide kunnen in `allowed_origins`, zie handleiding).

## 6. Bouwuitvoer `gen/` (door `bouw.ps1`, niet in git)

| Bestand | Inhoud |
|---|---|
| `gen/pagecfg.js` | kopie van `docs/qr/kiosk/pagecfg.js` (`akPageCfg.buildPageCfg(config, files)`) |
| `gen/files.json` | `{base, brand, fit, theme:{premium,modern,contrast,compact}, talen}`: invoer van `buildPageCfg` |
| `gen/page.js` | enhancer + birthday, `__CFG__` vervangen door `window.__akCfg` |
| `gen/loginfill.js` | `loginfill.js` verpakt in `window.__akLoginFillRun = function(){…}`, gebruikersnaam uit `window.__akLoginUser` |
| `gen/jsQR.js` | QR-decoder voor *importeren via camera* (`<script src="../gen/jsQR.js">`, global `jsQR`) |

Direct gebruik na `bouw.ps1`: de map `chrome-extensie/` zelf laden als uitgepakte extensie. De zip in `dist\chrome\` bevat dezelfde bestanden zonder `test/`.

## 7. Overig

- Sneltoets: `commands.open-menu` (Ctrl+Shift+K) → hetzelfde als `openMenu {how:'key'}`.
- Logregels: Nederlands, kort; schrijven met `AK.log.add`. Geen wachtwoorden of PIN in het logboek.
- Test zonder Chrome: `node chrome-extensie/test/config.test.js` en (na `bouw.ps1`) `node chrome-extensie/test/gen.test.js`.
