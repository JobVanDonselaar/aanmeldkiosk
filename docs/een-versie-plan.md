# Plan: één algemene app + portrait

Intern plan (december 2026, na v1.3.8). Doel: één algemene kioskbrowser zonder iets wat naar de
aanmeldsite verwijst; alles wat site-specifiek is komt na installatie binnen via QR-code of
`.akcfg`. Daarnaast portrait op de tablet en in het tabletvoorbeeld van de generator.

## Beslissingen (gebruiker, 12-12-2026) – gaan vóór de rest van dit plan

1. **QR:** één code; boven 1400 tekens de knop "In twee codes splitsen" (basis + siteprofiel), wizard "Nog een code scannen". Daarboven `.akcfg`.
2. **Naam:** de app blijft **Aanmeldkiosk** (`applicationId` `nl.aanmeldkiosk.app`, huidig icoon).
3. **Profiel-id:** `blazor-aanmelden`; het oude id `aanmeldfunctie` blijft bij import en in MDM geldig.
4. **Setuplinks:** generator schrijft `aanmeldkiosk://`; app leest ook `kioskbrowser://`.
5. **Service-PIN:** weg.
6. **Migratie: direct 1.4.0, geen brugversie 1.3.9** (stap 1 vervalt). Een bijgewerkte tablet zonder
   opgeslagen URL maar met PIN toont "Scan de instel-QR-code"; PIN, inlog en overige instellingen
   blijven. Een opgeslagen oude profielwaarde wordt omgezet naar `blazor-aanmelden`.
7. **Indeling:** één indeling voor beide standen.
8. **Schermstand:** standaard `auto`.
9. **Maat Tab A11+:** 800×1280 / 1280×800 CSS px tot bevestiging via *Info*; één constante.
10. **Generator:** alleen Galaxy Tab A11+.

Versienummers: bouwstappen hogen `versionCode`/`versionName` niet op; dat doet `publiceer-update.ps1`
bij de release van 1.4.0.

Beslist: "altijd scheer- en scherpkam aan" betekent **scherm altijd aan**. Dat zit al in de app
(`FLAG_KEEP_SCREEN_ON`; als device owner ook `STAY_ON_WHILE_PLUGGED_IN`) en blijft standaard aan.

## Kort advies

1. **Eén QR-code is genoeg** voor een gewone praktijkconfiguratie (±1300 tekens, QR versie 26).
   Wordt het meer (eigen teksten in meerdere extra talen, eigen CSS), dan biedt de generator
   **twee codes** aan (basis + siteprofiel) of een `.akcfg`-bestand. Dat werkt al: een import
   overschrijft alleen de sleutels die erin staan.
2. **Siteprofiel blijft in de app**, neutraal benoemd, en staat uit tot een config het aanzet.
   Geen code (JS/CSS) van internet laden.
3. **De app houdt `nl.aanmeldkiosk.app`**, zodat praktijktablets in-place bijwerken. Eerst een
   brugversie (1.3.9) die de huidige standaard-URL en het profiel vast opslaat; daarna 1.4.0
   zonder flavors. `version.json` blijft het updatekanaal.
4. **Portrait**: oriëntatie-instelling (auto/liggend/staand), portrait-regels in het thema, en
   "passend maken" ook op breedte. Generator: schakelaar liggend/staand met tabletmaten.

## 1. Eén QR-code of twee stappen?

Formaat: `AK1:` + base64url(raw deflate(JSON)), byte-modus. Grens in app en generator:
`MAX_QR_CHARS = 2300`. Capaciteit byte-modus: versie 40 = 2953 tekens (L) / 2331 (M).

Nagerekend met een realistische configuratie (URL, gebruikersnaam, PIN-hash, alle
robuustheid- en stijlinstellingen, indeling, achtergrond):

