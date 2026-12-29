# Aanmeldkiosk – technische informatie

> **Testversie.** Vragen of hulp? Vraag bij de Helpdesk naar **Job van Donselaar**.

Deze pagina is bedoeld voor IT-beheerders. De handleiding voor de praktijk staat in de
[README](../README.md).

De app wordt als APK geïnstalleerd (niet via de Play Store): `Aanmeldkiosk-<versie>.apk`, pakket
`nl.aanmeldkiosk.app`. Er is één app, zonder varianten. Hij heeft **geen standaardadres en geen
standaardprofiel**: na het installeren richt je hem in met een instel-QR-code, een
`.akcfg`-bestand of MDM (zie [Beheerde configuratie](#beheerde-configuratie-mdm)). Het
siteprofiel `blazor-aanmelden` voor de aanmeldsite staat standaard uit.

## Installeren via een pc

```
adb install Aanmeldkiosk-<versie>.apk
```

## Volledige kiosk als device owner

Hiermee is "App vastmaken" niet nodig en kan niemand de app verlaten. De statusbalk en het
vergrendelscherm worden uitgeschakeld, het scherm blijft aan zolang de lader is aangesloten,
de camera wordt automatisch toegestaan, de app start na een herstart vanzelf en is vast
startscherm. Er verschijnen geen systeemmeldingen meer en het aan/uit-menu is uitgeschakeld;
herstarten kan via het beheermenu of door aan/uit + volume-omlaag ±10 s ingedrukt te houden.

Voorwaarden: een pc met `adb` (Android platform-tools) en een tablet **zonder accounts**
(meestal na fabrieksreset: tijdens de installatie Google- en Samsung-account overslaan).

1. Schakel op de tablet *Ontwikkelaarsopties* en *USB-foutopsporing* in
   (*Instellingen > Over de tablet > Software-informatie > 7× op Buildnummer tikken*).
2. Sluit de tablet aan op de pc en voer uit:
   ```
   adb install Aanmeldkiosk-<versie>.apk
   adb shell dpm set-device-owner nl.aanmeldkiosk.app/nl.aanmeldkiosk.KioskDeviceAdminReceiver
   ```
   Verwacht: `Success: Device owner set to package ...`. Melding *"already several accounts on
   the device"*: verwijder alle accounts of doe een fabrieksreset.
3. Open de app (hij toont de aanmeldsite), tik 5 keer linksonder, kies een PIN en scan de instel-QR-code. USB-foutopsporing mag daarna weer uit.

Verwijderen: beheermenu > *Device owner verwijderen*; daarna kan de app normaal worden
verwijderd.

### Zonder device owner

- Android toont bij het vastzetten zelf een korte melding; die is niet te onderdrukken.
- Losmaken kan door *Terug* en *Recente apps* tegelijk ingedrukt te houden.
- Android 10+ start een app na het opstarten alleen zelf als die device owner is, of als de
  kiosk als **startscherm** is ingesteld (beheermenu > *Kiosk als startscherm*, of `home` in een instel-QR-code;
  terugzetten met *Terug naar origineel startscherm*). Op Android 9 en ouder start de app altijd
  vanzelf.

## PIN kwijt (geavanceerd)

De beheer-PIN is niet uit te lezen of te omzeilen vanuit de app. Opties, van licht naar zwaar:

1. **Zonder device owner:** hef het vastzetten op en kies *Instellingen > Apps > Aanmeldkiosk >
   Opslag > Gegevens wissen* of *Verwijderen*. Is de app als startscherm ingesteld, kies dan eerst
   onder *Standaard apps > Startscherm* een ander startscherm.
2. **Veilige modus:** houd de aan/uit-knop ingedrukt, houd *Uitschakelen* vast en kies
   *Veilige modus*; verwijder of wis daar de app. (Werkt niet bij device owner.)
3. **Via adb** (USB-foutopsporing aan): `adb shell pm clear nl.aanmeldkiosk.app` of
   `adb uninstall nl.aanmeldkiosk.app`.
4. **Fabrieksinstellingen herstellen** via het Recovery-menu: altijd mogelijk, wist de hele
   tablet.

## Automatisch herstel in detail

De app let op de foutbalk van de pagina (`#blazor-error-ui`) en op het venster "verbinding
mislukt". Via *Instellingen* kun je een eigen CSS-selector toevoegen. Herstelstappen:

1. **Herladen.**
2. **Cache + sessie wissen en herladen** (standaard 2×). Inlog en locatie blijven bewaard.
3. **Sitegegevens wissen**: wist opslag, cookies en cache van de aanmeldpagina, maar de
   Microsoft-aanmelding blijft bewaard. Licentie/administratie/locatie worden vooraf bewaard en
   teruggezet. Deze stap kan in de instellingen worden uitgezet.

Komt de fout binnen 10 minuten na een herstel terug, dan gaat de app naar de volgende stap.
Blijft het misgaan, dan stopt de kiosk met herladen en toont hij het storingsscherm met een
automatische nieuwe poging na enkele minuten. Alle acties staan in het herstel-logboek.

**Blijft staan op "Authoriseren"** (sinds 1.8.0, app en extensie). Wordt de terugkeerpagina van de inlog
(`/authentication/login-callback`) zonder eenmalige inlogcode geopend, bijvoorbeeld door terug te gaan vanaf het startscherm, na herladen of een hersteld
tabblad, dan doet de aanmeldsite niets meer; herladen helpt niet. Staat de kiosk daar 60 seconden (bij een trage server heeft de site zelf tot ongeveer 33 seconden nodig), dan laadt hij het
startadres. Gebeurt dat binnen 10 minuten opnieuw, dan volgen de herstelstappen hierboven. Hoort bij *Extra robuuste
werking* (`cultureGuard`).

## Beheerde configuratie (MDM)

Met een MDM (Android Enterprise) kunnen onder meer `start_url`, `admin_pin`, `lock_task`,
`auto_grant_camera`, `login_user` (gebruikersnaam voor de inlogpagina; nooit een wachtwoord), `error_selector`, `update_url`, `auto_update`, `enhanced_look`,
`theme_style` (standaard `premium`), `premium_variant` (`auto`/`full`/`lite`), `practice_brand` (logo en kleur van de praktijk volgen, standaard aan; in config `practiceBrand`), `fit_to_screen`
(passend maken op kleine schermen, standaard aan), `site_profile` (`blazor-aanmelden`/`geen`; het oude `aanmeldfunctie` blijft geldig), `orientation` (`auto`/`landscape`/`portrait`),
`custom_css`, `text_replacements`, `text_replacements_en`, `site_texts`,
`site_texts_en` (JSON), `welcome_name_mode` en `welcome_location_mode` (`show`, `hide` of `custom`; naam administratie en locatieregel op het startscherm), `welcome_name_text` en `welcome_location_text` (eigen tekst, NL en EN; het oude `welcome_show_name` werkt nog als terugval), `original_site` (noodknop), `culture_guard` (extra robuuste werking), `languages` (extra taalvlaggen als komma-lijst, bijv. `de,fr,tr`; maximaal 6) en `lang_texts` (JSON met eigen teksten per extra taal) centraal worden ingesteld. Een MDM voorkomt
ook Play Protect-meldingen (privé-app) en kan updates stil uitrollen.

**Eerste start zonder wizard (v1.6.0).** Zonder `start_url` toont de app de aanmeldsite
(`KioskPrefs.DEFAULT_URL`, opgeslagen als leeg en nergens in de app getoond; in Instellingen en *Startadres
wijzigen* betekent een leeg veld deze site). Het siteprofiel staat dan standaard aan (`blazor-aanmelden`, met
`enhancedLook` uit): alleen extra robuuste werking en zelfherstel. Zonder PIN zet de app het scherm niet vast
(`applyLockTask` vereist `hasPin`) en vraagt hij niets over het startscherm. 5x linksonder (of 3 s vasthouden,
of 5x volume-omlaag) vraagt dan een nieuwe PIN (`Ui.askNewPin`); daarna gaat het vastzetten aan en opent het
beheermenu. `WizardActivity` is verwijderd. Sinds 1.6.1 staat de PIN-dialoog in een `ScrollView` met
`SOFT_INPUT_ADJUST_RESIZE` en *Volgende* op het toetsenbord: op een telefoon klapte het tweede veld onder het toetsenbord in.

**Generator op de tablet (v1.6.0).** Beheermenu > *Generator openen* opent
`https://jobvandonselaar.github.io/aanmeldkiosk/qr/` in de browser via `leaveKiosk` (15 min ontgrendeld) en zet
`MainActivity.generatorUntil`. Binnen dat venster neemt `SetupActivity` een `aanmeldkiosk://setup?c=AK1…`-link
(knop *Instellen op deze tablet* in de generator) over via `ConfigQr.confirmImport`; na *Importeren* zet
`MainActivity.endAdminSession` het scherm direct weer vast. Zonder PIN wordt zo'n link ook aangenomen (de tablet is
dan nog niet vergrendeld); met PIN en buiten het venster weigert de app hem.

**Startscherm via QR-code (v1.5.2).** De sleutel `home` (true/false) in een instel-QR-code of
`.akcfg`-bestand zet *Als startscherm instellen*. Android vraagt daarvoor altijd zelf een
bevestiging op de tablet. Daarom wordt `home` genegeerd in het online instellingenbestand. In de
generator-link en bij een import via het beheermenu opent de kiosk
direct de startschermkeuze van Android (true) of geeft hij het startscherm terug (false). Als
device owner is de kiosk altijd het startscherm en doet `home` niets.

**Vormgeving (v1.5.0).** De app zelf stelt geen vormgeving meer in: *Instellingen* heeft geen stijl, teksten, geboortedatum-invoer of geslachtsvraag meer. Dat komt alleen uit een
instel-QR-code, een `.akcfg`-bestand, het online instellingenbestand of MDM. `enhancedLook` staat
standaard **uit** (de site zoals hij is); ook de MDM-standaard van `enhanced_look` is nu `false`.
Een tablet die al ingesteld was en de oude standaard (aan) gebruikte, krijgt bij de eerste start
van 1.5.0 eenmalig `enhancedLook = true` weggeschreven (sleutel `lookDefaultMigrated`), zodat de
stijl blijft. Via MDM: zet bij `theme_style` ook `enhanced_look` aan.

**Passend maken zonder stijl (v1.5.5).** De site geeft het hoofdvlak een vaste hoogte
(`h-[calc(100vh-224px)]`) met `overflow: hidden`. Zonder stijl viel wat niet paste daardoor weg en zag
de kiosk niets om te verkleinen. Staat *Passend maken* aan en de stijl op *Origineel*, dan laadt de app
alleen `kiosk/theme/fit.css`: het hoofdvlak mag dan meegroeien en de kiosk verkleint de pagina tot hij
past. Met een stijl doet `base.css` dit al. De generator (voorbeeld en *Echt kijken*) gebruikt
hetzelfde bestand.

In een instel-QR-code of `.akcfg`-bestand heten de startschermkeuzes `welcomeNameMode` en
`welcomeLocationMode` (`show`/`hide`/`custom`) met `welcomeNameText` en `welcomeLocationText`.
Het oude `welcomeName` (true/false, uit v1.2.2) wordt nog steeds begrepen. De gebruikersnaam voor de inlogpagina heet daar `loginUser`.

Het siteprofiel heet in de config `profile` (`blazor-aanmelden` of `geen`; een oud `aanmeldfunctie`
wordt omgezet) en de schermstand `orientation` (`auto`, standaard, `landscape` of `portrait`;
toegepast met `requestedOrientation`, 180° draaien blijft mogelijk). Zonder `profile` blijft het
profiel uit; een import overschrijft alleen de sleutels die erin staan. Een instel-QR-code heeft
de vorm `AK1:` + base64url(raw deflate(JSON)) met een grens van 2300 tekens. De generator
splitst boven 1400 tekens op verzoek in twee codes (basis + siteprofiel, in willekeurige
volgorde te scannen). Setuplinks heten `aanmeldkiosk://setup?...`; `kioskbrowser://setup?...`
leest de app ook.

Indeling en achtergrond (v1.3.7) staan in `layout` en `background`:
`"layout": {"tile": 100, "logo": 100, "buttons": 100, "valign": "center"}` (schaal in procenten,
60–160; `valign` is `top`, `center` of `bottom`) en `"background": {"color": "", "pattern": "none"}`
(`color` leeg = zoals de stijl, `brand` = praktijkkleur, of `#rrggbb`; `pattern` is `none`, `dots`,
`grid`, `stripes`, `waves`, `shapes` of `glow`). De kiosk zet ze als klassen en CSS-variabelen op
de pagina (zie `theme/base.css`); bij *Origineel* doen ze niets en bij *Hoog contrast* geldt alleen
de indeling.

Extra talen (v1.3.0) staan in `languages` (lijst met taalcodes) en `langTexts` (eigen teksten per
extra taal); de Nederlandse en Engelse teksten staan in `texts` en `textsEn`. Voor elke tekst
kiest de kiosk: eerst de eigen tekst, dan de ingebouwde vertaling, en anders het Engels. Bij een
extra taal draait de site in het Nederlands en vertaalt de kiosk de schermen; na de
resultaatpagina of 2 minuten zonder aanraking gaat de tablet terug naar Nederlands.

## Bijwerken naar 1.4.0 (migratie)

- Pakket en sleutel blijven gelijk, dus de bestaande updater werkt in-place bij; PIN, inlog en
  overige instellingen blijven.
- Er is geen standaardadres meer. Een tablet met PIN maar zonder opgeslagen adres toont *Scan de
  instel-QR-code*. Een tablet met een met de hand aangepast adres moet één keer opnieuw scannen om het
  siteprofiel weer aan te zetten; een opgeslagen `aanmeldfunctie` wordt omgezet naar
  `blazor-aanmelden`.
- De service-PIN van de bouwer (`masterPin`) is verwijderd.
- Het pakket `nl.aanmeldkiosk.kiosk` (Kioskbrowser) wordt niet meer bijgewerkt. Android werkt niet
  over pakketten heen bij: installeer `nl.aanmeldkiosk.app`, verwijder de oude app en scan de
  instel-QR-code.

## Google Play Protect

Vanaf versie 1.1.3 is alles weggelaten wat op verdacht gedrag lijkt: geen opgeslagen
wachtwoorden of automatisch inloggen (alleen een ingestelde gebruikersnaam wordt voorgevuld), geen recht "boven andere apps weergeven", geen zelf
downloaden of installeren van apps, en de code is niet versluierd. De app vraagt alleen:
internet, netwerkstatus, camera en starten na opstarten.

**Test sinds 1.5.3 (variant A).** De gepubliceerde APK heeft weer de ingebouwde installer
(`REQUEST_INSTALL_PACKAGES`), maar géén apparaatbeheerder (`KioskDeviceAdminReceiver`). Bij 1.3.5
zaten beide erin en blokkeerde Play Protect de app. De test moet uitwijzen of Play Protect de
installer zonder apparaatbeheerder wel toelaat. Gevolg: device owner (hieronder) kan alleen met een
eigen build met `-PdeviceAdmin=true`.

**Uitkomst (december 2026):** variant A is mislukt. Op een telefoon toonde Play Protect bij de update
naar 1.4.0 een waarschuwing met *Toch installeren*; op een tablet lukte het installeren helemaal niet
meer. Daarom staat de ingebouwde installer sinds **1.4.1** weer standaard uit (geen
`REQUEST_INSTALL_PACKAGES`, geen apparaatbeheerder) en gaat bijwerken via de browser. Automatisch
bijwerken komt pas met de Play Store-versie.

- **Waarschuwing met *Meer details*:** kies *Meer details > Toch installeren*.
- **Geblokkeerd zonder installatie-optie:** zet tijdelijk *Play Store > profielicoon > Play
  Protect > tandwiel > Apps scannen met Play Protect* uit, installeer en zet het daarna weer aan.
  Of installeer via adb.

## Updates

Nieuwe versies staan als [release op GitHub](https://github.com/JobVanDonselaar/aanmeldkiosk/releases).
De app kijkt standaard op
`https://github.com/JobVanDonselaar/aanmeldkiosk/releases/latest/download/version.json`
(aan te passen in *Instellingen > Update-adres* of via MDM `update_url`; leeg = updates uit).
Sinds 1.6.0 staat de APK in elke release ook onder de vaste naam `Aanmeldkiosk.apk` (`publiceer-update.ps1` uploadt hem
mee). `…/releases/latest/download/Aanmeldkiosk.apk` is daardoor een directe downloadlink naar de nieuwste versie.

De app zoekt alleen als er minstens 15 minuten niemand het scherm heeft aangeraakt. Een gevonden
update toont bovenin een kleine melding (*↑ Update beschikbaar*); een tik daarop vraagt de PIN en
biedt daarna alleen de update aan (v1.5.6). Het beheermenu opent dus niet meer vanzelf met een
update-vraag.

Standaard (sinds 1.4.1) opent de app de APK-link in de browser: de kiosk verlaat 10 minuten de
kioskmodus. Met `-PinAppInstall=true` installeert de app de update zelf (bronmap
`app/src/sideload`, standaard in 1.5.3 tot en met 1.4.0): eigen download naar de cache, controle van SHA-256, pakketnaam, hoger
versienummer en dezelfde sleutel, installatie via de PackageInstaller. Android vraagt de eerste keer
om *Toestaan van deze bron* en daarna bij elke update om te bevestigen. Lukt het niet, dan biedt de
app **Via browser** aan: de kiosk verlaat 10 minuten de kioskmodus en opent de APK-link.

Play Protect waarschuwt of blokkeert bij die installer (bij 1.3.5 met apparaatbeheerder, bij
variant A zonder); zie *Google Play Protect*.

**Update publiceren (pc met deze map):**
```
.\publiceer-update.ps1 -Notes "Wat er veranderd is"
```
Het script verhoogt `versionCode` en `versionName`, bouwt en ondertekent de app en schrijft
`Aanmeldkiosk-<versie>.apk` en `version.json` (met sha256) naar `dist\update\`. Daarna maakt het
een GitHub-release met die twee bestanden. `version-algemeen.json` en de Kioskbrowser-APK bestaan
niet meer; tablets met `nl.aanmeldkiosk.kiosk` moeten opnieuw installeren (zie hieronder). Zonder GitHub: `-NoGitHub -BaseUrl https://server/map` en zet alle bestanden uit
`dist\update\` op die plek.

## Zelf bouwen en ondertekenen

Vereist JDK 17 en de Android SDK (platform 36). Maak `local.properties` met
`sdk.dir=C\:/pad/naar/Android/Sdk`.

De release-sleutel staat in `signing\aanmeldkiosk-release.jks`, met wachtwoord en alias in
`keystore.properties` (nooit meegecommit). Maak hem eenmalig met `.\maak-releasesleutel.ps1`.

> **Maak een back-up van `signing\` en `keystore.properties`.** Elke update moet met dezelfde
> sleutel worden ondertekend. Raak je de sleutel kwijt, dan moet de app op elke tablet eerst
> worden verwijderd voordat een nieuwe versie kan worden geïnstalleerd.

Handmatig bouwen (verhoog eerst `versionCode` en `versionName` in `app\build.gradle.kts`):
```
.\gradlew.bat assembleRelease
```
Uitvoer: één APK, `app\build\outputs\apk\release\app-release.apk`.

**Uitlegfilm van de generator.** `docs/qr/uitleg.js` (met `uitleg.css`) wordt pas geladen na een klik op
*Bekijk de uitleg* en speelt op de echte pagina: `index.html?film=1` in een frame dat op ware grootte over de
openstaande pagina ligt (geen zoom), met demogegevens, een nagebootste extensie en eigen geheugen in plaats van
`localStorage`. Is de extensie al actief, dan slaat de film het installeren over. Het script staat in `BEATS`; verwijst een
beat naar een id dat verandert, pas die dan mee aan. De help opent vanzelf als de extensie de generator opent
(`#tok=` in het adres).

**Demomodus van de generator.** `?demo` in het adres (`AK_DEMO` in `index.html`) toont de generator met de nepgegevens uit
`editor/screens.js` (`SAMPLE`), een vaste beginstijl (`DEMO_STATE`) en het getekende logo (`demoLogo()`, ook gebruikt door de
film). Net als de film heeft de demo eigen geheugen in plaats van `localStorage`: wat de bezoeker eerder bewaarde wordt niet
gelezen of gewijzigd. `extSendTo` weigert elk bericht, dus er is geen verbinding met de extensie of de aanmeldsite. Knoppen op
de voorbeeldtablet gaan naar het volgende scherm in plaats van de teksteditor te openen (`demoBtn`). Controle:
`node chrome-extensie/test/e2e-demo.js` (met en zonder extensie, 1920×900 en telefoon).

**Gedeelde bestanden met de generator.** Het paginascript (`docs/qr/kiosk/enhancer.js`), de
datuminvoer (`birthday.js`), de stijlen (`theme/*.css`) en de vertalingen (`docs/qr/lang/talen.json`)
staan in `docs/qr` en komen via `sourceSets.assets.srcDir` in de APK. `PageEnhancer.kt` vult in
`enhancer.js` de instellingen (`__CFG__`) en de datuminvoer in. De **kioskweergave** van de
generator (`docs/qr/live.js`) doet hetzelfde in de browser: `buildPageScript` is de tegenhanger
van `PageEnhancer.build`, `Languages.pageData` en `DeviceCaps.look` (Premium *Auto* = volledig).
Verander je daar iets, pas dan beide kanten aan. Config-sleutel `hideSite` (sinds 1.3.2; lijst met
`qr`, `time`, `doctor`, `room`, `contact`, standaard leeg; in de generator altijd uitgeschreven, oude
codes zonder sleutel blijven werken): `pagecfg.js` geeft hem door als `cfg.hideSite`
(`KioskPrefs.hiddenSite` in de app), `enhancer.js` (`siteHideHook`) verbergt de QR-knop (de andere knop heet dan `Aanmelden`, `relabelManual`)
(`button-qr`) en de contactgegevens (`email-*`, `phone-*`, de regel `contactinfo`) en herschrijft
de afspraakzin (`detailed-message`, NL en EN, alle zeven varianten) zonder het verborgen deel.
Controle: `chrome-extensie/test/e2e-verbergen.js`. Werking: *Echte site* opent de site in een
tabblad (`window.open`, dus met `window.opener`). De bladwijzer stuurt `live-hello` naar de
generator, krijgt de loader terug en legt over de site een frame van dezelfde site op de
CSS-maat van de tablet. In elk nieuw document van dat frame voert hij het script uit; bij een
wijziging herlaadt het frame. Berichten worden alleen aangenomen van de opener met de juiste
origin. Het tabletvoorbeeld van de generator gebruikt dezelfde `kiosk/theme/*.css`.

Achter een bedrijfsproxy met TLS-inspectie: zet vóór het bouwen
`$env:JAVA_TOOL_OPTIONS="-Djavax.net.ssl.trustStoreType=Windows-ROOT"`.

## Windows-tablets (Chrome-extensie)

Naast de Android-app is er een Manifest V3-extensie voor Chrome op Windows 10 (Home). Handleiding voor
de praktijk: [chrome-extensie.md](chrome-extensie.md). Ontwerp: [chrome-extensie-plan.md](chrome-extensie-plan.md).
Berichtencontract: `chrome-extensie/lib/berichten.md`.

- **Menu (1.2.0).** `chrome-extensie/pages/menu.html/.js/.css` is het enige beheerscherm (de bewerkmodus en `pages/beheer.*` zijn vervallen; instellingen
  komen alleen nog uit de generator). Eén implementatie, twee vormen: `action.default_popup` = `pages/menu.html?popup=1` (pop-down, ± 380 px) en als pagina
  in de kiosktab (`?return=<adres>`) via het tik-gebaar of Ctrl+Shift+K (`openMenu` in `sw.js`; er is geen `action.onClicked` meer). Eerst de PIN
  (`AK.pinUi`, `AK.pin.check` met lockout); zonder PIN direct het menu met *PIN instellen*. Daarna: PIN aanpassen, *Instellingen toepassen*
  (`pendingImport` van de generator, met diff en bevestiging; QR scannen met jsQR), acties (`original`, `clearCache`, `clearSite`, `siteMenu`,
  `reload`, `restartChrome`), *Openen in generator* en info/logboek. Als pagina: na *Sluiten* of 3 min zonder aanraking laadt de sw het startadres (`toStart`; sinds 1.6.3 niet meer zelf terug naar `return`, dat bleef soms op "Autoriseren" hangen)
  (de sw heeft 15 min als vangnet). Camera werkt niet in de pop-down: *QR scannen* opent `menu.html?scan=1` in een tabblad, met een eenmalige
  PIN-pas in `storage.session` (`menuPass`, 15 s). De sw zet een badge `1` op de knop zolang `pendingImport` bestaat. Verwijderd: Start/Herstel-tabbladen,
  plakken en exporteren als tekst, *Naar het startadres*, *Alles wissen* (de sw-actie `clearAll` bestaat nog, de UI niet). `bouw.ps1` kopieert
  `gen/editor` en `gen/site.css` niet meer. E2E: `node chrome-extensie/sw/e2e-cdp.js` en `node chrome-extensie/test/e2e-integratie.js` (`SHOTS=<map>`).

- **Installatie in onderdelen.** Eén bron van logica: `windows\kiosk-lib.ps1` (per onderdeel `Installeer-<Naam>` en `Verwijder-<Naam>`;
  onderdelen `Accounts`, `Autologon`, `ChromeBeleid`, `Bewaker`, `Beperkingen`, `Energie`, met uitleg en afhankelijkheden in `$script:KioskOnderdelen`).
  Drie voorkanten gebruiken die: de WinForms-wizard `kiosk-wizard.ps1` (gestart vanuit de voorbeeldmodus of door `Verwijderen.cmd`, die zelf om
  beheerdersrechten vragen en PowerShell met `-ExecutionPolicy Bypass` starten; high-DPI via `SetProcessDPIAware`), `installeer-kiosk.ps1` en
  `verwijder-kiosk.ps1` (opdrachtregel: `-Onderdelen A,B`, `-Stil`, `-DryRun`, `-Lijst`; zonder `-Onderdelen` alles, zoals voorheen).
  Bewaker, Beperkingen en Autologon hebben het Kiosk-account nodig (`Controleer-Keuze`). Wat is gezet staat als waarde per onderdeel
  in `HKLM\SOFTWARE\Aanmeldkiosk\Geinstalleerd`; `Verwijder-*` ruimt dat op (zonder die administratie, bij een oude installatie: alles;
  het Kiosk-account alleen met `-AccountsVerwijderen` of als `Accounts` expliciet wordt gekozen). Handmatige variant zonder scripts:
  [windows-handmatig.md](windows-handmatig.md), met `windows\chrome-beleid.reg` (en `chrome-beleid-verwijderen.reg`) voor het beleid.
- **Voorbeeldmodus (stappenmodus).** Enige ingang: `windows\Aanmeldkiosk-Windows.cmd`, zonder UAC, start `windows\kiosk-stappen.ps1`. Die leest `kiosk-lib.ps1` bewust **niet** in en roept dus nooit
  een installatiefunctie aan; hij schrijft alleen een tekstbestand als de gebruiker daarom vraagt en zet tekst op het klembord. De stappen komen uit `docs\windows-handmatig.md`
  (secties `## 1.` t/m `## 6.` en `## Controleren`; naast het script of in `..\docs`). De knop *Herstarten met beheerdersrechten...* (welkomstscherm en overzicht, niet prominent) toont eerst een
  waarschuwing (niet getest op echte tablets, liever een systeembeheerder; Enter = annuleren) en start na bevestiging met `Start-Process -Verb RunAs` de `kiosk-wizard.ps1`; weigert iemand UAC, dan blijft de voorbeeldmodus open.
  De wizard toont bovenaan dezelfde waarschuwing en delegeert zelf naar de voorbeeldmodus als hij zonder beheerder start (behalve met `-Proefdraai`). De stille modus (`installeer-kiosk.ps1 -Stil -Onderdelen`) is ongewijzigd.
  `-Schermafbeeldingen <map>` bewaart PNG's (via `PrintWindow`, buiten beeld).
- **Rolverdeling.** Een extensie kan Chrome niet (her)starten en Windows niet vergrendelen. Daarom
  de onderdelen hierboven (accounts, Chrome-beleid, register, energie), `windows\watchdog.ps1`
  (herstart Chrome binnen ± 3 s met `--kiosk <startadres>`; na 5 herstarts in 2 min een minuut
  wachten). Sinds 1.0.2 is er geen native host meer (geen `nativeMessaging`): *Chrome herstarten* in het menu sluit alle
  vensters (`chrome.windows`) en de watchdog start Chrome opnieuw. De beheerder verlaat de kiosk via Ctrl+Alt+Del >
  Afmelden en meldt zich aan op *Beheer*; opnieuw opstarten gaat via Windows. Er is geen pauzebestand of Verkenner-start meer.
- **Standen.** *Streng* (standaard): `HKCU\…\Winlogon\Shell` van *Kiosk* = de watchdog, dus geen Verkenner.
  *Normaal*: Verkenner blijft; een geplande taak start `start-verborgen.vbs` bij aanmelden. De hive van *Kiosk* wordt
  met `reg load` bewerkt (het profiel wordt zo nodig eerst aangemaakt).
- **Chrome-beleid** (`HKLM\SOFTWARE\Policies\Google\Chrome`): `ExtensionInstallForcelist` (store-id +
  update-URL), blokkeerlijst `*` met alleen de extensie op de toegestane lijst, `VideoCaptureAllowedUrls` en
  `AudioCaptureAllowedUrls` (= `https://aanmeldfunctie.exquise.nl`; de camera wordt alleen hiermee toegestaan, de extensie heeft geen `contentSettings`),
  `IncognitoModeAvailability=1`, `BrowserGuestModeEnabled=0`, `BrowserAddPersonEnabled=0`,
  `DeveloperToolsAvailability=2`, `PrintingEnabled=0`, `DownloadRestrictions=3`,
  `AllowFileSelectionDialogs=0`, `BackgroundModeEnabled=0`, `PasswordManagerEnabled=0`. Beschermde
  beleidsregels (`RestoreOnStartupURLs`, `HomepageLocation`) worden op Home genegeerd; daarom staat het
  startadres op de opdrachtregel en in `HKLM\SOFTWARE\Aanmeldkiosk\StartUrl`.
- **Windows-beperkingen:** `NoWinKeys`, `DisableTaskMgr`, `DisableLockWorkstation`, `DisableChangePassword` (per
  gebruiker van *Kiosk*), `AllowEdgeSwipe=0`, `DisableNotificationCenter`; `powercfg` voor
  scherm/slaapstand/aan-uitknop. Automatisch aanmelden: Sysinternals Autologon (wachtwoord als LSA-geheim).
  Bewust *niet* gezet: `HideFastUserSwitching` (haalt Gebruiker wisselen uit het Ctrl+Alt+Del-scherm) en `ForceAutoLogon`
  (zou na Afmelden *Kiosk* meteen weer aanmelden, zodat de beheerder niet bij *Beheer* kan); het installatiescript haalt beide weg als een
  oudere versie ze zette. Ctrl+Alt+Del met *Afmelden* en *Gebruiker wisselen* werkt dus ook in streng (de bewaker als shell
  speelt daarbij geen rol; `NoWinKeys`, uitgeschakeld Taakbeheer en `DisableLockWorkstation` raken die twee niet). Niet te blokkeren
  op Home: Alt+F4/Ctrl+W (watchdog), Ctrl+Alt+Del. Na een crash van de shell blijft het aanmeldscherm staan tot de tablet opnieuw opstart.
- **Oude native host (1.0.1).** Bestaat niet meer. `installeer-kiosk.ps1` verwijdert een eerdere registratie
  (`HKLM\SOFTWARE\Google\Chrome\NativeMessagingHosts\nl.aanmeldkiosk.host`), `C:\ProgramData\Aanmeldkiosk\host`,
  `kiosk-starten.cmd` en de snelkoppeling *Kiosk starten*; `verwijder-kiosk.ps1` ruimt ze ook op. `-ExtensionId` staat
  standaard op het store-id; het test-id (`pkjddnmbfigellnjbcgnklnebobolefg`) komt met `-MetTestId` op de toegestane lijst van het beleid.
- **Rechten (sinds 1.0.2).** `storage`, `alarms`, `scripting`, `browsingData`, `power`, `idle` plus de hostrechten voor het ene domein.
  Zonder `tabs`/`webNavigation` ziet de extensie alleen adressen op dat domein en van eigen pagina's. Gevolgen: een Chrome-foutpagina op
  het eigen domein wordt herkend doordat `scripting` die weigert (`tabs.onUpdated` status `complete` → `onLoadError("foutpagina")`); het
  paginascript wordt bij het eerste bericht van het contentscript geïnjecteerd (`hello`, document_start) in plaats van bij `onCommitted`;
  een tab op een andere site (inlog, buitenaf) heeft geen zichtbaar adres en telt als "blank" (na 5 min rust terug naar start);
  vastlopers worden nog via de hartslag (30 s) herkend. Een inlogvenster dat de kiosktab opent mag, omdat het adres onzichtbaar is, hooguit 5 min blijven staan
  (ook als het geen inlogpagina is); andere nieuwe tabs en vensters gaan nog steeds dicht.
- **Distributie.** Alleen Chrome Web Store ‘niet vermeld’ + forcelist werkt op Home (eigen `.crx` niet; uitgepakt
  laden alleen om te testen). Updates komen via de store; de extensie heeft **geen eigen updatecontrole** (`updateUrl` is
  standaard leeg, *Info en logboek > Op updates controleren* meldt dan dat de store bijwerkt). Een `chrome-version.json` is dus niet nodig en
  `publiceer-update.ps1` maakt er geen (de GitHub-release *latest* is bovendien die van de APK). Wie toch een uitgepakte
  testopstelling wil laten controleren, vult `updateUrl` in met een eigen `{version, url, notes}`-bestand.
- **Beperkt tot het domein van de aanmeldfunctie.** Sinds 1.0.1 vraagt het manifest alleen hostrechten voor `https://aanmeldfunctie.exquise.nl/*` (plus localhost/127.0.0.1 om te testen; `bouw.ps1` haalt die uit de store-zip). Het adres is een vaste constante (`SITE_URL` in `lib/config.js`); er is geen instelling meer (niet in config, `schema.json`, beheer of beleid) en een `url` in een import of oud AK1 wordt stil genegeerd. Voor tests kan `storage.local.testUrl` (alleen localhost) het adres vervangen; dat werkt alleen als `TEST_OVERRIDE` aan staat, en `bouw.ps1` zet die in de store-zip uit en controleert dat. De extensie vult nooit een gebruikersnaam of wachtwoord in (geen contentscript op de Microsoft-inlogpagina); `loginUser` uit een generatorconfig wordt genegeerd. Een online instellingenbestand (`configUrl`) werkt alleen als dat adres de extensie CORS toestaat.
- **Bouwen en testen.** `chrome-extensie\bouw.ps1` vult `gen\` en maakt `dist\chrome\aanmeldkiosk-<versie>.zip` (alleen
  manifest zonder `key`, `sw.js`, `schema.json`, `lib\*.js`, `content`, `pages`, `gen`, `icons`; paden met `/`; controle op
  testbestanden). Iconen: `node chrome-extensie/tools/maak-iconen.js`. Controles: `node chrome-extensie/test/config.test.js`,
  `gen.test.js`, `chrome-extensie/sw/sw.test.js`; E2E met Chromium van Playwright (uitgepakt, verse profielmap, lokale
  testsite via `test\serve.ps1`): `node chrome-extensie/test/e2e-integratie.js` (eerste start/PIN, tik-gebaar, generator-import,
  herstelladder, storingsscherm, idle-reset, Chrome-foutpagina, vastloper, Chrome herstarten), `node chrome-extensie/sw/e2e-cdp.js` (service worker) en
  `node chrome-extensie/test/e2e-generator.js` (generator 1920×1080, QR → decoderen). `SHOTS=<map>` bewaart schermafbeeldingen.
  Beleid (`storage.managed`) wordt per sleutel gevalideerd (`AK.config.mapManaged`); een ongeldige waarde wordt overgeslagen.
- **1.3.0: altijd open, icoon, PIN, siteinstellingen.** Contract: `chrome-extensie/lib/berichten.md` (§1 opslag `autoOpen`, §4 `checkPin`/`getSiteSettings`, §4b).
  `ensureKioskTab` opent de aanmeldsite ook in gewone Chrome als `AK.config.autoOpenOn(cfg)` (cfg `autoOpen`, standaard aan, alleen uit met PIN-hash); `tabs.onRemoved` heropent. Icoon: `SW.iconActive`
  + `chrome.action.setIcon` (`icons/icon-N-groen.png`, `tools/maak-iconen.js`; `pageTabId` in `storage.session` zet de sw na injectie van het paginascript).
  Generator achter de PIN: extern `ping` → `hasPin`, `checkPin {pin}` → token (`storage.session.genTokens`, 2 uur); PIN/hash verlaten de extensie niet. `getSiteSettings {token}` draait
  `SW.readSiteInPage` in de MAIN-wereld van de sitetab (`BearerToken`/`WrappedToken` uit localStorage, `Api` uit `/appsettings.json`, één GET `<Api>/settings/all`, zoals
  `MainActivity.fetchSiteSettings`); alleen lezen, tokens worden niet gelogd of doorgegeven (unit-test `sw.test.js` bewaakt: alleen GET, geen tokens in het resultaat). Geen nieuwe hostrechten.
  E2E-scripts maken zelf hun kiosktab: ze zetten `autoOpen:false` (kan met PIN) en sluiten de automatisch geopende tabs.
- **Generator-koppeling.** `docs/qr/index.html`: *Toepassen in deze browser* stuurt `ping` en daarna
  `applyConfig` met `chrome.runtime.sendMessage(<id>, …)` (`externally_connectable`: GitHub Pages, `qr.vandonselaar.nl`,
  localhost). De extensie vraagt zelf om de PIN. De generator leest bij laden `#ak=<AK1>` (*Openen in generator*).
  De generator probeert eerst het store-id en dan het test-id; een eigen id in het veld wordt onthouden in `localStorage` (de twee standaard-ids worden nooit bewaard, zodat een oud bewaard id het store-id niet blokkeert).
- **Scripts testen zonder het systeem te wijzigen:** `installeer-kiosk.ps1 -DryRun`, `verwijder-kiosk.ps1 -DryRun`,
  `watchdog.ps1 -Controle`, `kiosk-wizard.ps1 -Proefdraai`. `kiosk-wizard.ps1 [-Verwijderen] -Schermafbeeldingen <map>` doorloopt alle schermen in
  proefdraai en bewaart per scherm een PNG (`docs/img/wizard-installeer-*.png`, `wizard-verwijder-*.png`; schermopname, de wizard moet dus zichtbaar zijn).
  Zelftest zonder zichtbaar venster: `kiosk-stappen.ps1 -Test` (buiten beeld, klikt zelf door alle schermen en slaat op in %TEMP%; fouten in `%TEMP%\kiosk-stappen-test.log`, nooit een MessageBox; stopt binnen een minuut). Syntaxcontrole: `[Management.Automation.Language.Parser]::ParseFile(...)` op elk `.ps1` in Windows PowerShell 5.1. De scripts bevatten alleen ASCII (Windows PowerShell 5.1 leest ze anders als ANSI).

- **Korte link `hl.vandonselaar.nl`:** Cloudflare Worker (`hl-redirect/`, custom domain) die met een 302 doorstuurt naar de infopagina
  (`https://jobvandonselaar.github.io/aanmeldkiosk/info/`). Uitrollen: `npx wrangler login` en `npx wrangler deploy` in `hl-redirect/`.

## Beperkingen

- Welke camera (voor/achter) gebruikt wordt, bepaalt de aanmeldpagina zelf.
- Een volledige reset vraagt altijd een nieuwe Microsoft-inlog met Authenticator.
- Verloopt de Microsoft-aanmelding door IT-beleid, dan moet een medewerker opnieuw inloggen.
  Vraag IT eventueel om een Conditional Access-uitzondering voor het kioskaccount.
- Het scherm blijft alleen aan zolang de app open is en de tablet stroom heeft.