| Inhoud | JSON | AK1 | QR-versie (L) |
|---|---:|---:|---:|
| A. Basis, geen eigen teksten | 932 | 758 | 19 (93×93) |
| B. A + eigen NL/EN-teksten (10 + 9) | 1948 | 1308 | 26 (121×121) |
| C. B + talen de, tr (ingebouwde vertaling) | 1972 | 1327 | 26 |
| D. B + de, tr met eigen teksten | 2852 | 1824 | 31 (141×141) |
| E. B + 4 talen met eigen teksten | 3667 | 2507 | 37: **boven 2300, geweigerd** |
| F. E + 0,6 kB eigen CSS | 4231 | 2716 | 39: geweigerd |
| Alleen basisdeel (URL, login, PIN, kiosk, configUrl) | 360 | 343 | 12 |
| Alleen profieldeel (stijl, teksten, de+tr) | 2314 | 1395 | 27 |

De PIN-hash (±110 tekens) comprimeert niet; teksten wel goed (factor 1,5).

Leesbaarheid: tot ±versie 30 (137 modules) scant de tabletcamera betrouwbaar van een A4-print
of een pc-scherm. Daarboven wordt het lastig (kleine modules, de voorcamera focust slecht).

**Advies:**
- Standaard één code. De generator laat het aantal tekens zien en waarschuwt boven **1400**.
- Boven 1400 tekens: knop **"In twee codes splitsen"**: code 1 = basis (URL, login, PIN,
  kiosk, updates, oriëntatie), code 2 = siteprofiel (stijl, indeling, teksten, talen). Volgorde
  maakt niet uit. De wizard krijgt na een geslaagde scan de knop **"Nog een code scannen"**.
- Boven 2300 tekens (of bij eigen CSS): alleen `.akcfg`-bestand, of `configUrl` (online
  instellingenbestand; die code is gewoon actief, niet slapend). Let op: zo'n bestand bevat de
  PIN-hash; niet in de openbare repo of op Pages zetten.

## 2. Waar blijft de site-specifieke code?

Site-specifiek zijn nu: `PageEnhancer.kt` (tekstvervanging, welkomsttekst, site-menuknop),
`theme/*.css`, `birthday.js`, geslachtsfilter, culture guard (`MainActivity.cultureGuardJs`),
"Site-beheer openen" (`/Maintenance/Info`), de licentie-/locatieback-up bij *Sitegegevens wissen*
(`MainActivity` ±r. 1521) en de lijst `SiteTexts.kt`.

| | (a) In de app, neutraal profiel | (b) Profiel (JS/CSS) downloaden van URL |
|---|---|---|
| Veiligheid | Code is ondertekend met de APK-sleutel | Server of DNS gehackt = eigen code in een pagina met Microsoft-login |
| Play Protect | Geen verschil met nu | Dynamisch code laden is een bekende risico-indicator |
| Werkt zonder netwerk | Ja | Niet bij eerste start |
| Onderhoud | Fix = nieuwe APK (zoals nu) | Fix zonder APK, maar twee versies die moeten passen |
| Merkregel | Ok als id, labels en teksten neutraal zijn | Ok |
| Past in QR | Ja (alleen de schakelaar) | Thema alleen al ±15 kB: nooit in een QR |

**Advies: (a).** Het profiel blijft in de APK maar:
- krijgt een neutraal id (voorstel `profile: "blazor-aanmelden"`, open vraag 3); het oude id
  wordt bij import stil geaccepteerd, zodat bestaande QR-codes blijven werken;
- staat standaard **uit** (`geen`) en gaat alleen aan via QR, `.akcfg`, online bestand of MDM;
- is niet kiesbaar in de wizard en staat in Instellingen alleen als regel "Siteprofiel: actief"
  met een knop *Uitzetten*;
- geen tekst in de UI die naar de aanmeldsite verwijst ("pagina", "website", niet de productnaam);
- de licentieback-up, culture guard, site-menu en welkomstlogica draaien alleen met profiel aan.

Optioneel later: eigen **CSS** (geen JS) uit het online bestand blijft mogelijk via `customCss`.

## 3. Migratie van bestaande tablets

**`applicationId` = `nl.aanmeldkiosk.app`** (de huidige praktijk-app). Zelfde pakket + sleutel
= in-place update via de bestaande updater; PIN, inlog, cookies en Microsoft-sessie blijven.

Probleem: de URL en het profiel worden nu **niet opgeslagen** als ze op de standaard staan
(`KioskPrefs.url` en `siteProfile` vallen terug op `BuildConfig`). Zonder standaardwaarden in
1.4.0 zou een bijgewerkte tablet zonder adres en zonder profiel starten.

Oplossing in twee releases:
1. **v1.3.9 (brug, nog met flavors):** schrijft bij start en bij `MY_PACKAGE_REPLACED` de
   effectieve `url` en `siteProfile` vast in de prefs. Publiceren; elke tablet moet 1.3.9 één
   keer gestart hebben (Info/herstellogboek toont de versie).
2. **v1.4.0 (één app):** geen standaard-URL. Is de app al ingericht (PIN aanwezig) maar ontbreekt
   de URL toch, dan toont hij het scherm "Scan de instel-QR-code" in plaats van de wizard.
   Een oude profielwaarde wordt omgezet naar het nieuwe id.

Overige punten:
- **Updater:** de ene app blijft op `version.json` kijken. `Updater.kt` kiest nu de APK op
  flavor-naam; dat wordt "de enige APK". `version-algemeen.json` blijft staan op 1.3.8 (bevriezen).
  Tablets met `nl.aanmeldkiosk.kiosk` (als die er zijn) moeten de nieuwe app installeren, de
  oude verwijderen en de QR opnieuw scannen; Android kan niet over pakketten heen bijwerken.
- **Setuplinks:** de app accepteert beide schema's (`aanmeldkiosk://` en `kioskbrowser://`);
  de generator schrijft er één (open vraag 4).
- **Service-PIN** (`masterPin`, alleen praktijk-flavor): in een app voor iedereen is dat een
  achterdeur van de bouwer. Voorstel: weg (open vraag 5).
- **Naam en icoon:** het launcherlabel mag veranderen zonder gevolgen voor de update. Voorstel:
  **Kioskbrowser**, huidig icoon houden (open vraag 2).
- **Device owner** blijft werken (zelfde pakket en receiver).

## 4. Wat valt weg of verandert

| Onderdeel | Verandering |
|---|---|
| `app/build.gradle.kts` | Flavors weg; één `applicationId`, `app_name`; `DEFAULT_URL`, `DEFAULT_SITE_PROFILE`, `UPDATE_JSON_NAME`, `SETUP_SCHEME` en service-PIN-velden weg of vast |
| `publiceer-update.ps1` | Eén APK + `version.json`; `version-algemeen.json` niet meer schrijven |
| `WizardActivity` | Welkom: **"Scan instel-QR-code"** als hoofdknop, "Handmatig instellen" als tweede. Handmatig: URL (leeg, geen keuze "standaard"), PIN, kiosk, startscherm, scherm aan, oriëntatie, updates, camera. Stappen *Weergave* en *Geslacht* alleen als een QR het profiel aanzette |
| `SettingsActivity` | Profielkeuze weg (alleen regel + *Uitzetten*); secties stijl, teksten, talen, geslacht, geboortedatum, extra robuuste werking, indeling/achtergrond, noodknop *Origineel* alleen met profiel; nieuwe instelling *Schermstand* |
| `KioskPrefs` / `KioskConfig` | Geen `BuildConfig`-standaarden; nieuw profiel-id + alias; nieuwe sleutel `orientation` |
| `ManagedConfig` + `app_restrictions.xml` | `site_profile` met nieuw id (oud blijft geldig); nieuw `orientation`; beschrijvingen neutraal |
| `strings.xml` | Neutrale teksten; productnaam weg |
| `MainActivity` | Menu "Site-beheer openen" en licentieback-up alleen met profiel; oriëntatie toepassen |
| `PinGuard.kt` | Service-PIN weg (als open vraag 5 zo uitvalt) |
| Generator | Profielkeuze heet neutraal; URL blijft vooraf ingevuld (uitzondering merkregel); schema; splitsen in twee codes |
| README / `technisch.md` | Eén app, installatie = APK + QR scannen; migratie 1.3.9 → 1.4.0; varianten-tabel weg; `orientation` |

Blijft generiek in de app: kioskmodus/lock task, startscherm, device owner, scherm aan
(`FLAG_KEEP_SCREEN_ON`, als device owner `STAY_ON_WHILE_PLUGGED_IN`), automatisch herstel
(foutselector `#blazor-error-ui` is Blazor-algemeen), nachtelijk onderhoud, camera toestaan,
toetsenbordhulp, gebruikersnaam op de Microsoft-inlogpagina, eigen CSS, import/export, updates.

## 5. Portrait in de app

Nu: geen `screenOrientation` en geen `requestedOrientation`; de app volgt de systeemrotatie.
`MainActivity` vangt `orientation|screenSize` zelf af (geen herstart, WebView past zich aan).
Het thema is op liggend gebouwd: `premium.css` heeft alleen `orientation: landscape`-regels,
`base.css` werkt vooral met hoogte (`vh`), *passend maken* zoomt `#app` alleen op hoogte.

Wijzigingen:
- **Instelling `orientation`**: `auto` (standaard, gedrag als nu) / `landscape` / `portrait`,
  in config, MDM, wizard en Instellingen. Toepassen met `requestedOrientation`
  `SENSOR_LANDSCAPE` / `SENSOR_PORTRAIT` (180° draaien mag, handig bij een standaard met kabel
  boven of onder). Ook voor `SettingsActivity`, `WizardActivity`, `SetupActivity`.
- **Thema:** portrait-regels in `base.css` en `premium.css` (en de andere stijlen nalopen):
  tegel over de volle breedte, logo erboven, knoppen onder elkaar, grotere chips. Doelmaat
  **800×1280 CSS px** (Tab A11+ staand, zie hieronder); controle ook op 1280×800.
- **Passend maken** (`PageEnhancer`): ook verkleinen als de inhoud breder is dan het scherm.
- **Indeling** (`layout`): één set voor beide standen (open vraag 7).
- QR-scanner staat al op `setOrientationLocked(false)`; de wizard heeft al een smalle opmaak.

### Doeltablet: Samsung Galaxy Tab A11+ (11")

De praktijk levert standaard de Galaxy Tab A11+ (SM-X230 Wi-Fi, SM-X236 5G). Er is dus geen sprake
van full HD 1080×1920.

| | Waarde | Bron |
|---|---|---|
| Scherm | 11,0", 1920×1200 px (WUXGA, 16:10), 90 Hz; staand 1200×1920 | Samsung-productpagina's, GSMArena |
| Pixeldichtheid | ±206 ppi | GSMArena (bij de gelijke voorganger Tab A9+); zelf nagerekend |
| Android | Android 16, One UI 8 (bij levering); tot 7 grote Android-updates | GSMArena, Samsung-handleiding "Android 16" |
| WebView | Android System WebView, via de Play Store bijgewerkt (zelfde versie als Chrome stable) | Android-standaard; app toont het in *Info* |
| Density / CSS-viewport | **Niet officieel gepubliceerd.** Verwacht: 240 dpi (DPR 1,5) = **1280×800 CSS px**, staand **800×1280** | Afgeleid: 1920/1,5 × 1200/1,5; gangbaar bij 11"-WUXGA-tablets van Samsung |

Kanttekeningen:
- De dp-maat hangt af van *Instellingen > Scherm > Schermzoom*. Een stap kleiner of groter
  verandert de DPR, en daarmee de CSS-maat.
- Met kioskmodus en volledig scherm krijgt de pagina het hele scherm. Zijn status- en navigatiebalk
  zichtbaar, dan valt er ±70 dp van de hoogte af: staand ±800×1210.
- Bevestigen: beheermenu > *Info* op een echte Tab A11+ toont "… CSS px @ …x" en de
  WebView-versie (open vraag 9).

Bronnen:
[Samsung Galaxy Tab A11+ (SM-X230)](https://www.samsung.com/ph/tablets/galaxy-tab-a/galaxy-tab-a11-plus-gray-128gb-sm-x230nzaaxtc/),
[Samsung Galaxy Tab A11+ 5G (SM-X236)](https://www.samsung.com/uk/tablets/galaxy-tab-a/galaxy-tab-a11-plus-grey-256gb-5g-sm-x236bzapeub/),
[GSMArena Tab A11+](https://m.gsmarena.com/samsung_galaxy_tab_a11+-ampp-14192.php),
[GSMArena Tab A9+](https://www.gsmarena.com/samsung_galaxy_tab_a9+-12617.php).

## 6. Portrait in de generator

Nu staat 1280×800 vast in `docs/qr/index.html` (`#pv`, `fitPreview`, `pvFit`, `edMark`
(`s = width/1280`), `pvInfo`).

- Schakelaar **Liggend / Staand** boven het voorbeeld. Standaardmaat: **Galaxy Tab A11+,
  1280×800 CSS px** (staand 800×1280); `pvInfo` toont bijv. "Galaxy Tab A11+, staand (800 × 1280)".
  Maak de maat één constante, zodat hij na de controle via *Info* (open vraag 9) in één regel
  aan te passen is. Andere maten zijn niet nodig (open vraag 10).
  Keuze bewaren in `localStorage`; staat `orientation` in de config op staand, dan begint het
  voorbeeld staand.
- Schaal: één paar variabelen `PV_W`/`PV_H` overal in plaats van 1280/800/1,6. Op 1920×1080
  (Chrome-viewport ±1920×950) is staand ±430×690 px (schaal ±0,54), liggend zoals nu: leesbaar. Het voorbeeldvak
  mag in staand smaller worden, zodat het formulier meer ruimte krijgt.
- Tabs, bewerkpopups en resize-greep rekenen met dezelfde schaal; nalopen of popups niet buiten
  het smalle scherm vallen.
- `docs/qr/preview/*.css` zijn kopieën van `app/src/main/assets/theme/*.css` (nu gelijk). Voorstel:
  één bron, zoals `talen.json` (assets uit `docs/qr/preview` laten lezen), anders bij elke
  themawijziging beide bijwerken.
- Veld **Schermstand** (auto/liggend/staand) in het formulier (sleutel `orientation`).
- Teller van het aantal tekens bij de QR met de waarschuwing en de knop "In twee codes splitsen"
  (zie 1).
- E2E-controle zoals in `AGENTS.md`, in beide standen; screenshots.

## 7. Volgorde van bouwen

Versienummers: parallelle stappen hogen `versionCode`/`versionName` **niet** op (zelfde regel in
`build.gradle.kts`); dat doet `publiceer-update.ps1` bij publiceren. Uitzondering op de
AGENTS-regel, door de regisseur te bevestigen. README/`technisch.md` alleen in stap 6 (en stap 1
via release notes), om botsingen te voorkomen; elke stap zet zijn docs-punten in de notitiemap.

| Stap | Inhoud | Bestanden | Na / tegelijk met |
|---|---|---|---|
| 0 | Open vragen beantwoorden | – | eerst |
| 1 | **Brug 1.3.9**: URL en profiel vast opslaan | `KioskPrefs.kt`, `BootReceiver.kt`, `MainActivity.kt` (alleen aanroep in `onCreate`) | tegelijk met 3 en 5; publiceren vóór 2 |
| 2 | **Eén app** (zie hoofdstuk 3 en 4) | `build.gradle.kts`, `AndroidManifest.xml`, `publiceer-update.ps1`, `KioskPrefs.kt`, `KioskConfig.kt`, `ManagedConfig.kt`, `ConfigQr.kt`, `SetupActivity.kt`, `Updater.kt`, `PinGuard.kt`, `WizardActivity.kt`, `SettingsActivity.kt`, `MainActivity.kt`, `strings.xml`, `app_restrictions.xml` | na 1 (gemerged); tegelijk met 3 en 5 |
| 3 | **Portrait-thema + passend maken** | `assets/theme/*.css`, `docs/qr/preview/*.css`, `PageEnhancer.kt` | tegelijk met 1, 2, 5 |
| 4 | **Instelling schermstand** | `KioskPrefs.kt`, `KioskConfig.kt`, `ManagedConfig.kt`, `MainActivity.kt`, `SettingsActivity.kt`, `WizardActivity.kt`, `SetupActivity.kt`, `strings.xml`, `app_restrictions.xml` | na 2 |
| 5 | **Generator**: liggend/staand, maten, veld schermstand, neutrale profielnaam, schema, tekenteller + twee codes | `docs/qr/index.html` | tegelijk met 1–4 (sleutel `orientation` en profiel-id staan vast in dit plan) |
| 6 | **Docs**: README en `technisch.md` voor één app, migratie, portrait | `README.md`, `docs/technisch.md` | na 2–5 |
| 7 | **Release 1.4.0** + controle op een testtablet (staand en liggend, update vanaf 1.3.9) | – | na 6, eerst vragen |

Controle per app-stap: `.\gradlew.bat assembleRelease`. Stap 3 testen in het generatorvoorbeeld op
800×1280 en 1280×800 (nepsite), niet op de echte aanmeldsite.

## Open vragen voor de gebruiker

1. **Eén code of twee?** (a) één code, met splitsen in twee codes als het te groot wordt;
   (b) altijd twee codes (basis + siteprofiel); (c) basis-code met online bestand. *Voorkeur: (a).*
2. **Naam van de app:** (a) Kioskbrowser; (b) Aanmeldkiosk houden; (c) andere naam.
   *Voorkeur: (a).*
3. **Profiel-id in de config:** (a) `blazor-aanmelden`; (b) iets anders neutraals (bijv.
   `wachtkamer`). *Voorkeur: (a).* Het oude id blijft in elk geval werken.
4. **Schema van setuplinks:** (a) generator schrijft `kioskbrowser://`, app leest beide;
   (b) `aanmeldkiosk://` houden. *Voorkeur: (a).*
5. **Service-PIN van de bouwer:** (a) weg; (b) houden als bouwoptie (alleen als
   `local.secrets.properties` bestaat, dus in elke gepubliceerde APK). *Voorkeur: (a).*
6. **Migratie:** (a) brugversie 1.3.9 eerst, dan 1.4.0 (geen hernieuwde scan); (b) direct
   1.4.0, praktijktablets scannen de QR opnieuw. Hoeveel tablets zijn er, en draaien er
   tablets met de algemene variant (`nl.aanmeldkiosk.kiosk`)? *Voorkeur: (a).*
7. **Indeling per stand:** (a) één indeling, portrait wordt automatisch netjes; (b) aparte
   schaal per stand. *Voorkeur: (a).*
8. **Standaard schermstand:** (a) auto (zoals nu); (b) vast liggend; (c) vast staand.
   *Voorkeur: (a); per tablet vast zetten via QR.*
9. **Bevestiging maat Tab A11+:** stuur de regel uit beheermenu > *Info* van een Tab A11+
   (CSS px, DPR, WebView-versie), met schermzoom op de standaard. Tot dan: 800×1280 / 1280×800.
10. **Extra maten in de generator:** (a) alleen Tab A11+; (b) ook een kleinere tablet (bijv.
    8,7" Tab A9, 1340×800 px). *Voorkeur: (a).*
